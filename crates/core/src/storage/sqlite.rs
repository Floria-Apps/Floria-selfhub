use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use std::sync::{Arc, Mutex};

#[derive(Clone)]
pub struct SqliteStore(Arc<Mutex<Connection>>);

impl std::fmt::Debug for SqliteStore {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SqliteStore").finish()
    }
}

impl SqliteStore {
    pub fn open(path: impl AsRef<std::path::Path>) -> rusqlite::Result<Self> {
        let connection = Connection::open(path)?;
        connection.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;

             CREATE TABLE IF NOT EXISTS app_storage (
                 key TEXT PRIMARY KEY NOT NULL,
                 value TEXT NOT NULL,
                 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );

             CREATE TABLE IF NOT EXISTS services (
                 id TEXT PRIMARY KEY NOT NULL,
                 type TEXT NOT NULL,
                 name TEXT NOT NULL,
                 base_url TEXT NOT NULL,
                 insecure INTEGER NOT NULL DEFAULT 0,
                 monitoring_paused INTEGER NOT NULL DEFAULT 0,
                 config_json TEXT NOT NULL DEFAULT '{}',
                 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );

             CREATE TABLE IF NOT EXISTS history_samples (
                 id INTEGER PRIMARY KEY AUTOINCREMENT,
                 service_id TEXT NOT NULL,
                 at INTEGER NOT NULL,
                 health TEXT NOT NULL,
                 stats_json TEXT NOT NULL DEFAULT '[]'
             );

             CREATE TABLE IF NOT EXISTS service_state (
                 service_id TEXT PRIMARY KEY,
                 health TEXT NOT NULL,
                 error TEXT,
                 updated_at INTEGER NOT NULL,
                 response_time_ms INTEGER
             );",
        )?;

        let conn = connection;
        let has_response_time = conn.query_row(
            "SELECT COUNT(*) FROM pragma_table_info('service_state') WHERE name = 'response_time_ms'",
            [],
            |row| row.get::<_, i64>(0),
        )?;
        if has_response_time == 0 {
            conn.execute(
                "ALTER TABLE service_state ADD COLUMN response_time_ms INTEGER",
                [],
            )?;
        }

        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM services", [], |row| row.get(0))
            .unwrap_or(0);
        if count == 0 {
            if let Ok(value) = conn.query_row(
                "SELECT value FROM app_storage WHERE key = 'services'",
                [],
                |row| row.get::<_, String>(0),
            ) {
                if let Ok(Value::Array(items)) = serde_json::from_str::<Value>(&value) {
                    for item in items {
                        let Some(id) = item.get("id").and_then(|v| v.as_str()) else {
                            continue;
                        };
                        let service_type = item
                            .get("type")
                            .and_then(|v| v.as_str())
                            .unwrap_or("unknown");
                        let name = item
                            .get("name")
                            .and_then(|v| v.as_str())
                            .unwrap_or("Unnamed");
                        let base_url = item.get("baseUrl").and_then(|v| v.as_str()).unwrap_or("");
                        let insecure = item
                            .get("insecure")
                            .and_then(|v| v.as_bool())
                            .unwrap_or(false) as i64;
                        let monitoring_paused =
                            item.get("monitoringPaused")
                                .and_then(|v| v.as_bool())
                                .unwrap_or(false) as i64;
                        let config_json =
                            serde_json::to_string(&item).unwrap_or_else(|_| "{}".to_string());
                        let _ = conn.execute(
                            "INSERT OR REPLACE INTO services (id, type, name, base_url, insecure, monitoring_paused, config_json)
                             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                            params![id, service_type, name, base_url, insecure, monitoring_paused, config_json],
                        );
                    }
                }
            }
        }

        Ok(Self(Arc::new(Mutex::new(conn))))
    }

    pub fn get(&self, key: String) -> Result<Option<String>, String> {
        validate_storage_key(&key)?;
        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        connection
            .query_row(
                "SELECT value FROM app_storage WHERE key = ?1",
                params![key],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("Could not read from the local database: {error}"))
    }

    pub fn set(&self, key: String, value: String) -> Result<(), String> {
        validate_storage_key(&key)?;
        serde_json::from_str::<Value>(&value)
            .map_err(|_| "Stored value must be valid JSON".to_string())?;

        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        let result = connection
            .execute(
                "INSERT INTO app_storage (key, value, updated_at)
                 VALUES (?1, ?2, CURRENT_TIMESTAMP)
                 ON CONFLICT(key) DO UPDATE SET
                     value = excluded.value,
                     updated_at = CURRENT_TIMESTAMP",
                params![key, value],
            )
            .map(|_| ())
            .map_err(|error| format!("Could not write to the local database: {error}"));
        drop(connection);
        result?;

        // Dual-write: quando a UI persiste a lista de serviços (chave
        // `services`), a tabela `services` é mantida em sincronia para que o
        // poller de background (que lê a tabela) enxergue a lista atual.
        if key == "services" {
            self.sync_services_table(&value)?;
        }
        Ok(())
    }

    /// Sincroniza a tabela `services` a partir da lista persistida em
    /// `app_storage` (chave `services`).
    ///
    /// É chamada **depois** de liberar o lock principal do `set()` —
    /// `upsert_service`/`delete_service` adquirem o lock por conta própria,
    /// e encadear locks aqui seria deadlock.
    fn sync_services_table(&self, services_json: &str) -> Result<(), String> {
        let Ok(Value::Array(items)) = serde_json::from_str::<Value>(services_json) else {
            // Valores que não são lista não alteram a tabela.
            return Ok(());
        };
        let current_ids: std::collections::HashSet<&str> = items
            .iter()
            .filter_map(|item| item.get("id").and_then(|value| value.as_str()))
            .collect();

        // 1) Remove ids que saíram da lista.
        {
            let connection = self
                .0
                .lock()
                .map_err(|_| "Database connection is unavailable".to_string())?;
            let mut stmt = connection
                .prepare("SELECT id FROM services")
                .map_err(|error| format!("Could not query services: {error}"))?;
            let existing: Vec<String> = stmt
                .query_map([], |row| row.get::<_, String>(0))
                .map_err(|error| format!("Could not query services: {error}"))?
                .flatten()
                .collect();
            for id in existing {
                if !current_ids.contains(id.as_str()) {
                    connection
                        .execute("DELETE FROM services WHERE id = ?1", params![id])
                        .map_err(|error| format!("Could not delete service: {error}"))?;
                }
            }
        }

        // 2) Upserta cada item completo da lista; itens sem `id`/`type`
        // são ignorados (mesma tolerância da migração em `open`).
        for item in items.iter().filter(|item| {
            item.get("id").and_then(|value| value.as_str()).is_some()
                && item.get("type").and_then(|value| value.as_str()).is_some()
        }) {
            self.upsert_service(item)?;
        }
        Ok(())
    }

    pub fn delete(&self, key: &str) -> Result<(), String> {
        validate_storage_key(key)?;
        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        connection
            .execute("DELETE FROM app_storage WHERE key = ?1", params![key])
            .map(|_| ())
            .map_err(|error| format!("Could not delete from the local database: {error}"))
    }

    pub fn list_services(&self) -> Result<Vec<Value>, String> {
        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        let mut stmt = connection
            .prepare("SELECT config_json FROM services ORDER BY name")
            .map_err(|e| format!("Could not query services: {e}"))?;
        let rows = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| format!("Could not query services: {e}"))?;
        let mut out = Vec::new();
        for json_str in rows.flatten() {
            if let Ok(value) = serde_json::from_str::<Value>(&json_str) {
                out.push(value);
            }
        }
        Ok(out)
    }

    pub fn upsert_service(&self, service: &Value) -> Result<(), String> {
        let id = service
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "Service missing 'id' field".to_string())?
            .to_string();
        let service_type = service
            .get("type")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "Service missing 'type' field".to_string())?
            .to_string();
        let name = service
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("Unnamed")
            .to_string();
        let base_url = service
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let insecure = service
            .get("insecure")
            .and_then(|v| v.as_bool())
            .unwrap_or(false) as i64;
        let monitoring_paused = service
            .get("monitoringPaused")
            .and_then(|v| v.as_bool())
            .unwrap_or(false) as i64;
        let config_json = serde_json::to_string(service).unwrap_or_else(|_| "{}".to_string());

        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        connection
            .execute(
                "INSERT INTO services (id, type, name, base_url, insecure, monitoring_paused, config_json, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, CURRENT_TIMESTAMP)
                 ON CONFLICT(id) DO UPDATE SET
                     type = excluded.type,
                     name = excluded.name,
                     base_url = excluded.base_url,
                     insecure = excluded.insecure,
                     monitoring_paused = excluded.monitoring_paused,
                     config_json = excluded.config_json,
                     updated_at = CURRENT_TIMESTAMP",
                params![id, service_type, name, base_url, insecure, monitoring_paused, config_json],
            )
            .map(|_| ())
            .map_err(|error| format!("Could not upsert service: {error}"))
    }

    pub fn delete_service(&self, id: &str) -> Result<(), String> {
        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        connection
            .execute("DELETE FROM services WHERE id = ?1", params![id])
            .map(|_| ())
            .map_err(|error| format!("Could not delete service: {error}"))
    }

    pub fn get_service_state(&self, service_id: &str) -> Result<Option<Value>, String> {
        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        connection
            .query_row(
                "SELECT service_id, health, error, updated_at, response_time_ms
                 FROM service_state WHERE service_id = ?1",
                params![service_id],
                |row| {
                    Ok(serde_json::json!({
                        "serviceId": row.get::<_, String>(0)?,
                        "health": row.get::<_, String>(1)?,
                        "error": row.get::<_, Option<String>>(2)?,
                        "updatedAt": row.get::<_, i64>(3).unwrap_or(0),
                        "responseTimeMs": row.get::<_, Option<i64>>(4)?,
                    }))
                },
            )
            .optional()
            .map_err(|error| format!("Could not read service state: {error}"))
    }

    pub fn set_service_state(
        &self,
        service_id: &str,
        health: &str,
        error: Option<&str>,
        response_time_ms: Option<i64>,
    ) -> Result<(), String> {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0);
        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        connection
            .execute(
                "INSERT INTO service_state (service_id, health, error, updated_at, response_time_ms)
                 VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT(service_id) DO UPDATE SET
                     health = excluded.health,
                     error = excluded.error,
                     updated_at = excluded.updated_at,
                     response_time_ms = excluded.response_time_ms",
                params![service_id, health, error, now, response_time_ms],
            )
            .map(|_| ())
            .map_err(|error| format!("Could not update service state: {error}"))
    }

    pub fn append_history_sample(
        &self,
        service_id: &str,
        at: i64,
        health: &str,
        stats: &[Value],
    ) -> Result<(), String> {
        let stats_json = serde_json::to_string(stats).unwrap_or_else(|_| "[]".to_string());
        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        connection
            .execute(
                "INSERT INTO history_samples (service_id, at, health, stats_json)
                 VALUES (?1, ?2, ?3, ?4)",
                params![service_id, at, health, stats_json],
            )
            .map(|_| ())
            .map_err(|error| format!("Could not append history sample: {error}"))
    }

    pub fn get_history_samples(
        &self,
        service_id: &str,
        retention_ms: i64,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<Value>, String> {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0);
        let cutoff = now - retention_ms;
        let connection = self
            .0
            .lock()
            .map_err(|_| "Database connection is unavailable".to_string())?;
        let mut stmt = connection
            .prepare(
                "SELECT at, health, stats_json FROM history_samples
                 WHERE service_id = ?1 AND at >= ?2 ORDER BY at DESC LIMIT ?3 OFFSET ?4",
            )
            .map_err(|e| format!("Could not query history: {e}"))?;
        let rows = stmt
            .query_map(params![service_id, cutoff, limit, offset], |row| {
                let at: i64 = row.get(0)?;
                let health: String = row.get(1)?;
                let stats_json: String = row.get(2)?;
                let stats: Vec<Value> = serde_json::from_str(&stats_json).unwrap_or_default();
                Ok(serde_json::json!({
                    "at": at,
                    "health": health,
                    "stats": stats,
                }))
            })
            .map_err(|e| format!("Could not query history: {e}"))?;
        let mut out = Vec::new();
        for v in rows.flatten() {
            out.push(v);
        }
        Ok(out)
    }
}

pub fn legacy_store_get(
    data_dir: impl AsRef<std::path::Path>,
    key: &str,
) -> Result<Option<String>, String> {
    validate_storage_key(key)?;
    let path = data_dir.as_ref().join("selfhub.json");
    if !path.exists() {
        return Ok(None);
    }
    let content = std::fs::read_to_string(&path)
        .map_err(|error| format!("Could not read the legacy store: {error}"))?;
    let parsed: Value = serde_json::from_str(&content)
        .map_err(|error| format!("Could not parse the legacy store: {error}"))?;
    Ok(parsed.get(key).map(|value| value.to_string()))
}

pub fn validate_storage_key(key: &str) -> Result<(), String> {
    if key.trim().is_empty() || key.len() > 128 {
        return Err("Invalid storage key".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::SqliteStore;

    #[test]
    fn sqlite_store_reads_and_updates_json_values() {
        let store = SqliteStore::open(":memory:").expect("database should open");
        assert_eq!(store.get("preferences".into()).unwrap(), None);

        store
            .set("preferences".into(), r#"{"mode":"dark"}"#.into())
            .unwrap();
        assert_eq!(
            store.get("preferences".into()).unwrap(),
            Some(r#"{"mode":"dark"}"#.into())
        );
    }

    #[test]
    fn sqlite_store_rejects_invalid_json() {
        let store = SqliteStore::open(":memory:").expect("database should open");
        assert!(store.set("preferences".into(), "not-json".into()).is_err());
    }

    #[test]
    fn services_round_trip_through_sqlite() {
        let store = SqliteStore::open(":memory:").expect("database should open");
        let svc = serde_json::json!({
            "id": "navidrome-1",
            "type": "navidrome",
            "name": "Navidrome",
            "baseUrl": "http://navidrome.local",
            "insecure": false,
        });
        store.upsert_service(&svc).unwrap();
        let list = store.list_services().unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].get("id").unwrap(), "navidrome-1");
        assert_eq!(list[0].get("baseUrl").unwrap(), "http://navidrome.local");

        store.delete_service("navidrome-1").unwrap();
        assert!(store.list_services().unwrap().is_empty());
    }

    #[test]
    fn set_services_key_keeps_table_in_sync() {
        let store = SqliteStore::open(":memory:").expect("database should open");

        // Tabela populada diretamente primeiro.
        store
            .upsert_service(&serde_json::json!({
                "id": "navidrome-1",
                "type": "navidrome",
                "name": "Navidrome",
                "baseUrl": "http://navidrome.local",
            }))
            .unwrap();
        store
            .upsert_service(&serde_json::json!({
                "id": "pihole-1",
                "type": "pihole",
                "name": "Pi-hole",
                "baseUrl": "http://pihole.local",
            }))
            .unwrap();

        // A UI persiste a lista em app_storage (sem pihole) -> tabela segue.
        store
            .set(
                "services".into(),
                serde_json::json!([
                    {
                        "id": "navidrome-1",
                        "type": "navidrome",
                        "name": "Navidrome",
                        "baseUrl": "http://navidrome.local:4533",
                        "favorite": true,
                    }
                ])
                .to_string(),
            )
            .unwrap();
        let list = store.list_services().unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].get("id").unwrap(), "navidrome-1");
        // O upsert refletiu campos novos/alterados.
        assert_eq!(
            list[0].get("baseUrl").unwrap(),
            "http://navidrome.local:4533"
        );
        assert_eq!(list[0].get("favorite").unwrap(), &serde_json::json!(true));

        // Lista vazia esvazia a tabela.
        store.set("services".into(), "[]".into()).unwrap();
        assert!(store.list_services().unwrap().is_empty());
    }

    #[test]
    fn service_state_and_history_round_trip() {
        let store = SqliteStore::open(":memory:").expect("database should open");
        store.set_service_state("s1", "ok", None, Some(87)).unwrap();
        let st = store.get_service_state("s1").unwrap().unwrap();
        assert_eq!(st.get("health").unwrap(), "ok");
        assert_eq!(st.get("responseTimeMs").unwrap(), 87);

        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as i64;
        store
            .append_history_sample("s1", now_ms, "ok", &[])
            .unwrap();
        let h = store
            .get_history_samples("s1", crate::polling::DEFAULT_RETENTION_MS, 100, 0)
            .unwrap();
        assert_eq!(h.len(), 1);
    }
}

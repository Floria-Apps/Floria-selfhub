use floria_core::storage::Store;
use r2d2::{Pool, PooledConnection};
use r2d2_sqlite::rusqlite::OptionalExtension;
use r2d2_sqlite::{rusqlite, SqliteConnectionManager};
use serde_json::Value;
use std::error::Error;
use std::path::Path;
use std::sync::Arc;

type SqlitePool = Pool<SqliteConnectionManager>;
type SqlitePooledConn = PooledConnection<SqliteConnectionManager>;

/// Wrapper sobre r2d2 Pool para SQLite, implementa o trait `Store` do core.
/// Permite múltiplas conexões concorrentes no modo servidor.
#[derive(Clone)]
pub struct PooledSqliteStore {
    pool: Arc<SqlitePool>,
}

impl PooledSqliteStore {
    /// Cria um novo pool de conexões SQLite.
    /// `max_size` define o número máximo de conexões no pool (padrão: 10).
    pub fn open(
        path: impl AsRef<Path>,
        max_size: u32,
    ) -> Result<Self, Box<dyn Error + Send + Sync>> {
        let manager = SqliteConnectionManager::file(path).with_init(|conn| {
            conn.execute_batch(
                "PRAGMA journal_mode = WAL;
                 PRAGMA foreign_keys = ON;
                 PRAGMA busy_timeout = 5000;",
            )?;
            Ok(())
        });

        let pool = Pool::builder().max_size(max_size).build(manager)?;

        // Inicializa tabelas na primeira conexão
        let conn = pool.get()?;
        Self::init_tables(&conn)?;

        Ok(Self {
            pool: Arc::new(pool),
        })
    }

    /// Inicializa as tabelas necessárias.
    fn init_tables(conn: &SqlitePooledConn) -> Result<(), Box<dyn Error + Send + Sync>> {
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS app_storage (
                 key TEXT PRIMARY KEY NOT NULL,
                 value TEXT NOT NULL,
                 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS services (
                 id TEXT PRIMARY KEY NOT NULL,
                 value TEXT NOT NULL,
                 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS service_state (
                 service_id TEXT PRIMARY KEY NOT NULL,
                 health TEXT NOT NULL,
                 error TEXT,
                 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                 response_time_ms INTEGER
             );
             CREATE TABLE IF NOT EXISTS history_samples (
                 id INTEGER PRIMARY KEY AUTOINCREMENT,
                 service_id TEXT NOT NULL,
                 at INTEGER NOT NULL,
                 health TEXT NOT NULL,
                 stats TEXT NOT NULL,
                 FOREIGN KEY(service_id) REFERENCES services(id)
             );
             CREATE INDEX IF NOT EXISTS idx_history_service_id_at ON history_samples(service_id, at);",
        )?;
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
        Ok(())
    }

    /// Obtém uma conexão do pool.
    fn conn(&self) -> Result<SqlitePooledConn, Box<dyn Error + Send + Sync>> {
        Ok(self.pool.get()?)
    }
}

impl Store for PooledSqliteStore {
    fn get(&self, key: &str) -> Result<Option<String>, Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        let value: Option<String> = conn
            .query_row(
                "SELECT value FROM app_storage WHERE key = ?1",
                rusqlite::params![key],
                |row| row.get(0),
            )
            .optional()?;
        Ok(value)
    }

    fn set(&self, key: &str, value: &str) -> Result<(), Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        conn.execute(
            "INSERT INTO app_storage (key, value, updated_at) VALUES (?1, ?2, CURRENT_TIMESTAMP)
             ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = CURRENT_TIMESTAMP",
            rusqlite::params![key, value],
        )?;
        Ok(())
    }

    fn delete(&self, key: &str) -> Result<(), Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        conn.execute(
            "DELETE FROM app_storage WHERE key = ?1",
            rusqlite::params![key],
        )?;
        Ok(())
    }

    fn list_services(&self) -> Result<Vec<Value>, Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        let mut stmt = conn.prepare("SELECT value FROM services")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;

        let mut services = Vec::new();
        for row in rows {
            services.push(serde_json::from_str::<Value>(&row?)?);
        }
        Ok(services)
    }

    fn upsert_service(&self, service: &Value) -> Result<(), Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        let value = service.to_string();
        let id = service
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or("service missing id")?;

        conn.execute(
            "INSERT INTO services (id, value, updated_at) VALUES (?1, ?2, CURRENT_TIMESTAMP)
             ON CONFLICT(id) DO UPDATE SET value = ?2, updated_at = CURRENT_TIMESTAMP",
            rusqlite::params![id, value],
        )?;

        Ok(())
    }

    fn delete_service(&self, id: &str) -> Result<(), Box<dyn Error + Send + Sync>> {
        let mut conn = self.conn()?;
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM service_state WHERE service_id = ?1",
            rusqlite::params![id],
        )?;
        tx.execute(
            "DELETE FROM history_samples WHERE service_id = ?1",
            rusqlite::params![id],
        )?;
        tx.execute("DELETE FROM services WHERE id = ?1", rusqlite::params![id])?;
        tx.commit()?;
        Ok(())
    }

    fn get_service_state(&self, id: &str) -> Result<Option<Value>, Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        let row = conn
            .query_row(
                "SELECT health, error,
                    CASE
                        WHEN typeof(updated_at) = 'integer' THEN updated_at
                        ELSE COALESCE(CAST(strftime('%s', updated_at) AS INTEGER) * 1000, 0)
                    END,
                    response_time_ms
                 FROM service_state WHERE service_id = ?1",
                rusqlite::params![id],
                |row| {
                    Ok(serde_json::json!({
                        "health": row.get::<_, String>(0)?,
                        "error": row.get::<_, Option<String>>(1)?,
                        "updatedAt": row.get::<_, i64>(2)?,
                        "responseTimeMs": row.get::<_, Option<i64>>(3)?,
                    }))
                },
            )
            .optional()?;
        Ok(row)
    }

    fn set_service_state(
        &self,
        id: &str,
        health: &str,
        error: Option<&str>,
        response_time_ms: Option<i64>,
    ) -> Result<(), Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        conn.execute(
            "INSERT INTO service_state (service_id, health, error, updated_at, response_time_ms)
             VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP, ?4)
             ON CONFLICT(service_id) DO UPDATE SET
                 health = excluded.health,
                 error = excluded.error,
                 updated_at = CURRENT_TIMESTAMP,
                 response_time_ms = excluded.response_time_ms",
            rusqlite::params![id, health, error, response_time_ms],
        )?;
        Ok(())
    }

    fn append_history_sample(
        &self,
        service_id: &str,
        at: i64,
        health: &str,
        stats: &[Value],
    ) -> Result<(), Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        let stats_str = serde_json::to_string(stats).unwrap_or_else(|_| "[]".to_string());
        conn.execute(
            "INSERT INTO history_samples (service_id, at, health, stats) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![service_id, at, health, stats_str],
        )?;
        Ok(())
    }

    fn get_history_samples(
        &self,
        service_id: &str,
        since_ms: i64,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<Value>, Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0);
        let cutoff = now - since_ms;
        let mut stmt = conn.prepare(
            "SELECT at, health, stats FROM history_samples
             WHERE service_id = ?1 AND at >= ?2
             ORDER BY at DESC LIMIT ?3 OFFSET ?4",
        )?;
        let rows = stmt.query_map(
            rusqlite::params![service_id, cutoff, limit, offset],
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            },
        )?;

        let mut samples = Vec::new();
        for row in rows {
            let (at, health, stats_json) = row?;
            let stats = serde_json::from_str::<Value>(&stats_json)?;
            samples.push(serde_json::json!({
                "at": at,
                "health": health,
                "stats": stats,
            }));
        }
        Ok(samples)
    }
}

#[cfg(test)]
mod tests {
    use super::PooledSqliteStore;
    use floria_core::storage::Store;
    use r2d2_sqlite::rusqlite;
    use serde_json::{json, Value};

    fn service() -> Value {
        json!({
            "id": "service-1",
            "type": "gatus",
            "name": "Gatus",
            "baseUrl": "http://localhost:8080",
        })
    }

    #[test]
    fn deleting_service_removes_history_and_state_before_service() {
        let store = PooledSqliteStore::open(":memory:", 1).expect("store should open");
        store
            .upsert_service(&service())
            .expect("service should save");
        store
            .set_service_state("service-1", "good", None, Some(52))
            .expect("state should save");
        let state = store
            .get_service_state("service-1")
            .expect("state should load")
            .expect("state should exist");
        assert!(state["updatedAt"].as_i64().is_some_and(|at| at > 0));
        assert_eq!(state["responseTimeMs"], 52);
        store
            .append_history_sample("service-1", 1, "good", &[])
            .expect("history should save");

        store
            .delete_service("service-1")
            .expect("service and dependent data should delete");

        assert!(store
            .list_services()
            .expect("services should load")
            .is_empty());
        assert!(store
            .get_service_state("service-1")
            .expect("state should load")
            .is_none());
        assert!(store
            .get_history_samples("service-1", i64::MAX, 10, 0)
            .expect("history should load")
            .is_empty());
    }

    #[test]
    fn updating_service_with_history_does_not_replace_the_parent_row() {
        let store = PooledSqliteStore::open(":memory:", 1).expect("store should open");
        store
            .upsert_service(&service())
            .expect("service should save");
        store
            .append_history_sample("service-1", 1, "good", &[])
            .expect("history should save");
        let mut updated = service();
        updated["name"] = json!("Updated Gatus");

        store
            .upsert_service(&updated)
            .expect("service should update without replacing its row");

        assert_eq!(
            store.list_services().expect("services should load")[0]["name"],
            "Updated Gatus"
        );
    }

    #[test]
    fn malformed_persisted_service_json_returns_an_error() {
        let store = PooledSqliteStore::open(":memory:", 1).expect("store should open");
        let conn = store.conn().expect("connection should be available");
        conn.execute(
            "INSERT INTO services (id, value) VALUES (?1, ?2)",
            rusqlite::params!["service-1", "{invalid"],
        )
        .expect("corrupt row should insert");
        drop(conn);

        assert!(store.list_services().is_err());
    }

    #[test]
    fn malformed_history_stats_return_an_error() {
        let store = PooledSqliteStore::open(":memory:", 1).expect("store should open");
        store
            .upsert_service(&service())
            .expect("service should save");
        let conn = store.conn().expect("connection should be available");
        conn.execute(
            "INSERT INTO history_samples (service_id, at, health, stats) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params!["service-1", current_time_ms(), "good", "{invalid"],
        )
        .expect("corrupt row should insert");
        drop(conn);

        assert!(store
            .get_history_samples("service-1", i64::MAX, 10, 0)
            .is_err());
    }

    fn current_time_ms() -> i64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock should be after Unix epoch")
            .as_millis() as i64
    }
}

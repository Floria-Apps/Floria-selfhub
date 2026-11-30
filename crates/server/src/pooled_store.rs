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
                 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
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
        let rows = stmt.query_map([], |row| {
            let value: String = row.get(0)?;
            Ok(serde_json::from_str::<Value>(&value).unwrap_or(Value::Null))
        })?;

        let mut services = Vec::new();
        for row in rows {
            services.push(row?);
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

        // Sincroniza campos principais para índices/consultas rápidas
        let _name = service.get("name").and_then(|v| v.as_str()).unwrap_or("");
        let _service_type = service.get("type").and_then(|v| v.as_str()).unwrap_or("");
        let _base_url = service
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let _insecure = service
            .get("insecure")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let _monitoring_paused = service
            .get("monitoringPaused")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let _alias = service.get("alias").and_then(|v| v.as_str());
        let _slug = service.get("slug").and_then(|v| v.as_str());
        let _favorite = service
            .get("favorite")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let _group = service.get("group").and_then(|v| v.as_str());

        conn.execute(
            "INSERT OR REPLACE INTO services (id, value, updated_at) VALUES (?1, ?2, CURRENT_TIMESTAMP)",
            rusqlite::params![id, value],
        )?;
        Ok(())
    }

    fn delete_service(&self, id: &str) -> Result<(), Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        conn.execute("DELETE FROM services WHERE id = ?1", rusqlite::params![id])?;
        conn.execute(
            "DELETE FROM service_state WHERE service_id = ?1",
            rusqlite::params![id],
        )?;
        conn.execute(
            "DELETE FROM history_samples WHERE service_id = ?1",
            rusqlite::params![id],
        )?;
        Ok(())
    }

    fn get_service_state(&self, id: &str) -> Result<Option<Value>, Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        let row = conn
            .query_row(
                "SELECT health, error, updated_at FROM service_state WHERE service_id = ?1",
                rusqlite::params![id],
                |row| {
                    Ok(serde_json::json!({
                        "health": row.get::<_, String>(0)?,
                        "error": row.get::<_, Option<String>>(1)?,
                        "updatedAt": row.get::<_, String>(2)?,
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
    ) -> Result<(), Box<dyn Error + Send + Sync>> {
        let conn = self.conn()?;
        conn.execute(
            "INSERT INTO service_state (service_id, health, error, updated_at) VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP)
             ON CONFLICT(service_id) DO UPDATE SET health = ?2, error = ?3, updated_at = CURRENT_TIMESTAMP",
            rusqlite::params![id, health, error],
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
        let rows = stmt.query_map(rusqlite::params![service_id, cutoff, limit, offset], |row| {
            Ok(serde_json::json!({
                "at": row.get::<_, i64>(0)?,
                "health": row.get::<_, String>(1)?,
                "stats": serde_json::from_str::<Value>(&row.get::<_, String>(2)?).unwrap_or(Value::Null),
            }))
        })?;

        let mut samples = Vec::new();
        for row in rows {
            samples.push(row?);
        }
        Ok(samples)
    }
}

pub mod sqlite;

pub use sqlite::{legacy_store_get, validate_storage_key, SqliteStore};

use serde_json::Value;
use std::error::Error;

/// Trait para abstrair o armazenamento, permitindo implementações
/// com pool de conexões (server) ou conexão única (Tauri).
pub trait Store: Send + Sync + 'static {
    fn get(&self, key: &str) -> Result<Option<String>, Box<dyn Error + Send + Sync>>;
    fn set(&self, key: &str, value: &str) -> Result<(), Box<dyn Error + Send + Sync>>;
    fn delete(&self, key: &str) -> Result<(), Box<dyn Error + Send + Sync>>;
    fn list_services(&self) -> Result<Vec<Value>, Box<dyn Error + Send + Sync>>;
    fn upsert_service(&self, service: &Value) -> Result<(), Box<dyn Error + Send + Sync>>;
    fn delete_service(&self, id: &str) -> Result<(), Box<dyn Error + Send + Sync>>;
    fn get_service_state(&self, id: &str) -> Result<Option<Value>, Box<dyn Error + Send + Sync>>;
    fn set_service_state(
        &self,
        id: &str,
        health: &str,
        error: Option<&str>,
        response_time_ms: Option<i64>,
    ) -> Result<(), Box<dyn Error + Send + Sync>>;
    fn append_history_sample(
        &self,
        service_id: &str,
        at: i64,
        health: &str,
        stats: &[Value],
    ) -> Result<(), Box<dyn Error + Send + Sync>>;
    fn get_history_samples(
        &self,
        service_id: &str,
        since_ms: i64,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<Value>, Box<dyn Error + Send + Sync>>;
}

impl Store for SqliteStore {
    fn get(&self, key: &str) -> Result<Option<String>, Box<dyn Error + Send + Sync>> {
        SqliteStore::get(self, key.to_string()).map_err(Into::into)
    }

    fn set(&self, key: &str, value: &str) -> Result<(), Box<dyn Error + Send + Sync>> {
        SqliteStore::set(self, key.to_string(), value.to_string()).map_err(Into::into)
    }

    fn delete(&self, key: &str) -> Result<(), Box<dyn Error + Send + Sync>> {
        SqliteStore::delete(self, key).map_err(Into::into)
    }

    fn list_services(&self) -> Result<Vec<Value>, Box<dyn Error + Send + Sync>> {
        SqliteStore::list_services(self).map_err(Into::into)
    }

    fn upsert_service(&self, service: &Value) -> Result<(), Box<dyn Error + Send + Sync>> {
        SqliteStore::upsert_service(self, service).map_err(Into::into)
    }

    fn delete_service(&self, id: &str) -> Result<(), Box<dyn Error + Send + Sync>> {
        SqliteStore::delete_service(self, id).map_err(Into::into)
    }

    fn get_service_state(&self, id: &str) -> Result<Option<Value>, Box<dyn Error + Send + Sync>> {
        SqliteStore::get_service_state(self, id).map_err(Into::into)
    }

    fn set_service_state(
        &self,
        id: &str,
        health: &str,
        error: Option<&str>,
        response_time_ms: Option<i64>,
    ) -> Result<(), Box<dyn Error + Send + Sync>> {
        SqliteStore::set_service_state(self, id, health, error, response_time_ms)
            .map_err(Into::into)
    }

    fn append_history_sample(
        &self,
        service_id: &str,
        at: i64,
        health: &str,
        stats: &[Value],
    ) -> Result<(), Box<dyn Error + Send + Sync>> {
        SqliteStore::append_history_sample(self, service_id, at, health, stats).map_err(Into::into)
    }

    fn get_history_samples(
        &self,
        service_id: &str,
        since_ms: i64,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<Value>, Box<dyn Error + Send + Sync>> {
        SqliteStore::get_history_samples(self, service_id, since_ms, limit, offset)
            .map_err(Into::into)
    }
}

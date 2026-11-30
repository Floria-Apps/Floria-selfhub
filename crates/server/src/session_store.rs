use async_trait::async_trait;
use floria_core::storage::SqliteStore;
use time::OffsetDateTime;
use tokio::task;
use tower_sessions_core::{
    session::{Id, Record},
    session_store::{self, SessionStore},
};

/// Sessões persistidas no mesmo SQLite do `core`.
#[derive(Clone, Debug)]
pub struct SqliteSessionStore {
    store: SqliteStore,
}

impl SqliteSessionStore {
    pub fn new(store: SqliteStore) -> Self {
        Self { store }
    }
}

// Implementação lazy: cria a tabela no primeiro uso via execute_batch através
// de um método que precisamos adicionar ao SqliteStore. Como o core não conhece
// sessões, guardamos as sessões na tabela app_storage com prefixo "session:".
// Isso evita mudar o schema do core.

#[async_trait]
impl SessionStore for SqliteSessionStore {
    async fn create(&self, session_record: &mut Record) -> session_store::Result<()> {
        // Evita colisão de id (raro, mas o trait pede).
        let store = self.store.clone();
        let record = session_record.clone();
        task::spawn_blocking(move || {
            // (simplificação: aceita o id gerado pelo tower-sessions)
            let value = serde_json::to_string(&record)
                .map_err(|e| session_store::Error::Encode(e.to_string()))?;
            store
                .set(format!("session:{}", record.id.0), value)
                .map_err(session_store::Error::Backend)?;
            Ok::<(), session_store::Error>(())
        })
        .await
        .map_err(|e| session_store::Error::Backend(e.to_string()))??;
        Ok(())
    }

    async fn save(&self, session_record: &Record) -> session_store::Result<()> {
        let store = self.store.clone();
        let rec = session_record.clone();
        task::spawn_blocking(move || {
            let value = serde_json::to_string(&rec)
                .map_err(|e| session_store::Error::Encode(e.to_string()))?;
            store
                .set(format!("session:{}", rec.id.0), value)
                .map_err(session_store::Error::Backend)?;
            Ok::<(), session_store::Error>(())
        })
        .await
        .map_err(|e| session_store::Error::Backend(e.to_string()))??;
        Ok(())
    }

    async fn load(&self, session_id: &Id) -> session_store::Result<Option<Record>> {
        let store = self.store.clone();
        let id = *session_id;
        let result = task::spawn_blocking(move || {
            match store.get(format!("session:{}", id.0)) {
                Ok(Some(v)) => {
                    let rec: Record = serde_json::from_str(&v)
                        .map_err(|e| session_store::Error::Decode(e.to_string()))?;
                    // Expirado?
                    if rec.expiry_date <= OffsetDateTime::now_utc() {
                        let _ = store.delete(&format!("session:{}", id.0));
                        return Ok(None);
                    }
                    Ok(Some(rec))
                }
                Ok(None) => Ok(None),
                Err(e) => Err(session_store::Error::Backend(e)),
            }
        })
        .await
        .map_err(|e| session_store::Error::Backend(e.to_string()))?;
        result
    }

    async fn delete(&self, session_id: &Id) -> session_store::Result<()> {
        let store = self.store.clone();
        let id = *session_id;
        task::spawn_blocking(move || {
            let _ = store.delete(&format!("session:{}", id.0));
            Ok::<(), session_store::Error>(())
        })
        .await
        .map_err(|e| session_store::Error::Backend(e.to_string()))??;
        Ok(())
    }
}

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Configuração de um serviço, tal como persistida na tabela `services`.
///
/// Espelha o `ServiceConfig` do frontend (sem segredos — estes vêm do
/// `SecretStore`). O campo `type` é renomeado de `service_type` porque
/// `type` é palavra reservada em Rust.
#[derive(Clone, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ServiceConfig {
    pub id: String,
    #[serde(rename = "type")]
    pub service_type: String,
    pub name: String,
    pub base_url: String,
    pub slug: Option<String>,
    pub insecure: Option<bool>,
    pub monitoring_paused: Option<bool>,
    pub poll_interval_secs: Option<u64>,
}

impl ServiceConfig {
    pub fn is_paused(&self) -> bool {
        self.monitoring_paused.unwrap_or(false)
    }

    pub fn poll_interval(&self) -> u64 {
        self.poll_interval_secs.unwrap_or(60)
    }
}

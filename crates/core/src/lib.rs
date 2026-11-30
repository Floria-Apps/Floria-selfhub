//! Lógica de negócio compartilhada do Floria SelfHub.
//!
//! Este crate não depende de Tauri. O código async (reqwest, `tokio::join!`
//! em alguns adaptadores) é agendado pelo runtime do consumidor — desktop
//! (`src-tauri`) ou servidor (`floria-server`).

pub mod errors;
pub mod models;
pub mod polling;
pub mod secrets;
pub mod services;
pub mod storage;

pub use models::ServiceConfig;
pub use secrets::{validate_service_id, SecretStore, ServiceCredentials};
pub use services::navidrome::{NavidromeConfig, NavidromeItem, NavidromeSnapshot};
pub use storage::{SqliteStore, Store};

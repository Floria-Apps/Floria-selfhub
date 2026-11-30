//! Abstração de segredos, desenhada cedo (Fase 0) para os dois modos.
//!
//! O desktop usa keyring do sistema; o servidor usa variável de ambiente,
//! Docker secret ou arquivo criptografado. O frontend **nunca** recebe esses
//! valores no modo servidor — a API trabalha só com `service_id`.

use serde::{Deserialize, Serialize};

/// Credenciais de um serviço, tal como hoje são guardadas no keyring.
#[derive(Debug, Serialize, Deserialize, Default, Clone, PartialEq, Eq)]
pub struct ServiceCredentials {
    pub token: Option<String>,
    pub username: Option<String>,
    pub password: Option<String>,
}

impl ServiceCredentials {
    pub fn is_empty(&self) -> bool {
        self.token.is_none() && self.username.is_none() && self.password.is_none()
    }
}

/// Valida o identificador usado como chave de segredo.
///
/// Aceita apenas `[A-Za-z0-9_-]` com até 128 bytes, para não vazar para
/// fora do namespace esperado pelo backend de armazenamento.
pub fn validate_service_id(service_id: &str) -> Result<(), String> {
    if service_id.is_empty()
        || service_id.len() > 128
        || !service_id.chars().all(|character| {
            character.is_ascii_alphanumeric() || character == '-' || character == '_'
        })
    {
        return Err("Invalid service identifier".into());
    }
    Ok(())
}

/// Backend de armazenamento de segredos.
///
/// O `core` só define o contrato. As implementações vivem em cada consumidor:
/// `KeyringSecretStore` no desktop (`src-tauri`) e `EnvSecretStore` no servidor
/// (`floria-server`), pois dependem de APIs específicas de cada ambiente.
pub trait SecretStore: Send + Sync {
    fn get(&self, service_id: &str) -> Result<Option<ServiceCredentials>, String>;
    fn set(&self, service_id: &str, credentials: &ServiceCredentials) -> Result<(), String>;
    fn delete(&self, service_id: &str) -> Result<(), String>;
}

#[cfg(test)]
mod tests {
    use super::{validate_service_id, ServiceCredentials};

    #[test]
    fn accepts_identifiers_with_hyphen_and_underscore() {
        assert!(validate_service_id("navidrome-1_a").is_ok());
    }

    #[test]
    fn rejects_blank_or_oversized_or_unsafe_identifiers() {
        assert!(validate_service_id("").is_err());
        assert!(validate_service_id("   ").is_err());
        assert!(validate_service_id(&"x".repeat(129)).is_err());
        assert!(validate_service_id("id with space").is_err());
        assert!(validate_service_id("id/../escape").is_err());
    }

    #[test]
    fn credentials_report_emptiness() {
        assert!(ServiceCredentials::default().is_empty());
        assert!(!ServiceCredentials {
            token: Some("t".into()),
            ..Default::default()
        }
        .is_empty());
    }
}

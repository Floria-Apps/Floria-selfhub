use floria_core::secrets::{validate_service_id, SecretStore, ServiceCredentials};

/// Backend de segredos do desktop, baseado no keyring do sistema operacional.
pub struct KeyringSecretStore;

impl KeyringSecretStore {
    fn entry(service_id: &str) -> Result<keyring::Entry, String> {
        validate_service_id(service_id)?;
        keyring::Entry::new("dev.selfhub.app", service_id)
            .map_err(|_| "Could not access the system credential store".to_string())
    }
}

impl SecretStore for KeyringSecretStore {
    fn get(&self, service_id: &str) -> Result<Option<ServiceCredentials>, String> {
        let entry = Self::entry(service_id)?;
        match entry.get_password() {
            Ok(value) => serde_json::from_str(&value)
                .map(Some)
                .map_err(|_| "Stored service credentials are invalid".to_string()),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err("Could not read from the system credential store".into()),
        }
    }

    fn set(&self, service_id: &str, credentials: &ServiceCredentials) -> Result<(), String> {
        let entry = Self::entry(service_id)?;
        if credentials.is_empty() {
            return match entry.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(_) => Err("Could not remove credentials from the system store".into()),
            };
        }

        let value = serde_json::to_string(credentials)
            .map_err(|_| "Could not encode service credentials".to_string())?;
        entry
            .set_password(&value)
            .map_err(|_| "Could not save to the system store".to_string())
    }

    fn delete(&self, service_id: &str) -> Result<(), String> {
        let entry = Self::entry(service_id)?;
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err("Could not remove credentials from the system store".into()),
        }
    }
}

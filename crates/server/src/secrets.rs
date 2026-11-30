use aead::{Aead, KeyInit};
use chacha20poly1305::{ChaCha20Poly1305, Key, Nonce};
use floria_core::secrets::{validate_service_id, SecretStore, ServiceCredentials};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

/// Segredos do servidor vindos de variáveis de ambiente (e, opcionalmente, de
/// um arquivo JSON apontado por `SELFHUB_SECRETS_FILE`).
///
/// Convenção de variável: `SELFHUB_SECRET_<ID>` com valor JSON
/// `{"token":..., "username":..., "password":...}`.
#[derive(Clone)]
pub struct EnvSecretStore {
    cache: std::sync::Arc<Mutex<Option<HashMap<String, ServiceCredentials>>>>,
}

impl EnvSecretStore {
    pub fn new() -> Self {
        Self {
            cache: std::sync::Arc::new(Mutex::new(None)),
        }
    }

    fn load(&self) -> HashMap<String, ServiceCredentials> {
        let mut guard = self.cache.lock().expect("secret cache lock poisoned");
        if let Some(cached) = guard.as_ref() {
            return cached.clone();
        }
        let mut map = HashMap::new();

        // Arquivo JSON opcional.
        if let Ok(path) = std::env::var("SELFHUB_SECRETS_FILE") {
            if let Ok(content) = std::fs::read_to_string(&path) {
                if let Ok(parsed) =
                    serde_json::from_str::<HashMap<String, ServiceCredentials>>(&content)
                {
                    map.extend(parsed);
                }
            }
        }

        // Variáveis de ambiente SELFHUB_SECRET_<ID>.
        for (key, val) in std::env::vars() {
            if let Some(suffix) = key.strip_prefix("SELFHUB_SECRET_") {
                let id = suffix.to_lowercase().replace('_', "-");
                if let Ok(creds) = serde_json::from_str::<ServiceCredentials>(&val) {
                    map.insert(id, creds);
                }
            }
        }

        *guard = Some(map.clone());
        map
    }
}

impl Default for EnvSecretStore {
    fn default() -> Self {
        Self::new()
    }
}

/// Backend de segredos em arquivo criptografado (ChaCha20-Poly1305), para o
/// modo servidor com gerenciamento via UI web.
///
/// O arquivo (`<data_dir>/secrets.enc`) guarda o mapa completo
/// `{service_id -> credenciais}` como JSON cifrado:
/// `{"v":1,"n":"<nonce hex 12B>","d":"<ciphertext hex>"}`.
///
/// A chave mestra vem de `SELFHUB_SECRETS_KEY` (64 hex = 32 bytes).
/// Escrita é atômica (arquivo temporário + rename) e o arquivo é criado com
/// permissão `0600`.
pub struct EncryptedFileSecretStore {
    key: Key,
    path: PathBuf,
}

const ENCRYPTED_VERSION: u8 = 1;

impl EncryptedFileSecretStore {
    pub fn new(key: Key, path: PathBuf) -> Self {
        Self { key, path }
    }

    fn fresh_nonce() -> Nonce {
        let uuid = uuid::Uuid::new_v4();
        let bytes = uuid.as_bytes(); // &[u8; 16]
        Nonce::try_from(&bytes[..12]).expect("nonce has 12 bytes")
    }

    /// Lê e decifra o mapa de segredos; arquivo ausente vira mapa vazio.
    fn load_map(&self) -> Result<HashMap<String, ServiceCredentials>, String> {
        let content = match std::fs::read(&self.path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(HashMap::new()),
            Err(error) => return Err(format!("could not read secret file: {error}")),
        };
        let envelope: serde_json::Value = serde_json::from_slice(&content)
            .map_err(|error| format!("invalid secret file: {error}"))?;
        let version = envelope
            .get("v")
            .and_then(|value| value.as_u64())
            .unwrap_or(0);
        if version != ENCRYPTED_VERSION as u64 {
            return Err("unsupported secret file version".into());
        }
        let nonce_hex = envelope
            .get("n")
            .and_then(|value| value.as_str())
            .ok_or_else(|| "secret file missing nonce".to_string())?;
        let ciphertext_hex = envelope
            .get("d")
            .and_then(|value| value.as_str())
            .ok_or_else(|| "secret file missing ciphertext".to_string())?;
        let nonce_bytes = decode_hex(nonce_hex)
            .map_err(|error| format!("secret file nonce is not valid hex: {error}"))?;
        let nonce = Nonce::try_from(nonce_bytes.as_slice())
            .map_err(|_| "secret file nonce has wrong length".to_string())?;
        let ciphertext = decode_hex(ciphertext_hex)
            .map_err(|error| format!("secret file ciphertext is not valid hex: {error}"))?;
        let cipher = ChaCha20Poly1305::new(&self.key);
        let plaintext = cipher.decrypt(&nonce, ciphertext.as_slice()).map_err(|_| {
            "could not decrypt secret file (wrong SELFHUB_SECRETS_KEY?)".to_string()
        })?;
        let map: HashMap<String, ServiceCredentials> = serde_json::from_slice(&plaintext)
            .map_err(|error| format!("invalid secret payload: {error}"))?;
        Ok(map)
    }

    fn save_map(&self, map: &HashMap<String, ServiceCredentials>) -> Result<(), String> {
        let plaintext = serde_json::to_vec(map)
            .map_err(|error| format!("could not serialize secrets: {error}"))?;
        let nonce = Self::fresh_nonce();
        let cipher = ChaCha20Poly1305::new(&self.key);
        let ciphertext = cipher
            .encrypt(&nonce, plaintext.as_slice())
            .map_err(|error| format!("encryption failed: {error}"))?;
        let envelope = serde_json::json!({
            "v": ENCRYPTED_VERSION,
            "n": encode_hex(&nonce[..]),
            "d": encode_hex(&ciphertext),
        });
        let bytes = serde_json::to_vec_pretty(&envelope)
            .map_err(|error| format!("could not serialize envelope: {error}"))?;

        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|error| format!("could not create data dir: {error}"))?;
        }
        let tmp_name = format!(
            "{}.tmp",
            self.path.file_name().unwrap_or_default().to_string_lossy()
        );
        let tmp = self.path.with_file_name(tmp_name);
        let _ = std::fs::remove_file(&tmp); // garante criação nova no unix (permissoes 0600)
        let mut file: std::fs::File = {
            #[cfg(unix)]
            {
                use std::os::unix::fs::OpenOptionsExt;
                std::fs::OpenOptions::new()
                    .write(true)
                    .create(true)
                    .truncate(true)
                    .mode(0o600)
                    .open(&tmp)
                    .map_err(|error| format!("could not create secret file: {error}"))?
            }
            #[cfg(not(unix))]
            {
                std::fs::File::create(&tmp)
                    .map_err(|error| format!("could not create secret file: {error}"))?
            }
        };
        {
            use std::io::Write;
            file.write_all(&bytes)
                .map_err(|error| format!("could not write secret file: {error}"))?;
            file.sync_all()
                .map_err(|error| format!("could not sync secret file: {error}"))?;
        }
        std::fs::rename(&tmp, &self.path)
            .map_err(|error| format!("could not finalize secret file: {error}"))?;
        Ok(())
    }
}

fn encode_hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push_str(&format!("{byte:02x}"));
    }
    out
}

fn decode_hex(text: &str) -> Result<Vec<u8>, String> {
    let text = text.trim();
    if !text.len().is_multiple_of(2) {
        return Err("odd-length hex".into());
    }
    text.as_bytes()
        .chunks(2)
        .map(|pair| {
            u8::from_str_radix(std::str::from_utf8(pair).map_err(|_| "not utf8")?, 16)
                .map_err(|_| "invalid hex digit".to_string())
        })
        .collect()
}

/// Escolhe o backend de segredos do servidor.
///
/// Com `SELFHUB_SECRETS_KEY` válida (64 hex = 32 bytes), usa o arquivo
/// criptografado em `<data_dir>/secrets.enc`. Sem a variável, faz fallback
/// para o `EnvSecretStore` (somente leitura em runtime).
pub fn server_secret_store(data_dir: &Path) -> Arc<dyn SecretStore> {
    let key_result: Result<Key, String> = std::env::var("SELFHUB_SECRETS_KEY")
        .ok()
        .map(|key_hex| {
            let bytes = decode_hex(&key_hex)
                .map_err(|error| format!("SELFHUB_SECRETS_KEY is not valid hex: {error}"))?;
            if bytes.len() != 32 {
                return Err(format!(
                    "SELFHUB_SECRETS_KEY must be 64 hex chars (32 bytes), got {}",
                    bytes.len()
                ));
            }
            Key::try_from(bytes.as_slice())
                .map_err(|_| "SELFHUB_SECRETS_KEY must be 32 bytes".to_string())
        })
        .unwrap_or_else(|| Err("SELFHUB_SECRETS_KEY not set".to_string()));
    match key_result {
        Ok(key) => {
            tracing::info!("Using encrypted file secret store (SELFHUB_SECRETS_KEY set)");
            Arc::new(EncryptedFileSecretStore::new(
                key,
                data_dir.join("secrets.enc"),
            ))
        }
        Err(reason) => {
            tracing::warn!(
                "{reason}; falling back to env/secret-file secrets (read-only in runtime)"
            );
            Arc::new(EnvSecretStore::new())
        }
    }
}

impl SecretStore for EnvSecretStore {
    fn get(&self, service_id: &str) -> Result<Option<ServiceCredentials>, String> {
        validate_service_id(service_id)?;
        let map = self.load();
        Ok(map.get(service_id).cloned())
    }

    fn set(&self, service_id: &str, credentials: &ServiceCredentials) -> Result<(), String> {
        validate_service_id(service_id)?;
        // Em modo servidor, segredos vêm de env/arquivo — escrita em runtime
        // não é suportada. Retorna erro para deixar claro.
        let _ = (service_id, credentials);
        Err("Secrets are managed via environment variables or secret files in server mode".into())
    }

    fn delete(&self, service_id: &str) -> Result<(), String> {
        validate_service_id(service_id)?;
        Err("Secrets are managed via environment variables or secret files in server mode".into())
    }
}

impl SecretStore for EncryptedFileSecretStore {
    fn get(&self, service_id: &str) -> Result<Option<ServiceCredentials>, String> {
        validate_service_id(service_id)?;
        Ok(self.load_map()?.remove(service_id))
    }

    fn set(&self, service_id: &str, credentials: &ServiceCredentials) -> Result<(), String> {
        validate_service_id(service_id)?;
        let mut map = self.load_map()?;
        if credentials.is_empty() {
            map.remove(service_id);
        } else {
            map.insert(service_id.to_string(), credentials.clone());
        }
        self.save_map(&map)
    }

    fn delete(&self, service_id: &str) -> Result<(), String> {
        validate_service_id(service_id)?;
        let mut map = self.load_map()?;
        map.remove(service_id);
        self.save_map(&map)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_key() -> Key {
        let hex = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
        let bytes = decode_hex(hex).expect("valid hex");
        Key::try_from(bytes.as_slice()).expect("32 bytes")
    }

    fn test_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "floria-secrets-test-{}-{}",
            std::process::id(),
            tag
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn credentials() -> ServiceCredentials {
        ServiceCredentials {
            token: Some("t".into()),
            username: Some("u".into()),
            password: Some("p".into()),
        }
    }

    #[test]
    fn encrypted_file_roundtrip() {
        let dir = test_dir("roundtrip");
        let store = EncryptedFileSecretStore::new(test_key(), dir.join("secrets.enc"));

        assert_eq!(store.get("svc-a").unwrap(), None);
        store.set("svc-a", &credentials()).unwrap();
        let loaded = store.get("svc-a").unwrap().unwrap();
        assert_eq!(loaded.token.as_deref(), Some("t"));
        assert_eq!(loaded.username.as_deref(), Some("u"));
        assert_eq!(loaded.password.as_deref(), Some("p"));

        // Arquivo existe com a estrutura esperada (v/n/d).
        let raw = std::fs::read_to_string(dir.join("secrets.enc")).unwrap();
        let envelope: serde_json::Value = serde_json::from_str(&raw).unwrap();
        assert_eq!(envelope["v"], 1);
        assert!(envelope["n"].is_string());
        assert!(envelope["d"].is_string());

        // set com credenciais vazias remove a entrada.
        store.set("svc-a", &ServiceCredentials::default()).unwrap();
        assert_eq!(store.get("svc-a").unwrap(), None);

        // delete em id inexistente não é erro.
        store.delete("ghost").unwrap();
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn wrong_key_fails_to_decrypt() {
        let dir = test_dir("wrongkey");
        let path = dir.join("secrets.enc");
        let writer = EncryptedFileSecretStore::new(test_key(), path.clone());
        writer.set("svc-a", &credentials()).unwrap();

        let mut other = test_key();
        other[0] ^= 0xff;
        let reader = EncryptedFileSecretStore::new(other, path);
        let error = reader.get("svc-a").unwrap_err();
        assert!(error.contains("decrypt"), "unexpected error: {error}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn hex_codec_roundtrip_and_errors() {
        assert_eq!(decode_hex("00ff").unwrap(), vec![0x00, 0xff]);
        assert!(decode_hex("abc").is_err()); // tamanho ímpar
        assert!(decode_hex("0x").is_err()); // dígito inválido
        assert_eq!(encode_hex(&[0x00, 0xab, 0xff]), "00abff");
    }

    #[test]
    fn server_secret_store_falls_back_to_env_without_key() {
        // Garante que a chave não esteja no ambiente (casos em que esteja,
        // o teste seria enganoso — falha explícita).
        if std::env::var("SELFHUB_SECRETS_KEY").is_ok() {
            eprintln!("SELFHUB_SECRETS_KEY is set in test env; skipping fallback assertion");
            return;
        }
        let dir = test_dir("fallback");
        let store = server_secret_store(&dir);
        // Sem chave mestra, o fallback é o EnvSecretStore: set em runtime é erro.
        let error = store.set("svc-a", &credentials()).unwrap_err();
        assert!(error.contains("environment"), "unexpected error: {error}");
        let _ = std::fs::remove_dir_all(&dir);
    }
}

use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use reqwest::Client;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CupConfig {
    pub base_url: String,
    #[serde(default)]
    pub insecure: Option<bool>,
}

/// Snapshot estruturado: Rust faz o parse dos dados e agrega os contadores;
/// o frontend (cup-map.ts) aplica o i18n e a formatação de exibição.
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CupSnapshot {
    pub health: String,
    pub last_updated: Option<String>,
    pub monitored: u64,
    pub updates_available: u64,
    pub up_to_date: u64,
    pub unknown: u64,
    pub major_updates: u64,
    pub minor_updates: u64,
    pub patch_updates: u64,
    pub digest_updates: u64,
    /// Ordenado: servidor local primeiro, depois por agente; dentro de cada
    /// servidor, com atualização → desconhecidas → em dia; major antes de
    /// minor/patch/digest; desempate por título.
    pub items: Vec<CupItem>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CupItem {
    pub id: String,
    pub title: String,
    /// "warn" (com atualização), "idle" (verificação desconhecida) ou "up" (em dia).
    pub status: String,
    /// Agente/servidor do Cup; `None` para o host local.
    pub server: Option<String>,
    pub not_in_use: bool,
    /// "major" | "minor" | "patch", para atualização de versão.
    pub kind: Option<String>,
    /// Versão/tag atual (preferida de `parts.tag`, fallback `current_version`).
    pub from: Option<String>,
    /// Versão/tag nova (`new_tag` ?? `new_version`).
    pub to: Option<String>,
    /// Atualização por digest (sem tag de versão).
    pub is_digest_update: bool,
    /// Erro reportado pelo Cup quando a verificação falhou.
    pub error: Option<String>,
}

#[derive(Deserialize)]
struct CupResultInfoVersion {
    current_version: Option<String>,
    new_tag: Option<String>,
    new_version: Option<String>,
    version_update_type: Option<String>,
}

/// Discriminado pelo campo `type` ("version" | "digest") da resposta do Cup.
#[derive(Deserialize)]
#[serde(tag = "type")]
enum CupResultInfo {
    #[serde(rename = "version")]
    Version(CupResultInfoVersion),
    // Variant unitário: os detalhes do digest não são expostos na UI.
    #[serde(rename = "digest")]
    Digest,
}

#[derive(Deserialize)]
struct CupImageResult {
    error: Option<String>,
    has_update: Option<bool>,
    info: Option<CupResultInfo>,
}

/// Só o campo `tag` é usado para exibir a versão atual.
#[derive(Deserialize)]
struct CupImageParts {
    tag: Option<String>,
}

#[derive(Deserialize)]
struct CupImage {
    reference: Option<String>,
    in_use: Option<bool>,
    server: Option<String>,
    parts: Option<CupImageParts>,
    result: Option<CupImageResult>,
}

#[derive(Deserialize, Default)]
struct CupMetrics {
    monitored_images: Option<u64>,
    up_to_date: Option<u64>,
    updates_available: Option<u64>,
    update_available: Option<u64>,
    unknown: Option<u64>,
    major_updates: Option<u64>,
    minor_updates: Option<u64>,
    patch_updates: Option<u64>,
    other_updates: Option<u64>,
}

#[derive(Deserialize)]
struct CupData {
    images: Option<Vec<CupImage>>,
    metrics: Option<CupMetrics>,
    last_updated: Option<String>,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &CupConfig) -> Result<Client, String> {
    let key = format!("{}|{}", config.base_url, config.insecure.unwrap_or(false));
    if let Some(cached) = client_cache()
        .lock()
        .ok()
        .and_then(|g| g.get(&key).cloned())
    {
        return Ok(cached);
    }
    let client = Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(10))
        .danger_accept_invalid_certs(config.insecure.unwrap_or(false))
        .build()
        .map_err(|_| "@err.connect".to_string())?;
    if let Ok(mut guard) = client_cache().lock() {
        guard.insert(key, client.clone());
    }
    Ok(client)
}

async fn call_json<T: for<'de> Deserialize<'de>>(
    client: &Client,
    config: &CupConfig,
    path: &str,
) -> Result<T, String> {
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}{path}");
    let request = client.get(&url).header("Accept", "application/json");

    let response = request.send().await.map_err(crate::errors::request_error)?;
    let response = response
        .error_for_status()
        .map_err(crate::errors::request_error)?;
    response
        .json::<T>()
        .await
        .map_err(|_| "@cup.invalid".to_string())
}

fn has_update(img: &CupImage) -> bool {
    img.result.as_ref().and_then(|r| r.has_update) == Some(true)
}

fn is_unknown(img: &CupImage) -> bool {
    img.result.as_ref().and_then(|r| r.has_update).is_none()
}

fn version_info(img: &CupImage) -> Option<&CupResultInfoVersion> {
    match img.result.as_ref()?.info.as_ref()? {
        CupResultInfo::Version(v) => Some(v),
        _ => None,
    }
}

fn kind_of(img: &CupImage) -> Option<String> {
    version_info(img)?.version_update_type.clone()
}

fn is_digest(img: &CupImage) -> bool {
    let result = match img.result.as_ref() {
        Some(r) => r,
        None => return false,
    };
    match result.info.as_ref() {
        Some(CupResultInfo::Digest) => has_update(img),
        _ => false,
    }
}

fn build_item_id(img: &CupImage, idx: usize) -> String {
    format!(
        "{}@{}",
        img.reference.as_deref().unwrap_or(&idx.to_string()),
        img.server.as_deref().unwrap_or("local")
    )
}

fn item_status(img: &CupImage) -> &'static str {
    if has_update(img) {
        "warn"
    } else if is_unknown(img) {
        "idle"
    } else {
        "up"
    }
}

/// Ordena itens como a UI do Cup: host local primeiro, depois cada agente por
/// nome; com atualização → desconhecidas → em dia; major antes de
/// minor/patch/digest; desempate por título.
fn sort_items(items: &mut [CupItem]) {
    let status_rank = |s: &str| match s {
        "warn" => 0,
        "idle" => 1,
        _ => 2,
    };
    items.sort_by(|a, b| {
        let server_cmp = a.server.cmp(&b.server);
        if server_cmp != std::cmp::Ordering::Equal {
            return server_cmp;
        }
        let rank_cmp = status_rank(&a.status).cmp(&status_rank(&b.status));
        if rank_cmp != std::cmp::Ordering::Equal {
            return rank_cmp;
        }
        let sev_a = match a.kind.as_deref() {
            Some("major") => 0,
            Some("minor") => 1,
            Some("patch") => 2,
            _ => 3,
        };
        let sev_b = match b.kind.as_deref() {
            Some("major") => 0,
            Some("minor") => 1,
            Some("patch") => 2,
            _ => 3,
        };
        let sev_cmp = sev_a.cmp(&sev_b);
        if sev_cmp != std::cmp::Ordering::Equal {
            return sev_cmp;
        }
        a.title.cmp(&b.title)
    });
}

pub async fn snapshot(config: CupConfig) -> Result<CupSnapshot, String> {
    let client = build_client(&config)?;

    let data = call_json::<CupData>(&client, &config, "/api/v3/json").await?;
    let images: Vec<CupImage> = data.images.unwrap_or_default();
    let metrics = data.metrics.unwrap_or_default();

    let monitored = metrics.monitored_images.unwrap_or(images.len() as u64);
    let updates = metrics
        .updates_available
        .or(metrics.update_available)
        .unwrap_or_else(|| images.iter().filter(|i| has_update(i)).count() as u64);
    let up_to_date = metrics.up_to_date.unwrap_or_else(|| {
        images
            .iter()
            .filter(|i| !has_update(i) && !is_unknown(i))
            .count() as u64
    });
    let unknown = metrics
        .unknown
        .unwrap_or_else(|| images.iter().filter(|i| is_unknown(i)).count() as u64);

    let major = metrics.major_updates.unwrap_or_else(|| {
        images
            .iter()
            .filter(|i| has_update(i) && kind_of(i).as_deref() == Some("major"))
            .count() as u64
    });
    let minor = metrics.minor_updates.unwrap_or_else(|| {
        images
            .iter()
            .filter(|i| has_update(i) && kind_of(i).as_deref() == Some("minor"))
            .count() as u64
    });
    let patch = metrics.patch_updates.unwrap_or_else(|| {
        images
            .iter()
            .filter(|i| has_update(i) && kind_of(i).as_deref() == Some("patch"))
            .count() as u64
    });
    let digest = metrics
        .other_updates
        .unwrap_or_else(|| images.iter().filter(|i| is_digest(i)).count() as u64);

    let mut items: Vec<CupItem> = images
        .iter()
        .enumerate()
        .map(|(idx, img)| {
            let version = version_info(img);
            let from = img
                .parts
                .as_ref()
                .and_then(|p| p.tag.clone())
                .or_else(|| version.and_then(|v| v.current_version.clone()));
            let to = version.and_then(|v| v.new_tag.clone().or(v.new_version.clone()));
            let kind = version
                .and_then(|v| v.version_update_type.clone())
                .filter(|k| matches!(k.as_str(), "major" | "minor" | "patch"));
            let error = if is_unknown(img) {
                img.result.as_ref().and_then(|r| r.error.clone())
            } else {
                None
            };

            CupItem {
                id: build_item_id(img, idx),
                title: img.reference.clone().unwrap_or_else(|| "?".into()),
                status: item_status(img).to_string(),
                server: img.server.clone().filter(|s| !s.is_empty()),
                not_in_use: img.in_use == Some(false),
                kind,
                from,
                to,
                is_digest_update: is_digest(img),
                error,
            }
        })
        .collect();
    sort_items(&mut items);

    Ok(CupSnapshot {
        health: "ok".into(),
        last_updated: data.last_updated,
        monitored,
        updates_available: updates,
        up_to_date,
        unknown,
        major_updates: major,
        minor_updates: minor,
        patch_updates: patch,
        digest_updates: digest,
        items,
    })
}

pub async fn refresh(config: CupConfig) -> Result<(), String> {
    let client = build_client(&config)?;
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}/api/v3/refresh");
    // A verificação consulta os registries e pode demorar.
    let request = client
        .post(&url)
        .header("Accept", "text/plain")
        .timeout(Duration::from_secs(120));

    let response = request.send().await.map_err(crate::errors::request_error)?;
    let response = response
        .error_for_status()
        .map_err(crate::errors::request_error)?;
    let _ = response.text().await;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockito::Server;
    use ts_rs::TS;

    #[test]
    fn export_typescript_bindings() {
        let config = ts_rs::Config::from_env();
        CupConfig::export(&config).expect("export CupConfig");
        CupSnapshot::export(&config).expect("export CupSnapshot");
        CupItem::export(&config).expect("export CupItem");
    }

    #[tokio::test]
    async fn snapshot_parses_cup_response() {
        let mut server = Server::new_async().await;

        let mock = server
            .mock("GET", "/api/v3/json")
            .with_status(200)
            .with_body(
                r#"{
                    "images": [
                        {
                            "reference": "nginx:latest",
                            "in_use": true,
                            "server": null,
                            "parts": { "registry": "docker.io", "repository": "library/nginx", "tag": "latest" },
                            "result": { "has_update": true, "info": { "type": "version", "current_version": "1.24", "new_tag": "1.25", "new_version": "1.25.1", "version_update_type": "minor" } }
                        },
                        {
                            "reference": "redis:alpine",
                            "in_use": false,
                            "server": "agent-1",
                            "parts": { "registry": "docker.io", "repository": "library/redis", "tag": "alpine" },
                            "result": { "has_update": false }
                        }
                    ],
                    "metrics": {
                        "monitored_images": 2,
                        "up_to_date": 1,
                        "updates_available": 1,
                        "unknown": 0,
                        "minor_updates": 1
                    },
                    "last_updated": "2024-01-15T10:00:00Z"
                }"#,
            )
            .create_async()
            .await;

        let config = CupConfig {
            base_url: server.url(),
            insecure: Some(false),
        };

        let result = snapshot(config).await.expect("snapshot failed");
        assert_eq!(result.health, "ok");
        assert_eq!(result.monitored, 2);
        assert_eq!(result.updates_available, 1);
        assert_eq!(result.up_to_date, 1);
        assert_eq!(result.unknown, 0);
        assert_eq!(result.minor_updates, 1);
        assert_eq!(result.last_updated.as_deref(), Some("2024-01-15T10:00:00Z"));
        assert_eq!(result.items.len(), 2);
        assert_eq!(result.items[0].id, "nginx:latest@local");
        assert_eq!(result.items[0].title, "nginx:latest");
        assert_eq!(result.items[0].status, "warn");
        assert_eq!(result.items[0].kind.as_deref(), Some("minor"));
        assert_eq!(result.items[0].from.as_deref(), Some("latest"));
        assert_eq!(result.items[0].to.as_deref(), Some("1.25"));
        assert!(!result.items[0].is_digest_update);
        assert_eq!(result.items[1].id, "redis:alpine@agent-1");
        assert_eq!(result.items[1].title, "redis:alpine");
        assert_eq!(result.items[1].status, "up");
        assert!(result.items[1].not_in_use);
        assert_eq!(result.items[1].server.as_deref(), Some("agent-1"));

        mock.assert_async().await;
    }

    #[tokio::test]
    async fn snapshot_falls_back_to_computed_totals() {
        let mut server = Server::new_async().await;

        let mock = server
            .mock("GET", "/api/v3/json")
            .with_status(200)
            .with_body(
                r#"{
                    "images": [
                        {
                            "reference": "a:1",
                            "result": { "has_update": true, "info": { "type": "digest", "remote_digest": "sha256:abc" } }
                        },
                        {
                            "reference": "b:2",
                            "result": { "error": "registry 401" }
                        },
                        {
                            "reference": "c:3",
                            "result": { "has_update": false }
                        }
                    ],
                    "last_updated": "2024-01-15T10:00:00Z"
                }"#,
            )
            .create_async()
            .await;

        let config = CupConfig {
            base_url: server.url(),
            insecure: Some(false),
        };

        let result = snapshot(config).await.expect("snapshot failed");
        // Sem "metrics": totais recalculados a partir de "images".
        assert_eq!(result.monitored, 3);
        assert_eq!(result.updates_available, 1);
        assert_eq!(result.up_to_date, 1);
        assert_eq!(result.unknown, 1);
        assert_eq!(result.digest_updates, 1);

        // Digest primeiro (major/minor/patch inexistente), depois o erro, depois o em dia.
        assert_eq!(result.items[0].id, "a:1@local");
        assert!(result.items[0].is_digest_update);
        assert_eq!(result.items[0].status, "warn");
        assert_eq!(result.items[1].id, "b:2@local");
        assert_eq!(result.items[1].status, "idle");
        assert_eq!(result.items[1].error.as_deref(), Some("registry 401"));
        assert_eq!(result.items[2].id, "c:3@local");
        assert_eq!(result.items[2].status, "up");

        mock.assert_async().await;
    }

    #[tokio::test]
    async fn refresh_sends_post() {
        let mut server = Server::new_async().await;

        let mock = server
            .mock("POST", "/api/v3/refresh")
            .with_status(200)
            .with_body("OK")
            .create_async()
            .await;

        let config = CupConfig {
            base_url: server.url(),
            insecure: Some(false),
        };

        refresh(config).await.expect("refresh failed");
        mock.assert_async().await;
    }
}

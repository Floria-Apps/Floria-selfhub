use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WudConfig {
    pub base_url: String,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WudSnapshot {
    pub health: String,
    pub stats: Vec<WudStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<WudItem>,
    pub actions: Vec<WudAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WudStat {
    pub label: String,
    pub value: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tone: Option<String>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WudItem {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trailing: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WudAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WudImageTag {
    value: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WudImage {
    name: Option<String>,
    tag: Option<WudImageTag>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WudKind {
    kind: Option<String>,
    local_value: Option<String>,
    remote_value: Option<String>,
    semver_diff: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WudResult {
    tag: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WudContainer {
    id: Option<serde_json::Value>,
    display_name: Option<String>,
    name: Option<String>,
    update_available: Option<bool>,
    update_kind: Option<WudKind>,
    image: Option<WudImage>,
    result: Option<WudResult>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum WudContainersResponse {
    List(Vec<WudContainer>),
    Obj {
        data: Option<Vec<WudContainer>>,
        items: Option<Vec<WudContainer>>,
        containers: Option<Vec<WudContainer>>,
    },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WudApp {
    version: Option<String>,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &WudConfig) -> Result<Client, String> {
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
        .timeout(Duration::from_secs(30))
        .danger_accept_invalid_certs(config.insecure.unwrap_or(false))
        .build()
        .map_err(|_| "@err.connect".to_string())?;
    if let Ok(mut guard) = client_cache().lock() {
        guard.insert(key, client.clone());
    }
    Ok(client)
}

fn base_url(config: &WudConfig) -> String {
    config.base_url.trim_end_matches('/').to_string()
}

fn auth_header(config: &WudConfig) -> Option<String> {
    if let (Some(u), Some(p)) = (&config.username, &config.password) {
        if !u.is_empty() {
            // Basic auth
            use base64::Engine;
            let encoded = base64::engine::general_purpose::STANDARD.encode(format!("{}:{}", u, p));
            return Some(format!("Basic {}", encoded));
        }
    }
    None
}

pub async fn snapshot(config: WudConfig) -> Result<WudSnapshot, String> {
    let client = build_client(&config)?;
    let base = base_url(&config);

    let mut headers = reqwest::header::HeaderMap::new();
    headers.insert("Accept", "application/json".parse().expect("valid header"));
    if let Some(auth) = auth_header(&config) {
        headers.insert("Authorization", auth.parse().expect("valid header"));
    }

    // App version
    let app_url = format!("{}/api/app", base);
    let version = match client.get(&app_url).headers(headers.clone()).send().await {
        Ok(resp) if resp.status().is_success() => {
            let app: WudApp = resp.json().await.unwrap_or(WudApp { version: None });
            app.version.unwrap_or_else(|| "-".into())
        }
        Ok(resp) if resp.status().as_u16() == 404 => "-".to_string(),
        _ => "-".to_string(),
    };

    // Containers
    let containers_url = format!("{}/api/containers", base);
    let resp = client
        .get(&containers_url)
        .headers(headers.clone())
        .send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    let raw: WudContainersResponse = resp.json().await.map_err(|_| "@err.status".to_string())?;

    let list: Vec<WudContainer> = match raw {
        WudContainersResponse::List(l) => l,
        WudContainersResponse::Obj {
            data,
            items,
            containers,
        } => data.or(items).or(containers).unwrap_or_default(),
    };

    let mut items: Vec<WudItem> = list
        .iter()
        .enumerate()
        .map(|(idx, ct)| {
            let update = ct.update_available.unwrap_or(false);
            let kind = ct.update_kind.as_ref();
            let tag = ct
                .image
                .as_ref()
                .and_then(|i| i.tag.as_ref())
                .and_then(|t| t.value.clone());
            let image_name = ct.image.as_ref().and_then(|i| i.name.clone()).map(|name| {
                if let Some(t) = &tag {
                    format!("{}:{}", name, t)
                } else {
                    name
                }
            });

            let (detail, trailing) = if update {
                if kind.map(|k| k.kind.as_deref()) == Some(Some("digest")) {
                    (
                        Some("upd.digest".to_string()),
                        Some("upd.digestShort".to_string()),
                    )
                } else {
                    let from = kind.and_then(|k| k.local_value.clone());
                    let to = kind
                        .and_then(|k| k.remote_value.clone())
                        .or_else(|| ct.result.as_ref().and_then(|r| r.tag.clone()));
                    let detail = if let (Some(f), Some(t)) = (&from, &to) {
                        format!("upd.fromTo|{}|{}", f, t)
                    } else if let Some(t) = &to {
                        format!("upd.newVersion|{}", t)
                    } else {
                        "upd.availableOne".to_string()
                    };
                    let trailing = kind
                        .and_then(|k| k.semver_diff.clone())
                        .filter(|d| d == "major" || d == "minor" || d == "patch")
                        .map(|d| format!("upd.{}", d));
                    (Some(detail), trailing)
                }
            } else {
                (image_name, None)
            };

            // Translate detail if it's an i18n key (no pipe) or format with pipe
            let subtitle = detail.map(|d| {
                if d.contains('|') {
                    let _ = d.split('|').count();
                    // Pass params via a simple marker; frontend will handle via t with params
                    // We store as "key|param1|param2" and frontend parses
                    d
                } else {
                    d
                }
            });

            WudItem {
                id: ct
                    .id
                    .clone()
                    .map(|v| v.to_string())
                    .unwrap_or_else(|| idx.to_string()),
                title: ct
                    .display_name
                    .clone()
                    .or(ct.name.clone())
                    .unwrap_or_else(|| "?".to_string()),
                subtitle,
                trailing,
                status: Some(if update { "warn" } else { "up" }.to_string()),
                icon: None,
            }
        })
        .collect();

    items.sort_by(|a, b| {
        let a_warn = a.status.as_deref() == Some("warn");
        let b_warn = b.status.as_deref() == Some("warn");
        b_warn.cmp(&a_warn)
    });

    let updates = items
        .iter()
        .filter(|i| i.status.as_deref() == Some("warn"))
        .count();

    Ok(WudSnapshot {
        health: "ok".to_string(),
        stats: vec![
            WudStat {
                label: "wud.containers".into(),
                value: items.len().to_string(),
                hint: None,
                icon: Some("material-symbols:inventory-2-rounded".into()),
                tone: Some("primary".into()),
            },
            WudStat {
                label: "upd.available".into(),
                value: updates.to_string(),
                hint: None,
                icon: Some("material-symbols:system-update-alt-rounded".into()),
                tone: if updates > 0 {
                    Some("tertiary".into())
                } else {
                    Some("neutral".into())
                },
            },
            WudStat {
                label: "upd.upToDate".into(),
                value: (items.len() - updates).to_string(),
                hint: None,
                icon: Some("material-symbols:check-circle-rounded".into()),
                tone: Some("secondary".into()),
            },
            WudStat {
                label: "common.version".into(),
                value: version,
                hint: None,
                icon: Some("material-symbols:info-rounded".into()),
                tone: Some("neutral".into()),
            },
        ],
        items_title: "wud.containers".into(),
        empty_text: "wud.empty".into(),
        items,
        actions: vec![WudAction {
            id: "watch".into(),
            label: "upd.checkNow".into(),
            icon: Some("material-symbols:refresh-rounded".into()),
        }],
    })
}

pub async fn watch(config: WudConfig) -> Result<(), String> {
    let client = build_client(&config)?;
    let base = base_url(&config);
    let url = format!("{}/api/containers/watch", base);
    let mut req = client.post(&url).timeout(Duration::from_secs(120));
    if let Some(auth) = auth_header(&config) {
        req = req.header("Authorization", auth);
    }
    req.send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use ts_rs::TS;

    #[test]
    fn export_typescript_bindings() {
        let config = ts_rs::Config::from_env();
        WudConfig::export(&config).expect("export WudConfig");
        WudSnapshot::export(&config).expect("export WudSnapshot");
        WudStat::export(&config).expect("export WudStat");
        WudItem::export(&config).expect("export WudItem");
        WudAction::export(&config).expect("export WudAction");
    }
}

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JellyseerrConfig {
    pub base_url: String,
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JellyseerrSnapshot {
    pub health: String,
    pub stats: Vec<JellyseerrStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<JellyseerrItem>,
    pub actions: Vec<JellyseerrAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JellyseerrStat {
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
pub struct JellyseerrItem {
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
pub struct JellyseerrAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct JellyseerrStatus {
    version: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct JellyseerrMedia {
    #[serde(rename = "mediaType")]
    media_type: Option<String>,
    title: Option<String>,
    name: Option<String>,
    #[serde(rename = "originalTitle")]
    original_title: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct JellyseerrUser {
    #[serde(rename = "displayName")]
    display_name: Option<String>,
    username: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct JellyseerrRequest {
    id: Option<i64>,
    status: Option<i64>,
    #[serde(rename = "createdAt")]
    created_at: Option<String>,
    media: Option<JellyseerrMedia>,
    #[serde(rename = "requestedBy")]
    requested_by: Option<JellyseerrUser>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum JellyseerrRequestsResponse {
    Wrapped {
        results: Option<Vec<JellyseerrRequest>>,
    },
    List(Vec<JellyseerrRequest>),
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &JellyseerrConfig) -> Result<Client, String> {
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

fn base_url(config: &JellyseerrConfig) -> String {
    config.base_url.trim_end_matches('/').to_string()
}

fn request_status_label(status: i64) -> &'static str {
    match status {
        1 => "jellyseerr.status.pending",
        2 => "jellyseerr.status.approved",
        3 => "jellyseerr.status.declined",
        4 => "jellyseerr.status.available",
        5 => "jellyseerr.status.partiallyAvailable",
        _ => "jellyseerr.status.unknown",
    }
}

fn item_status(status: i64) -> &'static str {
    match status {
        1 => "warn",
        2 | 4 | 5 => "up",
        3 => "down",
        _ => "idle",
    }
}

fn fmt_number(v: usize) -> String {
    v.to_string()
}

pub async fn snapshot(config: JellyseerrConfig) -> Result<JellyseerrSnapshot, String> {
    let token = config
        .token
        .clone()
        .filter(|t| !t.is_empty())
        .ok_or_else(|| "jellyseerr.apiKeyRequired".to_string())?;

    let client = build_client(&config)?;
    let base = base_url(&config);

    let status_url = format!("{}/api/v1/status", base);
    let requests_url = format!(
        "{}/api/v1/request?take=50&skip=0&filter=all&sort=added",
        base
    );

    let status_fut = client
        .get(&status_url)
        .header("X-Api-Key", token.as_str())
        .header("Accept", "application/json");
    let requests_fut = client
        .get(&requests_url)
        .header("X-Api-Key", token.as_str())
        .header("Accept", "application/json");

    let (status_res, requests_res) = tokio::join!(status_fut.send(), requests_fut.send());

    let status: JellyseerrStatus = status_res
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?
        .json()
        .await
        .map_err(|_| "@err.status".to_string())?;

    let requests_raw: JellyseerrRequestsResponse = requests_res
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?
        .json()
        .await
        .map_err(|_| "@err.status".to_string())?;

    let requests = match requests_raw {
        JellyseerrRequestsResponse::Wrapped { results } => results.unwrap_or_default(),
        JellyseerrRequestsResponse::List(list) => list,
    };

    let pending = requests.iter().filter(|r| r.status == Some(1)).count();

    let items: Vec<JellyseerrItem> = requests
        .iter()
        .take(10)
        .map(|r| {
            let media = r.media.as_ref();
            let title = media
                .and_then(|m| {
                    m.title
                        .clone()
                        .or(m.name.clone())
                        .or(m.original_title.clone())
                })
                .unwrap_or_else(|| "jellyseerr.unknownMedia".to_string());
            let user = r
                .requested_by
                .as_ref()
                .and_then(|u| u.display_name.clone().or(u.username.clone()));
            let media_type = media.and_then(|m| m.media_type.clone());
            let status_label = r
                .status
                .map(request_status_label)
                .unwrap_or("jellyseerr.status.unknown");
            let mut parts: Vec<String> = Vec::new();
            if let Some(mt) = media_type {
                parts.push(format!("jellyseerr.type.{}", mt));
            }
            parts.push(status_label.to_string());
            if let Some(u) = user {
                parts.push(u);
            }
            let subtitle = parts.join(" · ");
            JellyseerrItem {
                id: r.id.map(|i| i.to_string()).unwrap_or_default(),
                title,
                subtitle: Some(subtitle),
                trailing: r.created_at.clone(),
                status: Some(item_status(r.status.unwrap_or(0)).to_string()),
                icon: None,
            }
        })
        .collect();

    Ok(JellyseerrSnapshot {
        health: "ok".to_string(),
        stats: vec![
            JellyseerrStat {
                label: "jellyseerr.requests".into(),
                value: fmt_number(requests.len()),
                hint: None,
                icon: Some("material-symbols:filter-alt-rounded".into()),
                tone: Some("primary".into()),
            },
            JellyseerrStat {
                label: "jellyseerr.pending".into(),
                value: fmt_number(pending),
                hint: None,
                icon: Some("material-symbols:hourglass-top-rounded".into()),
                tone: if pending > 0 {
                    Some("tertiary".into())
                } else {
                    Some("neutral".into())
                },
            },
            JellyseerrStat {
                label: "common.version".into(),
                value: status.version.unwrap_or_else(|| "-".into()),
                hint: None,
                icon: Some("material-symbols:info-rounded".into()),
                tone: Some("neutral".into()),
            },
        ],
        items_title: "jellyseerr.recent".into(),
        empty_text: "jellyseerr.empty".into(),
        items,
        actions: vec![],
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use ts_rs::TS;

    #[test]
    fn export_typescript_bindings() {
        let config = ts_rs::Config::from_env();
        JellyseerrConfig::export(&config).expect("export JellyseerrConfig");
        JellyseerrSnapshot::export(&config).expect("export JellyseerrSnapshot");
        JellyseerrStat::export(&config).expect("export JellyseerrStat");
        JellyseerrItem::export(&config).expect("export JellyseerrItem");
        JellyseerrAction::export(&config).expect("export JellyseerrAction");
    }
}

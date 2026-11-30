use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct QbittorrentConfig {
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
pub struct QbittorrentSnapshot {
    pub health: String,
    pub stats: Vec<QbittorrentStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<QbittorrentItem>,
    pub actions: Vec<QbittorrentAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct QbittorrentStat {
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
pub struct QbittorrentItem {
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progress: Option<f64>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct QbittorrentAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct QBitTransferInfo {
    connection_status: Option<String>,
    dl_info_speed: Option<f64>,
    up_info_speed: Option<f64>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct QBitTorrent {
    hash: String,
    name: String,
    state: String,
    progress: f64,
    dlspeed: f64,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &QbittorrentConfig) -> Result<Client, String> {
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
        .cookie_store(true)
        .build()
        .map_err(|_| "@err.connect".to_string())?;
    if let Ok(mut guard) = client_cache().lock() {
        guard.insert(key, client.clone());
    }
    Ok(client)
}

fn base_url(config: &QbittorrentConfig) -> String {
    config.base_url.trim_end_matches('/').to_string()
}

fn state_status(state: &str) -> &'static str {
    if state == "error" || state == "missingFiles" {
        "down"
    } else if state.starts_with("paused") {
        "idle"
    } else if state.starts_with("stalled") {
        "warn"
    } else {
        "up"
    }
}

fn is_active(state: &str) -> bool {
    matches!(
        state,
        "downloading"
            | "uploading"
            | "forcedDL"
            | "forcedUP"
            | "metaDL"
            | "checkingDL"
            | "checkingUP"
            | "moving"
    )
}

pub async fn snapshot(config: QbittorrentConfig) -> Result<QbittorrentSnapshot, String> {
    let username = config
        .username
        .clone()
        .filter(|u| !u.is_empty())
        .ok_or_else(|| "qbit.credentialsRequired".to_string())?;
    let password = config
        .password
        .clone()
        .filter(|p| !p.is_empty())
        .ok_or_else(|| "qbit.credentialsRequired".to_string())?;

    let client = build_client(&config)?;
    let base = base_url(&config);

    // Login
    let login_url = format!("{}/api/v2/auth/login", base);
    let login_body = {
        let mut body = url::form_urlencoded::Serializer::new(String::new());
        body.append_pair("username", &username);
        body.append_pair("password", &password);
        body.finish()
    };

    let login_res = client
        .post(&login_url)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(login_body)
        .send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    let login_text = login_res
        .text()
        .await
        .map_err(|_| "@err.connect".to_string())?;
    if login_text.trim() != "Ok." {
        return Err("qbit.loginFailed".to_string());
    }

    // Fetch transfer info and torrents
    let transfer_url = format!("{}/api/v2/transfer/info", base);
    let torrents_url = format!("{}/api/v2/torrents/info?sort=added_on&reverse=true", base);

    let transfer_res = client
        .get(&transfer_url)
        .send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    let transfer: QBitTransferInfo = transfer_res
        .json()
        .await
        .map_err(|_| "@err.status".to_string())?;

    let torrents_res = client
        .get(&torrents_url)
        .send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    let torrents: Vec<QBitTorrent> = torrents_res
        .json()
        .await
        .map_err(|_| "@err.status".to_string())?;

    let connection = transfer
        .connection_status
        .clone()
        .unwrap_or_else(|| "unknown".into());
    let health = if connection == "connected" {
        "ok"
    } else {
        "warn"
    };

    let active_count = torrents.iter().filter(|t| is_active(&t.state)).count();

    // Sort by dlspeed desc, take 10
    let mut sorted: Vec<&QBitTorrent> = torrents.iter().collect();
    sorted.sort_by(|a, b| {
        b.dlspeed
            .partial_cmp(&a.dlspeed)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    sorted.truncate(10);

    let items: Vec<QbittorrentItem> = sorted
        .iter()
        .map(|t| QbittorrentItem {
            id: t.hash.clone(),
            title: t.name.clone(),
            subtitle: Some(t.state.clone()),
            trailing: Some(format!("{:.1}%", t.progress * 100.0)),
            status: Some(state_status(&t.state).to_string()),
            icon: None,
            progress: Some(t.progress.clamp(0.0, 1.0)),
        })
        .collect();

    let dl_speed_mbps = (transfer.dl_info_speed.unwrap_or(0.0)) / 1_000_000.0;
    let up_speed_mbps = (transfer.up_info_speed.unwrap_or(0.0)) / 1_000_000.0;

    Ok(QbittorrentSnapshot {
        health: health.to_string(),
        stats: vec![
            QbittorrentStat {
                label: "qbit.torrents".into(),
                value: torrents.len().to_string(),
                hint: None,
                icon: Some("material-symbols:download-rounded".into()),
                tone: Some("primary".into()),
            },
            QbittorrentStat {
                label: "qbit.active".into(),
                value: active_count.to_string(),
                hint: None,
                icon: Some("material-symbols:sync-rounded".into()),
                tone: Some("secondary".into()),
            },
            QbittorrentStat {
                label: "qbit.downloadSpeed".into(),
                value: format!("{:.2} MB/s", dl_speed_mbps),
                hint: None,
                icon: Some("material-symbols:south-rounded".into()),
                tone: Some("tertiary".into()),
            },
            QbittorrentStat {
                label: "qbit.uploadSpeed".into(),
                value: format!("{:.2} MB/s", up_speed_mbps),
                hint: None,
                icon: Some("material-symbols:north-rounded".into()),
                tone: Some("neutral".into()),
            },
        ],
        items_title: "qbit.torrents".into(),
        empty_text: "qbit.empty".into(),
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
        QbittorrentConfig::export(&config).expect("export QbittorrentConfig");
        QbittorrentSnapshot::export(&config).expect("export QbittorrentSnapshot");
        QbittorrentStat::export(&config).expect("export QbittorrentStat");
        QbittorrentItem::export(&config).expect("export QbittorrentItem");
        QbittorrentAction::export(&config).expect("export QbittorrentAction");
    }
}

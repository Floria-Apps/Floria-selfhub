use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MySpeedConfig {
    pub base_url: String,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MySpeedSnapshot {
    pub health: String,
    pub stats: Vec<MySpeedStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<MySpeedItem>,
    pub actions: Vec<MySpeedAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MySpeedStat {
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
pub struct MySpeedItem {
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
pub struct MySpeedAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct MySpeedTest {
    id: Option<serde_json::Value>,
    ping: Option<i64>,
    jitter: Option<f64>,
    download: Option<f64>,
    upload: Option<f64>,
    time: Option<i64>,
    error: Option<String>,
    created: Option<String>,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &MySpeedConfig) -> Result<Client, String> {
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

fn base_url(config: &MySpeedConfig) -> String {
    config.base_url.trim_end_matches('/').to_string()
}

fn password_header(config: &MySpeedConfig) -> Option<String> {
    config
        .password
        .clone()
        .filter(|p| !p.is_empty() && p != "none")
}

async fn fetch_tests(config: &MySpeedConfig) -> Result<Vec<MySpeedTest>, String> {
    let client = build_client(config)?;
    let url = format!("{}/api/speedtests?limit=10", base_url(config));
    let mut req = client.get(&url);
    if let Some(pw) = password_header(config) {
        req = req.header("password", pw);
    }
    let resp = req
        .send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    resp.json::<Vec<MySpeedTest>>()
        .await
        .map_err(|_| "@myspeed.invalid".to_string())
}

fn format_value(v: f64) -> String {
    format!("{:.2}", v)
}

pub async fn snapshot(config: MySpeedConfig) -> Result<MySpeedSnapshot, String> {
    let tests = fetch_tests(&config).await?;
    let latest = tests.first().cloned();

    let health = match &latest {
        Some(t) if t.error.is_none() => "ok".to_string(),
        Some(_) => "warn".to_string(),
        None => "bad".to_string(),
    };

    let mut stats = Vec::new();
    if let Some(t) = &latest {
        if t.error.is_none() {
            if let Some(v) = t.download {
                stats.push(MySpeedStat {
                    label: "ms.download".into(),
                    value: format_value(v),
                    hint: Some("Mbps".into()),
                    icon: Some("material-symbols:download-rounded".into()),
                    tone: Some("primary".into()),
                });
            }
            if let Some(v) = t.upload {
                stats.push(MySpeedStat {
                    label: "ms.upload".into(),
                    value: format_value(v),
                    hint: Some("Mbps".into()),
                    icon: Some("material-symbols:upload-rounded".into()),
                    tone: Some("secondary".into()),
                });
            }
            if let Some(v) = t.ping {
                stats.push(MySpeedStat {
                    label: "ms.ping".into(),
                    value: v.to_string(),
                    hint: Some("ms".into()),
                    icon: Some("material-symbols:speed-rounded".into()),
                    tone: None,
                });
            }
            if let Some(v) = t.jitter {
                stats.push(MySpeedStat {
                    label: "ms.jitter".into(),
                    value: format!("{:.2}", v),
                    hint: Some("ms".into()),
                    icon: None,
                    tone: None,
                });
            }
            if let Some(v) = t.time {
                stats.push(MySpeedStat {
                    label: "ms.duration".into(),
                    value: v.to_string(),
                    hint: Some("s".into()),
                    icon: None,
                    tone: None,
                });
            }
        }
    }

    let items: Vec<MySpeedItem> = tests
        .iter()
        .map(|t| {
            let status = if t.error.is_some() { "bad" } else { "up" };
            let title = t.created.clone().unwrap_or_else(|| {
                format!(
                    "Test #{}",
                    t.id.clone().map(|v| v.to_string()).unwrap_or_default()
                )
            });
            let subtitle = match (t.download, t.upload) {
                (Some(d), Some(u)) => Some(format!("↓ {:.2} Mbps · ↑ {:.2} Mbps", d, u)),
                _ => t.error.clone(),
            };
            let trailing = t.ping.map(|p| format!("{} ms", p));
            MySpeedItem {
                id: t.id.clone().map(|v| v.to_string()).unwrap_or_default(),
                title,
                subtitle,
                trailing,
                status: Some(status.into()),
                icon: None,
            }
        })
        .collect();

    Ok(MySpeedSnapshot {
        health,
        stats,
        items_title: "ms.recent".into(),
        empty_text: "ms.empty".into(),
        items,
        actions: vec![MySpeedAction {
            id: "run".into(),
            label: "ms.run".into(),
            icon: Some("material-symbols:play-arrow-rounded".into()),
        }],
    })
}

pub async fn run_test(config: MySpeedConfig) -> Result<(), String> {
    let client = build_client(&config)?;
    let url = format!("{}/api/speedtests/run", base_url(&config));
    let mut req = client.post(&url);
    if let Some(pw) = password_header(&config) {
        req = req.header("password", pw);
    }
    req.send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    Ok(())
}

pub async fn pause(config: MySpeedConfig) -> Result<(), String> {
    let client = build_client(&config)?;
    let url = format!("{}/api/speedtests/pause", base_url(&config));
    let mut req = client.post(&url).json(&serde_json::json!({"resumeIn": -1}));
    if let Some(pw) = password_header(&config) {
        req = req.header("password", pw);
    }
    req.send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    Ok(())
}

pub async fn resume(config: MySpeedConfig) -> Result<(), String> {
    let client = build_client(&config)?;
    let url = format!("{}/api/speedtests/continue", base_url(&config));
    let mut req = client.post(&url);
    if let Some(pw) = password_header(&config) {
        req = req.header("password", pw);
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
        MySpeedConfig::export(&config).expect("export MySpeedConfig");
        MySpeedSnapshot::export(&config).expect("export MySpeedSnapshot");
        MySpeedStat::export(&config).expect("export MySpeedStat");
        MySpeedItem::export(&config).expect("export MySpeedItem");
        MySpeedAction::export(&config).expect("export MySpeedAction");
    }
}

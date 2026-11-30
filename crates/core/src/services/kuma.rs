//! Adaptador Uptime Kuma.
//!
//! O Uptime Kuma não tem API REST oficial de snapshot; usamos a página de
//! status pública, que expõe JSON sem autenticação (mesmo caminho do
//! frontend em `src/services/kuma.ts`).

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct KumaConfig {
    pub base_url: String,
    /// Identificador (slug) da página de status pública.
    pub slug: String,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct KumaSnapshot {
    pub health: String,
    pub stats: Vec<KumaStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<KumaItem>,
    pub actions: Vec<KumaAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct KumaStat {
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
pub struct KumaItem {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trailing: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
}

#[derive(Serialize, TS, Clone)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct KumaAction {
    pub id: String,
    pub label: String,
    pub icon: String,
}

// --- Respostas da API (não exportadas) ---

#[derive(Deserialize)]
struct KumaPage {
    #[serde(rename = "publicGroupList")]
    public_group_list: Option<Vec<KumaGroup>>,
}

#[derive(Deserialize)]
struct KumaGroup {
    #[serde(default)]
    name: Option<String>,
    #[serde(rename = "monitorList")]
    monitor_list: Option<Vec<KumaMonitor>>,
}

#[derive(Deserialize)]
struct KumaMonitor {
    #[serde(default)]
    id: serde_json::Value,
    #[serde(default)]
    name: Option<String>,
}

#[derive(Deserialize)]
struct KumaBeats {
    #[serde(rename = "heartbeatList")]
    heartbeat_list: Option<HashMap<String, Vec<KumaBeat>>>,
    #[serde(rename = "uptimeList")]
    uptime_list: Option<HashMap<String, serde_json::Value>>,
}

#[derive(Deserialize)]
struct KumaBeat {
    #[serde(default)]
    status: Option<i32>,
    #[serde(default)]
    ping: Option<f64>,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &KumaConfig) -> Result<Client, String> {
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

fn monitor_id_str(v: &serde_json::Value) -> String {
    match v {
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Number(n) => n.to_string(),
        _ => String::new(),
    }
}

fn uptime_value(v: &serde_json::Value) -> Option<f64> {
    v.as_f64().filter(|f| f.is_finite())
}

fn kuma_status(status: Option<i32>) -> &'static str {
    match status {
        Some(0) => "down",
        Some(1) => "up",
        Some(2) => "warn",
        _ => "idle",
    }
}

fn status_rank(s: &str) -> u8 {
    match s {
        "down" => 0,
        "warn" => 1,
        "idle" => 2,
        _ => 3,
    }
}

/// Obtém o snapshot completo.
pub async fn snapshot(config: KumaConfig) -> Result<KumaSnapshot, String> {
    let client = build_client(&config)?;
    let base = config.base_url.trim_end_matches('/');
    let slug = urlencoding_slug(&config.slug);

    let page_url = format!("{base}/api/status-page/{slug}");
    let beats_url = format!("{base}/api/status-page/heartbeat/{slug}");

    let page_req = client
        .get(&page_url)
        .header("Accept", "application/json")
        .send();
    let beats_req = client
        .get(&beats_url)
        .header("Accept", "application/json")
        .send();

    let (page_resp, beats_resp) = tokio::join!(page_req, beats_req);

    let page = page_resp
        .map_err(crate::errors::request_error)?
        .error_for_status()
        .map_err(crate::errors::request_error)?
        .json::<KumaPage>()
        .await
        .map_err(|_| "@kuma.invalid".to_string())?;

    let beats = beats_resp
        .map_err(crate::errors::request_error)?
        .error_for_status()
        .map_err(crate::errors::request_error)?
        .json::<KumaBeats>()
        .await
        .map_err(|_| "@kuma.invalid".to_string())?;

    let mut items: Vec<KumaItem> = Vec::new();
    let mut uptimes: Vec<f64> = Vec::new();

    for group in page.public_group_list.unwrap_or_default() {
        let group_name = group.name.clone();
        for m in group.monitor_list.unwrap_or_default() {
            let id = monitor_id_str(&m.id);
            let beat = beats
                .heartbeat_list
                .as_ref()
                .and_then(|h| h.get(&id))
                .and_then(|list| list.last());
            let uptime = beats
                .uptime_list
                .as_ref()
                .and_then(|u| u.get(&format!("{id}_24")))
                .and_then(uptime_value);

            if let Some(u) = uptime {
                uptimes.push(u);
            }

            let trailing = if let Some(u) = uptime {
                Some(format!("{:.1}%", u * 100.0))
            } else {
                beat.and_then(|b| b.ping).map(|p| format!("{p} ms"))
            };

            items.push(KumaItem {
                id,
                title: m.name.unwrap_or_else(|| "-".to_string()),
                subtitle: group_name.clone(),
                trailing,
                status: Some(kuma_status(beat.and_then(|b| b.status)).to_string()),
            });
        }
    }

    items.sort_by(|a, b| {
        status_rank(&a.status.clone().unwrap_or_default())
            .cmp(&status_rank(&b.status.clone().unwrap_or_default()))
    });

    let up = items
        .iter()
        .filter(|i| i.status.as_deref() == Some("up"))
        .count();
    let down = items
        .iter()
        .filter(|i| i.status.as_deref() == Some("down"))
        .count();
    let avg = uptimes
        .iter()
        .map(|u| u * 100.0)
        .reduce(|acc, v| acc + v)
        .map(|sum| sum / uptimes.len() as f64);

    let health = if down > 0 { "warn" } else { "ok" };

    let stats = vec![
        KumaStat {
            label: "kuma.monitors".into(),
            value: items.len().to_string(),
            hint: None,
            icon: Some("material-symbols:monitor-heart-rounded".into()),
            tone: Some("primary".into()),
        },
        KumaStat {
            label: "kuma.up".into(),
            value: up.to_string(),
            hint: None,
            icon: Some("material-symbols:check-circle-rounded".into()),
            tone: Some("secondary".into()),
        },
        KumaStat {
            label: "kuma.down".into(),
            value: down.to_string(),
            hint: None,
            icon: Some("material-symbols:error-rounded".into()),
            tone: Some(if down > 0 { "tertiary" } else { "neutral" }.into()),
        },
        KumaStat {
            label: "kuma.uptime".into(),
            value: avg
                .map(|a| format!("{a:.1}%"))
                .unwrap_or_else(|| "-".into()),
            hint: None,
            icon: Some("material-symbols:schedule-rounded".into()),
            tone: Some("neutral".into()),
        },
    ];

    Ok(KumaSnapshot {
        health: health.into(),
        stats,
        items_title: "kuma.monitors".into(),
        empty_text: "kuma.empty".into(),
        items,
        actions: vec![],
    })
}

fn urlencoding_slug(slug: &str) -> String {
    let mut out = String::with_capacity(slug.len());
    for b in slug.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => {
                out.push('%');
                out.push_str(&format!("{b:02X}"));
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockito::Server;
    use ts_rs::TS;

    #[test]
    fn status_rank_orders_down_first() {
        assert!(status_rank("down") < status_rank("warn"));
        assert!(status_rank("warn") < status_rank("idle"));
        assert!(status_rank("idle") < status_rank("up"));
    }

    #[test]
    fn slug_encoding_keeps_safe_chars_and_escapes_rest() {
        assert_eq!(urlencoding_slug("abc-123_~.x"), "abc-123_~.x");
        assert_eq!(urlencoding_slug("a b"), "a%20b");
        assert_eq!(urlencoding_slug("/slash"), "%2Fslash");
    }

    #[test]
    fn export_typescript_bindings() {
        let c = ts_rs::Config::from_env();
        KumaConfig::export(&c).expect("export KumaConfig");
        KumaSnapshot::export(&c).expect("export KumaSnapshot");
        KumaStat::export(&c).expect("export KumaStat");
        KumaItem::export(&c).expect("export KumaItem");
        KumaAction::export(&c).expect("export KumaAction");
    }

    #[tokio::test]
    async fn snapshot_parses_kuma_responses() {
        let mut server = Server::new_async().await;
        server
            .mock("GET", "/api/status-page/home")
            .with_status(200)
            .with_body(
                r#"{"publicGroupList":[{"name":"Infra","monitorList":[{"id":1,"name":"nginx"},{"id":2,"name":"db"}]}]}"#,
            )
            .create_async()
            .await;
        server
            .mock("GET", "/api/status-page/heartbeat/home")
            .with_status(200)
            .with_body(
                r#"{"heartbeatList":{"1":[{"status":1,"ping":12}],"2":[{"status":0}]},"uptimeList":{"1_24":0.998,"2_24":0.95}}"#,
            )
            .create_async()
            .await;

        let cfg = KumaConfig {
            base_url: server.url(),
            slug: "home".into(),
            insecure: Some(false),
        };

        let result = snapshot(cfg).await.expect("snapshot failed");
        assert_eq!(result.health, "warn");
        assert_eq!(result.items.len(), 2);
        assert_eq!(result.items[0].status.as_deref(), Some("down"));
        assert_eq!(result.items[1].status.as_deref(), Some("up"));
        assert_eq!(result.items[1].trailing.as_deref(), Some("99.8%"));
        assert_eq!(result.stats.len(), 4);
        assert_eq!(result.stats[1].value, "1");
        assert_eq!(result.stats[2].value, "1");
        assert_eq!(result.stats[3].value, "97.4%");
    }
}

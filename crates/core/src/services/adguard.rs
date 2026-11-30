use base64::Engine;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct AdGuardConfig {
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
pub struct AdGuardSnapshot {
    pub health: String,
    pub stats: Vec<AdGuardStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<AdGuardItem>,
    pub actions: Vec<AdGuardAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct AdGuardStat {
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
pub struct AdGuardItem {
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
pub struct AdGuardAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Deserialize)]
struct AdGuardStatus {
    protection_enabled: Option<bool>,
    version: Option<String>,
}

#[derive(Deserialize)]
struct AdGuardStats {
    num_dns_queries: Option<u64>,
    num_blocked_filtering: Option<u64>,
    avg_processing_time: Option<f64>,
    top_blocked_domains: Option<Vec<HashMap<String, u64>>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ProtectionPayload {
    enabled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    duration: Option<u64>,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &AdGuardConfig) -> Result<Client, String> {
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

fn build_request(
    client: &Client,
    config: &AdGuardConfig,
    method: reqwest::Method,
    path: &str,
) -> reqwest::RequestBuilder {
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}{path}");
    let mut request = client
        .request(method, &url)
        .header("Accept", "application/json");

    if let (Some(username), Some(password)) = (&config.username, &config.password) {
        let auth =
            base64::engine::general_purpose::STANDARD.encode(format!("{username}:{password}"));
        request = request.header("Authorization", format!("Basic {auth}"));
    }

    request
}

async fn call_json<T: for<'de> Deserialize<'de>>(
    client: &Client,
    config: &AdGuardConfig,
    path: &str,
) -> Result<T, String> {
    let request = build_request(client, config, reqwest::Method::GET, path);
    let response = request.send().await.map_err(crate::errors::request_error)?;
    let response = response
        .error_for_status()
        .map_err(crate::errors::request_error)?;
    response
        .json::<T>()
        .await
        .map_err(|_| "@ag.invalid".to_string())
}

async fn call_post(
    client: &Client,
    config: &AdGuardConfig,
    path: &str,
    payload: &ProtectionPayload,
) -> Result<(), String> {
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}{path}");
    let mut request = client
        .post(&url)
        .header("Accept", "application/json")
        .header("Content-Type", "application/json")
        .json(payload);

    if let (Some(username), Some(password)) = (&config.username, &config.password) {
        let auth =
            base64::engine::general_purpose::STANDARD.encode(format!("{username}:{password}"));
        request = request.header("Authorization", format!("Basic {auth}"));
    }

    let response = request.send().await.map_err(crate::errors::request_error)?;
    response
        .error_for_status()
        .map_err(crate::errors::request_error)?;
    Ok(())
}

pub async fn snapshot(config: AdGuardConfig) -> Result<AdGuardSnapshot, String> {
    let client = build_client(&config)?;

    // Fetch status and stats in parallel
    let (status_resp, stats_resp) = futures::join!(
        call_json::<AdGuardStatus>(&client, &config, "/control/status"),
        call_json::<AdGuardStats>(&client, &config, "/control/stats"),
    );

    let status = status_resp?;
    let stats = stats_resp?;

    let queries = stats.num_dns_queries.unwrap_or(0);
    let blocked = stats.num_blocked_filtering.unwrap_or(0);
    let rate = if queries > 0 {
        (blocked as f64 / queries as f64) * 100.0
    } else {
        0.0
    };
    // avg_processing_time comes in seconds, convert to ms
    let avg_ms = stats.avg_processing_time.unwrap_or(0.0) * 1000.0;
    let protection_on = status.protection_enabled.unwrap_or(true);

    // Parse top blocked domains
    let mut top = Vec::new();
    if let Some(domains) = stats.top_blocked_domains {
        for map in domains {
            for (domain, count) in map {
                top.push((domain, count));
            }
        }
    }

    let stats_vec = vec![
        AdGuardStat {
            label: "ag.queries".into(),
            value: queries.to_string(),
            hint: None,
            icon: Some("material-symbols:dns-rounded".into()),
            tone: Some("primary".into()),
        },
        AdGuardStat {
            label: "ag.blocked".into(),
            value: blocked.to_string(),
            hint: None,
            icon: Some("material-symbols:block-rounded".into()),
            tone: Some("tertiary".into()),
        },
        AdGuardStat {
            label: "ag.rate".into(),
            value: format!("{:.1}%", rate),
            hint: None,
            icon: Some("material-symbols:percent-rounded".into()),
            tone: Some("secondary".into()),
        },
        AdGuardStat {
            label: "ag.avg".into(),
            value: format!("{:.1} ms", avg_ms),
            hint: None,
            icon: Some("material-symbols:timer-rounded".into()),
            tone: Some("neutral".into()),
        },
        AdGuardStat {
            label: "ag.protection".into(),
            value: if protection_on {
                "ag.on".into()
            } else {
                "ag.off".into()
            },
            hint: None,
            icon: Some(
                if protection_on {
                    "material-symbols:shield-rounded"
                } else {
                    "material-symbols:gpp-maybe-rounded"
                }
                .into(),
            ),
            tone: Some(if protection_on { "neutral" } else { "tertiary" }.into()),
        },
        AdGuardStat {
            label: "common.version".into(),
            value: status.version.unwrap_or_else(|| "-".into()),
            hint: None,
            icon: Some("material-symbols:info-rounded".into()),
            tone: Some("neutral".into()),
        },
    ];

    let items = top
        .into_iter()
        .map(|(domain, count)| AdGuardItem {
            id: domain.clone(),
            title: domain,
            subtitle: None,
            trailing: Some(count.to_string()),
            status: None,
            icon: Some("material-symbols:block-rounded".into()),
        })
        .collect();

    Ok(AdGuardSnapshot {
        health: if protection_on { "ok" } else { "warn" }.into(),
        stats: stats_vec,
        items_title: "ag.topBlocked".into(),
        empty_text: "ag.empty".into(),
        items,
        actions: vec![
            AdGuardAction {
                id: "pause".into(),
                label: "ag.pause".into(),
                icon: Some("material-symbols:pause-circle-rounded".into()),
            },
            AdGuardAction {
                id: "resume".into(),
                label: "ag.resume".into(),
                icon: Some("material-symbols:shield-rounded".into()),
            },
        ],
    })
}

pub async fn set_protection(
    config: AdGuardConfig,
    enabled: bool,
    duration: Option<u64>,
) -> Result<(), String> {
    let client = build_client(&config)?;
    let payload = ProtectionPayload { enabled, duration };
    call_post(&client, &config, "/control/protection", &payload).await
}

pub async fn pause_protection(config: AdGuardConfig) -> Result<(), String> {
    // Pause for 5 minutes (300000 ms)
    set_protection(config, false, Some(300_000)).await
}

pub async fn resume_protection(config: AdGuardConfig) -> Result<(), String> {
    set_protection(config, true, None).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockito::Server;
    use ts_rs::TS;

    #[test]
    fn export_typescript_bindings() {
        let config = ts_rs::Config::from_env();
        AdGuardConfig::export(&config).expect("export AdGuardConfig");
        AdGuardSnapshot::export(&config).expect("export AdGuardSnapshot");
        AdGuardStat::export(&config).expect("export AdGuardStat");
        AdGuardItem::export(&config).expect("export AdGuardItem");
        AdGuardAction::export(&config).expect("export AdGuardAction");
    }

    #[tokio::test]
    async fn snapshot_aggregates_endpoints() {
        let mut server = Server::new_async().await;

        let status_mock = server
            .mock("GET", "/control/status")
            .match_header("Authorization", "Basic YWRtaW46cGFzc3dvcmQ=")
            .with_status(200)
            .with_body(r#"{"protection_enabled":true,"version":"0.107.20"}"#)
            .create_async()
            .await;

        let stats_mock = server
            .mock("GET", "/control/stats")
            .match_header("Authorization", "Basic YWRtaW46cGFzc3dvcmQ=")
            .with_status(200)
            .with_body(
                r#"{"num_dns_queries":10000,"num_blocked_filtering":2500,"avg_processing_time":0.005,"top_blocked_domains":[{"ads.example.com":500},{"tracker.example.com":300}]}"#,
            )
            .create_async()
            .await;

        let config = AdGuardConfig {
            base_url: server.url(),
            username: Some("admin".into()),
            password: Some("password".into()),
            insecure: Some(false),
        };

        let result = snapshot(config).await.expect("snapshot failed");
        assert_eq!(result.health, "ok");
        assert_eq!(result.stats.len(), 6);
        assert_eq!(result.items.len(), 2);
        assert_eq!(result.actions.len(), 2);
        assert_eq!(result.items[0].title, "ads.example.com");
        assert_eq!(result.items[0].trailing, Some("500".into()));

        status_mock.assert_async().await;
        stats_mock.assert_async().await;
    }

    #[tokio::test]
    async fn pause_protection_sends_correct_payload() {
        let mut server = Server::new_async().await;

        let pause_mock = server
            .mock("POST", "/control/protection")
            .match_header("Authorization", "Basic YWRtaW46cGFzc3dvcmQ=")
            .match_header("Content-Type", "application/json")
            .match_body(mockito::Matcher::Json(serde_json::json!({
                "enabled": false,
                "duration": 300000
            })))
            .with_status(200)
            .create_async()
            .await;

        let config = AdGuardConfig {
            base_url: server.url(),
            username: Some("admin".into()),
            password: Some("password".into()),
            insecure: Some(false),
        };

        pause_protection(config).await.expect("pause failed");
        pause_mock.assert_async().await;
    }

    #[tokio::test]
    async fn resume_protection_sends_correct_payload() {
        let mut server = Server::new_async().await;

        let resume_mock = server
            .mock("POST", "/control/protection")
            .match_header("Authorization", "Basic YWRtaW46cGFzc3dvcmQ=")
            .match_header("Content-Type", "application/json")
            .match_body(mockito::Matcher::Json(serde_json::json!({
                "enabled": true
            })))
            .with_status(200)
            .create_async()
            .await;

        let config = AdGuardConfig {
            base_url: server.url(),
            username: Some("admin".into()),
            password: Some("password".into()),
            insecure: Some(false),
        };

        resume_protection(config).await.expect("resume failed");
        resume_mock.assert_async().await;
    }
}

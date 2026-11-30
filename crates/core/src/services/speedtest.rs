use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SpeedtestConfig {
    pub base_url: String,
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SpeedtestSnapshot {
    pub health: String,
    pub stats: Vec<SpeedtestStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<SpeedtestItem>,
    pub actions: Vec<SpeedtestAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SpeedtestStat {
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
pub struct SpeedtestItem {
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
pub struct SpeedtestAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SpeedtestResult {
    id: Option<serde_json::Value>,
    download: Option<f64>,
    upload: Option<f64>,
    download_bits: Option<f64>,
    upload_bits: Option<f64>,
    ping: Option<f64>,
    status: Option<String>,
    healthy: Option<bool>,
    created_at: Option<String>,
    data: Option<SpeedtestResultData>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SpeedtestResultData {
    isp: Option<String>,
    packet_loss: Option<f64>,
    ping: Option<SpeedtestPing>,
    server: Option<SpeedtestServer>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SpeedtestPing {
    jitter: Option<f64>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SpeedtestServer {
    name: Option<String>,
    location: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LatestResponse {
    data: Option<SpeedtestResult>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ResultsResponse {
    data: Option<Vec<SpeedtestResult>>,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &SpeedtestConfig) -> Result<Client, String> {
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
    config: &SpeedtestConfig,
    path: &str,
) -> Result<T, String> {
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}{path}");
    let mut request = client.get(&url);
    if let Some(token) = &config.token {
        request = request.header("Authorization", format!("Bearer {token}"));
    }
    request = request.header("Accept", "application/json");

    let response = request.send().await.map_err(crate::errors::request_error)?;
    let response = response
        .error_for_status()
        .map_err(crate::errors::request_error)?;
    response
        .json::<T>()
        .await
        .map_err(|_| "@st.invalid".to_string())
}

pub async fn snapshot(config: SpeedtestConfig) -> Result<SpeedtestSnapshot, String> {
    let client = build_client(&config)?;

    // Fetch latest and recent results in parallel
    let (latest_resp, list_resp) = futures::join!(
        call_json::<LatestResponse>(&client, &config, "/api/v1/results/latest"),
        call_json::<ResultsResponse>(&client, &config, "/api/v1/results?per_page=10"),
    );

    let latest = latest_resp.ok().and_then(|r| r.data);
    let list = list_resp.ok().and_then(|r| r.data).unwrap_or_default();

    // Sort by created_at descending
    let mut rows = list;
    rows.sort_by(|a, b| {
        let a_time = a.created_at.as_deref().unwrap_or("");
        let b_time = b.created_at.as_deref().unwrap_or("");
        b_time.cmp(a_time)
    });

    let current = latest.or_else(|| rows.first().cloned());

    // Build stats
    let download_mbps = current
        .as_ref()
        .and_then(|r| r.download_bits.or_else(|| r.download.map(|d| d * 8.0)))
        .map(|b| b / 1_000_000.0);
    let upload_mbps = current
        .as_ref()
        .and_then(|r| r.upload_bits.or_else(|| r.upload.map(|u| u * 8.0)))
        .map(|b| b / 1_000_000.0);
    let ping = current.as_ref().and_then(|r| r.ping);
    let created_at = current.as_ref().and_then(|r| r.created_at.as_deref());

    let details = current.as_ref().and_then(|r| r.data.as_ref());
    let jitter = details.and_then(|d| d.ping.as_ref().and_then(|p| p.jitter));
    let packet_loss = details.and_then(|d| d.packet_loss);
    let network_hint = match (jitter, packet_loss) {
        (Some(j), Some(p)) => Some(format!("Jitter: {:.1} ms · Packet Loss: {:.1}%", j, p)),
        (Some(j), None) => Some(format!("Jitter: {:.1} ms", j)),
        (None, Some(p)) => Some(format!("Packet Loss: {:.1}%", p)),
        (None, None) => None,
    };

    let stats = vec![
        SpeedtestStat {
            label: "st.download".into(), // i18n key
            value: download_mbps
                .map(|v| format!("{:.1}", v))
                .unwrap_or_else(|| "-".into()),
            hint: None,
            icon: Some("material-symbols:download-rounded".into()),
            tone: Some("primary".into()),
        },
        SpeedtestStat {
            label: "st.upload".into(),
            value: upload_mbps
                .map(|v| format!("{:.1}", v))
                .unwrap_or_else(|| "-".into()),
            hint: None,
            icon: Some("material-symbols:upload-rounded".into()),
            tone: Some("secondary".into()),
        },
        SpeedtestStat {
            label: "st.ping".into(),
            value: ping
                .map(|v| format!("{:.1}", v))
                .unwrap_or_else(|| "-".into()),
            hint: network_hint,
            icon: Some("material-symbols:network-ping-rounded".into()),
            tone: Some("tertiary".into()),
        },
        SpeedtestStat {
            label: "st.last".into(),
            value: created_at
                .map(|s| s.to_string())
                .unwrap_or_else(|| "-".into()),
            hint: None,
            icon: Some("material-symbols:schedule-rounded".into()),
            tone: Some("neutral".into()),
        },
    ];

    // Build items
    let items = rows
        .into_iter()
        .enumerate()
        .map(|(index, result)| {
            let download = result
                .download_bits
                .or_else(|| result.download.map(|d| d * 8.0))
                .map(|b| b / 1_000_000.0);
            let upload = result
                .upload_bits
                .or_else(|| result.upload.map(|u| u * 8.0))
                .map(|b| b / 1_000_000.0);

            let server_info = result.data.as_ref().and_then(|d| d.server.as_ref());
            let server_name = server_info.as_ref().and_then(|s| s.name.as_deref());
            let server_location = server_info.as_ref().and_then(|s| s.location.as_deref());
            let server_str = match (server_name, server_location) {
                (Some(n), Some(l)) => Some(format!("{}, {}", n, l)),
                (Some(n), None) => Some(n.to_string()),
                (None, Some(l)) => Some(l.to_string()),
                (None, None) => None,
            };
            let isp_str = result.data.as_ref().and_then(|d| d.isp.as_deref());

            let metadata = [
                isp_str.map(|i| format!("st.isp: {}", i)),
                server_str.map(|s| format!("st.server: {}", s)),
            ]
            .into_iter()
            .flatten()
            .collect::<Vec<_>>()
            .join(" · ");

            let status = result.status.as_deref().map(|s| s.to_lowercase());
            let failed = result.healthy == Some(false) || status.as_deref() == Some("failed");
            let successful = result.healthy == Some(true) || status.as_deref() == Some("completed");

            SpeedtestItem {
                id: result
                    .id
                    .map(|v| v.to_string())
                    .or_else(|| result.created_at.clone())
                    .unwrap_or_else(|| index.to_string()),
                title: format!(
                    "st.itemTitle: down={} up={}",
                    download
                        .map(|v| format!("{:.1}", v))
                        .unwrap_or_else(|| "-".into()),
                    upload
                        .map(|v| format!("{:.1}", v))
                        .unwrap_or_else(|| "-".into())
                ),
                subtitle: Some(
                    [
                        result.created_at.map(|d| d.to_string()),
                        Some(metadata).filter(|s| !s.is_empty()),
                    ]
                    .into_iter()
                    .flatten()
                    .collect::<Vec<_>>()
                    .join(" · "),
                ),
                trailing: result.ping.map(|p| format!("{:.0} ms", p)),
                status: if failed {
                    Some("down".into())
                } else if successful {
                    Some("up".into())
                } else {
                    Some("idle".into())
                },
                icon: None,
            }
        })
        .collect();

    Ok(SpeedtestSnapshot {
        health: "ok".into(),
        stats,
        items_title: "st.recent".into(),
        empty_text: "st.empty".into(),
        items,
        actions: vec![SpeedtestAction {
            id: "run".into(),
            label: "st.run".into(),
            icon: Some("material-symbols:play-arrow-rounded".into()),
        }],
    })
}

pub async fn run_speedtest(config: SpeedtestConfig) -> Result<(), String> {
    let client = build_client(&config)?;
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}/api/v1/speedtests/run");
    let mut request = client.post(&url);
    if let Some(token) = &config.token {
        request = request.header("Authorization", format!("Bearer {token}"));
    }
    request = request.header("Accept", "application/json");

    let response = request.send().await.map_err(crate::errors::request_error)?;
    response
        .error_for_status()
        .map_err(crate::errors::request_error)?;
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
        SpeedtestConfig::export(&config).expect("export SpeedtestConfig");
        SpeedtestSnapshot::export(&config).expect("export SpeedtestSnapshot");
        SpeedtestStat::export(&config).expect("export SpeedtestStat");
        SpeedtestItem::export(&config).expect("export SpeedtestItem");
        SpeedtestAction::export(&config).expect("export SpeedtestAction");
    }

    #[tokio::test]
    async fn snapshot_aggregates_endpoints() {
        let mut server = Server::new_async().await;

        let latest_mock = server
            .mock("GET", "/api/v1/results/latest")
            .match_header("Authorization", "Bearer test-token")
            .with_status(200)
            .with_body(
                r#"{"data":{"id":1,"download":100000000,"upload":50000000,"ping":20.5,"created_at":"2024-01-15T10:00:00Z","data":{"isp":"Test ISP","packetLoss":0.1,"ping":{"jitter":2.5},"server":{"name":"Test Server","location":"Test Location"}}}}"#,
            )
            .create_async()
            .await;

        let list_mock = server
            .mock("GET", "/api/v1/results")
            .match_query(mockito::Matcher::UrlEncoded("per_page".into(), "10".into()))
            .match_header("Authorization", "Bearer test-token")
            .with_status(200)
            .with_body(
                r#"{"data":[{"id":1,"download":100000000,"upload":50000000,"ping":20.5,"created_at":"2024-01-15T10:00:00Z"},{"id":2,"download":90000000,"upload":45000000,"ping":22.0,"created_at":"2024-01-14T10:00:00Z"}]}"#,
            )
            .create_async()
            .await;

        let config = SpeedtestConfig {
            base_url: server.url(),
            token: Some("test-token".into()),
            insecure: Some(false),
        };

        let result = snapshot(config).await.expect("snapshot failed");
        assert_eq!(result.health, "ok");
        assert_eq!(result.stats.len(), 4);
        assert_eq!(result.items.len(), 2);
        assert_eq!(result.actions.len(), 1);
        assert_eq!(result.actions[0].id, "run");

        latest_mock.assert_async().await;
        list_mock.assert_async().await;
    }
}

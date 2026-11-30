use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ArrConfig {
    pub base_url: String,
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ArrSnapshot {
    pub health: String,
    pub stats: Vec<ArrStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<ArrItem>,
    pub actions: Vec<ArrAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ArrStat {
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
pub struct ArrItem {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ArrAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArrSystemStatus {
    version: Option<String>,
    package_version: Option<String>,
    bazarr_version: Option<String>,
    branch: Option<String>,
    instance_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArrHealthIssue {
    #[serde(rename = "type")]
    issue_type: Option<String>,
    message: Option<String>,
}

type ArrHealthResponse = Vec<ArrHealthIssue>;

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &ArrConfig) -> Result<Client, String> {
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

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ArrServiceType {
    Sonarr,
    Radarr,
    Lidarr,
    Readarr,
    Prowlarr,
    Bazarr,
}

impl ArrServiceType {
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "sonarr" => Some(Self::Sonarr),
            "radarr" => Some(Self::Radarr),
            "lidarr" => Some(Self::Lidarr),
            "readarr" => Some(Self::Readarr),
            "prowlarr" => Some(Self::Prowlarr),
            "bazarr" => Some(Self::Bazarr),
            _ => None,
        }
    }

    fn api_path(&self) -> &str {
        match self {
            Self::Sonarr => "/api/v3",
            Self::Radarr => "/api/v3",
            Self::Lidarr => "/api/v1",
            Self::Readarr => "/api/v1",
            Self::Prowlarr => "/api/v1",
            Self::Bazarr => "/api",
        }
    }

    fn health_path(&self) -> &str {
        match self {
            Self::Sonarr => "/api/v3/health",
            Self::Radarr => "/api/v3/health",
            Self::Lidarr => "/api/v1/health",
            Self::Readarr => "/api/v1/health",
            Self::Prowlarr => "/api/v1/health",
            Self::Bazarr => "/api/system/health",
        }
    }

    fn version_label(&self) -> &str {
        match self {
            Self::Bazarr => "bazarr.version",
            _ => "arr.version",
        }
    }

    fn health_checks_label(&self) -> &str {
        "arr.healthChecks"
    }

    fn no_issues_text(&self) -> &str {
        "arr.noIssues"
    }
}

async fn call_json<T: for<'de> Deserialize<'de>>(
    client: &Client,
    config: &ArrConfig,
    path: &str,
) -> Result<T, String> {
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}{path}");
    let mut request = client.get(&url);
    if let Some(token) = &config.token {
        request = request.header("X-Api-Key", token);
    }
    request = request.header("Accept", "application/json");

    let response = request.send().await.map_err(crate::errors::request_error)?;
    let response = response
        .error_for_status()
        .map_err(crate::errors::request_error)?;
    response
        .json::<T>()
        .await
        .map_err(|_| "@arr.invalid".to_string())
}

pub async fn snapshot(config: ArrConfig, service_type: &str) -> Result<ArrSnapshot, String> {
    let service_type =
        ArrServiceType::parse(service_type).ok_or_else(|| "@arr.unsupported".to_string())?;

    let client = build_client(&config)?;
    let api_path = service_type.api_path();
    let health_path = service_type.health_path();

    let status_url = format!("{api_path}/system/status");
    let (status_resp, health_resp) = futures::join!(
        call_json::<ArrSystemStatus>(&client, &config, &status_url),
        call_json::<ArrHealthResponse>(&client, &config, health_path),
    );

    let status = status_resp?;
    let issues = health_resp.unwrap_or_default();

    let errors = issues
        .iter()
        .filter(|issue| {
            issue.issue_type.as_deref().map(|s| s.to_lowercase()) == Some("error".to_string())
        })
        .count();
    let warnings = issues
        .iter()
        .filter(|issue| {
            issue.issue_type.as_deref().map(|s| s.to_lowercase()) == Some("warning".to_string())
        })
        .count();

    let health = if errors > 0 {
        "bad"
    } else if warnings > 0 {
        "warn"
    } else {
        "ok"
    };

    let version = status
        .version
        .or(status.package_version)
        .or(status.bazarr_version)
        .unwrap_or_else(|| "-".into());

    let stats = vec![
        ArrStat {
            label: service_type.version_label().into(),
            value: version,
            hint: status.branch.or(status.instance_name),
            icon: Some("material-symbols:info-rounded".into()),
            tone: Some("primary".into()),
        },
        ArrStat {
            label: service_type.health_checks_label().into(),
            value: issues.len().to_string(),
            icon: if issues.is_empty() {
                Some("check_circle".into())
            } else {
                Some("warning".into())
            },
            tone: if errors > 0 {
                Some("tertiary".into())
            } else if warnings > 0 {
                Some("secondary".into())
            } else {
                Some("neutral".into())
            },
            hint: None,
        },
    ];

    let items = issues
        .into_iter()
        .enumerate()
        .map(|(index, issue)| {
            let issue_type = issue.issue_type.clone().unwrap_or_else(|| "issue".into());
            ArrItem {
                id: format!("{}-{}", issue_type, index),
                title: issue.message.unwrap_or_else(|| "Unnamed issue".into()),
                subtitle: issue.issue_type.clone(),
                status: issue.issue_type.map(|t| match t.to_lowercase().as_str() {
                    "error" => "down".to_string(),
                    "warning" => "warn".to_string(),
                    _ => "idle".to_string(),
                }),
            }
        })
        .collect();

    Ok(ArrSnapshot {
        health: health.into(),
        stats,
        items_title: service_type.health_checks_label().into(),
        empty_text: service_type.no_issues_text().into(),
        items,
        actions: vec![],
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockito::Server;
    use ts_rs::TS;

    #[test]
    fn from_str_maps_service_types() {
        assert!(matches!(
            ArrServiceType::parse("sonarr"),
            Some(ArrServiceType::Sonarr)
        ));
        assert!(matches!(
            ArrServiceType::parse("radarr"),
            Some(ArrServiceType::Radarr)
        ));
        assert!(matches!(
            ArrServiceType::parse("lidarr"),
            Some(ArrServiceType::Lidarr)
        ));
        assert!(matches!(
            ArrServiceType::parse("readarr"),
            Some(ArrServiceType::Readarr)
        ));
        assert!(matches!(
            ArrServiceType::parse("prowlarr"),
            Some(ArrServiceType::Prowlarr)
        ));
        assert!(matches!(
            ArrServiceType::parse("bazarr"),
            Some(ArrServiceType::Bazarr)
        ));
        assert!(ArrServiceType::parse("unknown").is_none());
    }

    #[test]
    fn api_paths_match_frontend() {
        assert_eq!(ArrServiceType::Sonarr.api_path(), "/api/v3");
        assert_eq!(ArrServiceType::Radarr.api_path(), "/api/v3");
        assert_eq!(ArrServiceType::Lidarr.api_path(), "/api/v1");
        assert_eq!(ArrServiceType::Readarr.api_path(), "/api/v1");
        assert_eq!(ArrServiceType::Prowlarr.api_path(), "/api/v1");
        assert_eq!(ArrServiceType::Bazarr.api_path(), "/api");
    }

    #[test]
    fn export_typescript_bindings() {
        let config = ts_rs::Config::from_env();
        ArrConfig::export(&config).expect("export ArrConfig");
        ArrSnapshot::export(&config).expect("export ArrSnapshot");
        ArrStat::export(&config).expect("export ArrStat");
        ArrItem::export(&config).expect("export ArrItem");
        ArrAction::export(&config).expect("export ArrAction");
    }

    #[tokio::test]
    async fn snapshot_aggregates_endpoints() {
        let mut server = Server::new_async().await;
        let status_mock = server
            .mock("GET", "/api/v3/system/status")
            .match_header("X-Api-Key", "test-token")
            .with_status(200)
            .with_body(r#"{"version":"4.0.0","branch":"main","instanceName":"Sonarr"}"#)
            .create_async()
            .await;
        let health_mock = server
            .mock("GET", "/api/v3/health")
            .match_header("X-Api-Key", "test-token")
            .with_status(200)
            .with_body(
                r#"[{"type":"error","message":"Disk space low"},{"type":"warning","message":"Update available"}]"#,
            )
            .create_async()
            .await;

        let config = ArrConfig {
            base_url: server.url(),
            token: Some("test-token".into()),
            insecure: Some(false),
        };

        let result = snapshot(config, "sonarr").await.expect("snapshot failed");
        assert_eq!(result.health, "bad");
        assert_eq!(result.stats.len(), 2);
        assert_eq!(result.items.len(), 2);
        assert_eq!(result.items[0].status, Some("down".into()));
        assert_eq!(result.items[1].status, Some("warn".into()));

        status_mock.assert_async().await;
        health_mock.assert_async().await;
    }
}

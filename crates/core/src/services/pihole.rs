use reqwest::{header, Client};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

/// Configuração do Pi-hole para o adapter Rust.
#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PiHoleConfig {
    pub base_url: String,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

/// Snapshot completo do Pi-hole (paridade com o frontend).
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PiHoleSnapshot {
    pub health: String, // "ok" | "warn" | "error"
    pub stats: Vec<PiHoleStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<PiHoleItem>,
    pub actions: Vec<PiHoleAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PiHoleStat {
    pub label: String,
    pub value: String,
    pub icon: String,
    pub tone: String,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PiHoleItem {
    pub id: String,
    pub title: String,
    pub trailing: String,
    pub icon: String,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PiHoleAction {
    pub id: String,
    pub label: String,
    pub icon: String,
}

/// Respostas da API Pi-hole v6.
#[derive(Deserialize)]
struct PiHoleAuth {
    session: Option<PiHoleSession>,
}

#[derive(Deserialize)]
struct PiHoleSession {
    sid: Option<String>,
    #[allow(dead_code)]
    valid: Option<bool>,
}

#[derive(Deserialize)]
struct PiHoleSummary {
    queries: Option<PiHoleQueries>,
    gravity: Option<PiHoleGravity>,
}

#[derive(Deserialize)]
struct PiHoleQueries {
    total: Option<u64>,
    blocked: Option<u64>,
    percent_blocked: Option<f64>,
    #[allow(dead_code)]
    unique_domains: Option<u64>,
}

#[derive(Deserialize)]
struct PiHoleGravity {
    domains_being_blocked: Option<u64>,
}

#[derive(Deserialize)]
struct PiHoleBlocking {
    blocking: Option<String>,
}

#[derive(Deserialize, Default)]
struct PiHoleTopDomains {
    domains: Option<Vec<PiHoleDomain>>,
}

#[derive(Deserialize)]
struct PiHoleDomain {
    domain: String,
    count: u64,
}

#[derive(Deserialize, Default)]
struct PiHoleVersion {
    version: Option<PiHoleVersionInfo>,
}

#[derive(Deserialize, Default)]
struct PiHoleVersionInfo {
    core: Option<PiHoleVersionDetail>,
    web: Option<PiHoleVersionDetail>,
    ftl: Option<PiHoleVersionDetail>,
}

#[derive(Deserialize, Default)]
struct PiHoleVersionDetail {
    version: Option<String>,
}

// --- Client cache por base_url|insecure ---
static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &PiHoleConfig) -> Result<Client, String> {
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

/// Faz login e retorna o SID.
async fn login(client: &Client, config: &PiHoleConfig) -> Result<String, String> {
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}/api/auth");
    let password = config.password.as_deref().unwrap_or("");
    let body = serde_json::json!({ "password": password });

    let response = client
        .post(url)
        .header(header::CONTENT_TYPE, "application/json")
        .json(&body)
        .send()
        .await
        .map_err(crate::errors::request_error)?
        .error_for_status()
        .map_err(crate::errors::request_error)?;

    let auth: PiHoleAuth = response
        .json()
        .await
        .map_err(|_| "@pi.invalid".to_string())?;
    auth.session
        .and_then(|s| s.sid)
        .filter(|sid| !sid.is_empty())
        .ok_or_else(|| "@pi.badLogin".to_string())
}

/// Obtém o snapshot completo.
pub async fn snapshot(config: PiHoleConfig) -> Result<PiHoleSnapshot, String> {
    let client = build_client(&config)?;
    let sid = login(&client, &config).await?;

    let base_url = config.base_url.trim_end_matches('/');
    // Pre-compute URLs to avoid temporary lifetime issues
    let url_summary = format!("{base_url}/api/stats/summary");
    let url_blocking = format!("{base_url}/api/dns/blocking");
    let url_top = format!("{base_url}/api/stats/top_domains?blocked=true&count=10");
    let url_version = format!("{base_url}/api/info/version");
    let sid1 = sid.clone();
    let sid2 = sid.clone();
    let sid3 = sid.clone();
    let sid4 = sid.clone();

    // Paraleliza as 4 chamadas com headers owned.
    let (summary, blocking, top, version) = tokio::join!(
        get_json::<PiHoleSummary>(&client, &url_summary, &sid1),
        get_json::<PiHoleBlocking>(&client, &url_blocking, &sid2),
        get_json::<PiHoleTopDomains>(&client, &url_top, &sid3),
        get_json::<PiHoleVersion>(&client, &url_version, &sid4)
    );

    let summary = summary?;
    let blocking = blocking?;
    let top = top.ok().unwrap_or_default();
    let version = version.ok().unwrap_or_default();

    let queries = summary.queries.as_ref().and_then(|q| q.total).unwrap_or(0);
    let blocked = summary
        .queries
        .as_ref()
        .and_then(|q| q.blocked)
        .unwrap_or(0);
    let percent = summary
        .queries
        .as_ref()
        .and_then(|q| q.percent_blocked)
        .unwrap_or(0.0);
    let domains = summary
        .gravity
        .as_ref()
        .and_then(|g| g.domains_being_blocked)
        .unwrap_or(0);
    let on = blocking.blocking.as_deref().unwrap_or("enabled") == "enabled";

    let top_domains = top.domains.unwrap_or_default();

    let version_str = version
        .version
        .as_ref()
        .and_then(|v| v.core.as_ref().and_then(|c| c.version.as_deref()))
        .or_else(|| {
            version
                .version
                .as_ref()
                .and_then(|v| v.ftl.as_ref().and_then(|f| f.version.as_deref()))
        })
        .or_else(|| {
            version
                .version
                .as_ref()
                .and_then(|v| v.web.as_ref().and_then(|w| w.version.as_deref()))
        })
        .unwrap_or("-");

    let stats = vec![
        PiHoleStat {
            label: "Queries".into(),
            value: format_number(queries),
            icon: "material-symbols:dns-rounded".into(),
            tone: "primary".into(),
        },
        PiHoleStat {
            label: "Blocked".into(),
            value: format_number(blocked),
            icon: "material-symbols:block-rounded".into(),
            tone: "tertiary".into(),
        },
        PiHoleStat {
            label: "Rate".into(),
            value: format!("{:.1}%", percent),
            icon: "material-symbols:percent-rounded".into(),
            tone: "secondary".into(),
        },
        PiHoleStat {
            label: "Domains".into(),
            value: format_number(domains),
            icon: "material-symbols:filter-list-rounded".into(),
            tone: "neutral".into(),
        },
        PiHoleStat {
            label: "Status".into(),
            value: if on { "On" } else { "Off" }.into(),
            icon: if on {
                "material-symbols:shield-rounded".into()
            } else {
                "material-symbols:gpp-maybe-rounded".into()
            },
            tone: if on { "neutral" } else { "tertiary" }.into(),
        },
        PiHoleStat {
            label: "Version".into(),
            value: version_str.into(),
            icon: "material-symbols:info-rounded".into(),
            tone: "neutral".into(),
        },
    ];

    let items = top_domains
        .into_iter()
        .map(|d| PiHoleItem {
            id: d.domain.clone(),
            title: d.domain,
            trailing: format_number(d.count),
            icon: "material-symbols:block-rounded".into(),
        })
        .collect();

    let actions = vec![
        PiHoleAction {
            id: "pause".into(),
            label: "Pause".into(),
            icon: "material-symbols:pause-circle-rounded".into(),
        },
        PiHoleAction {
            id: "resume".into(),
            label: "Resume".into(),
            icon: "material-symbols:shield-rounded".into(),
        },
    ];

    Ok(PiHoleSnapshot {
        health: if on { "ok" } else { "warn" }.into(),
        stats,
        items_title: "Top Blocked".into(),
        empty_text: "No blocked domains".into(),
        items,
        actions,
    })
}

/// Liga/desliga o bloqueio.
pub async fn set_blocking(config: PiHoleConfig, enabled: bool) -> Result<(), String> {
    let client = build_client(&config)?;
    let sid = login(&client, &config).await?;

    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}/api/dns/blocking");
    let body = serde_json::json!({ "blocking": enabled });

    client
        .post(url)
        .header(header::CONTENT_TYPE, "application/json")
        .header("X-FTL-SID", sid)
        .json(&body)
        .send()
        .await
        .map_err(crate::errors::request_error)?
        .error_for_status()
        .map_err(crate::errors::request_error)?;

    Ok(())
}

// --- Helpers ---

async fn get_json<T: for<'de> Deserialize<'de>>(
    client: &Client,
    url: &str,
    sid: &str,
) -> Result<T, String> {
    let response = client
        .get(url)
        .header(header::ACCEPT, "application/json")
        .header("X-FTL-SID", sid)
        .send()
        .await
        .map_err(crate::errors::request_error)?
        .error_for_status()
        .map_err(crate::errors::request_error)?;
    response.json().await.map_err(|_| "@pi.invalid".to_string())
}

fn format_number(n: u64) -> String {
    if n >= 1_000_000 {
        let m = n as f64 / 1_000_000.0;
        if m.fract() == 0.0 {
            format!("{:.0}M", m)
        } else {
            format!("{:.1}M", m)
        }
    } else if n >= 1_000 {
        let k = n as f64 / 1_000.0;
        if k.fract() == 0.0 {
            format!("{:.0}K", k)
        } else {
            format!("{:.1}K", k)
        }
    } else {
        n.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::{
        format_number, login, set_blocking, snapshot, PiHoleAction, PiHoleConfig, PiHoleItem,
        PiHoleSnapshot, PiHoleStat,
    };
    use mockito::Server;
    use ts_rs::TS;

    fn config(server_url: &str) -> PiHoleConfig {
        PiHoleConfig {
            base_url: server_url.into(),
            password: Some("testpass".into()),
            insecure: Some(false),
        }
    }

    #[test]
    fn formats_numbers_compactly() {
        assert_eq!(format_number(42), "42");
        assert_eq!(format_number(1_500), "1.5K");
        assert_eq!(format_number(2_500_000), "2.5M");
    }

    #[test]
    fn export_typescript_bindings() {
        let cfg = ts_rs::Config::from_env();
        PiHoleConfig::export(&cfg).expect("export PiHoleConfig");
        PiHoleSnapshot::export(&cfg).expect("export PiHoleSnapshot");
        PiHoleStat::export(&cfg).expect("export PiHoleStat");
        PiHoleItem::export(&cfg).expect("export PiHoleItem");
        PiHoleAction::export(&cfg).expect("export PiHoleAction");
    }

    #[tokio::test]
    async fn login_returns_sid_on_success() {
        let mut server = Server::new_async().await;
        let mock = server
            .mock("POST", "/api/auth")
            .match_body(mockito::Matcher::JsonString(
                r#"{"password":"testpass"}"#.into(),
            ))
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(r#"{"session":{"sid":"abc123","valid":true}}"#)
            .create_async()
            .await;

        let cfg = config(&server.url());
        let client = reqwest::Client::new();
        let sid = login(&client, &cfg).await.expect("login failed");
        assert_eq!(sid, "abc123");
        mock.assert_async().await;
    }

    #[tokio::test]
    async fn login_fails_on_invalid_response() {
        let mut server = Server::new_async().await;
        let mock = server
            .mock("POST", "/api/auth")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(r#"{"session":{}}"#)
            .create_async()
            .await;

        let cfg = config(&server.url());
        let client = reqwest::Client::new();
        let err = login(&client, &cfg).await.unwrap_err();
        assert!(err.contains("@pi.badLogin"));
        mock.assert_async().await;
    }

    #[tokio::test]
    async fn snapshot_aggregates_all_endpoints() {
        let mut server = Server::new_async().await;

        let login_mock = server
            .mock("POST", "/api/auth")
            .match_body(mockito::Matcher::JsonString(
                r#"{"password":"testpass"}"#.into(),
            ))
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(r#"{"session":{"sid":"sid123","valid":true}}"#)
            .create_async()
            .await;

        let summary_mock = server
            .mock("GET", "/api/stats/summary")
            .match_header("X-FTL-SID", "sid123")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(
                r#"{"queries":{"total":1500000,"blocked":300000,"percent_blocked":20.0},"gravity":{"domains_being_blocked":123456}}"#,
            )
            .create_async()
            .await;

        let blocking_mock = server
            .mock("GET", "/api/dns/blocking")
            .match_header("X-FTL-SID", "sid123")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(r#"{"blocking":"enabled"}"#)
            .create_async()
            .await;

        let top_mock = server
            .mock("GET", "/api/stats/top_domains")
            .match_header("X-FTL-SID", "sid123")
            .match_query(mockito::Matcher::UrlEncoded(
                "blocked".into(),
                "true".into(),
            ))
            .match_query(mockito::Matcher::UrlEncoded(
                "count".into(),
                "10".into(),
            ))
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(r#"{"domains":[{"domain":"ads.example.com","count":5000},{"domain":"tracker.net","count":3000}]}"#)
            .create_async()
            .await;

        let version_mock = server
            .mock("GET", "/api/info/version")
            .match_header("X-FTL-SID", "sid123")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(
                r#"{"version":{"core":{"version":"6.0.1"},"web":{"version":"6.0"},"ftl":{"version":"6.0"}}}"#,
            )
            .create_async()
            .await;

        let cfg = config(&server.url());
        let snap = snapshot(cfg).await.expect("snapshot failed");

        assert_eq!(snap.health, "ok");
        assert_eq!(snap.stats.len(), 6);
        assert_eq!(snap.items.len(), 2);
        assert_eq!(snap.actions.len(), 2);
        assert_eq!(snap.items[0].title, "ads.example.com");
        assert_eq!(snap.items[0].trailing, "5K");
        assert!(snap
            .stats
            .iter()
            .any(|s| s.label == "Queries" && s.value == "1.5M"));

        login_mock.assert_async().await;
        summary_mock.assert_async().await;
        blocking_mock.assert_async().await;
        top_mock.assert_async().await;
        version_mock.assert_async().await;
    }

    #[tokio::test]
    async fn set_blocking_sends_correct_payload() {
        let mut server = Server::new_async().await;

        let login_mock = server
            .mock("POST", "/api/auth")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(r#"{"session":{"sid":"sid123","valid":true}}"#)
            .create_async()
            .await;

        let block_mock = server
            .mock("POST", "/api/dns/blocking")
            .match_header("X-FTL-SID", "sid123")
            .match_body(mockito::Matcher::JsonString(r#"{"blocking":false}"#.into()))
            .with_status(200)
            .create_async()
            .await;

        let cfg = config(&server.url());
        set_blocking(cfg, false).await.expect("set_blocking failed");

        login_mock.assert_async().await;
        block_mock.assert_async().await;
    }
}

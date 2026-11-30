use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ImmichConfig {
    pub base_url: String,
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ImmichSnapshot {
    pub health: String,
    pub stats: Vec<ImmichStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<ImmichItem>,
    pub actions: Vec<ImmichAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ImmichStat {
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
pub struct ImmichItem {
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
pub struct ImmichAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImmichAbout {
    version: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImmichUser {
    #[serde(rename = "userId")]
    user_id: Option<String>,
    #[serde(rename = "userName")]
    user_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImmichStatistics {
    photos: Option<u64>,
    videos: Option<u64>,
    #[serde(rename = "usageByUser")]
    usage_by_user: Option<Vec<ImmichUser>>,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &ImmichConfig) -> Result<Client, String> {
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

fn base_url(config: &ImmichConfig) -> String {
    config.base_url.trim_end_matches('/').to_string()
}

fn fmt_number(v: Option<u64>) -> String {
    v.map(|n| n.to_string()).unwrap_or_else(|| "-".into())
}

pub async fn snapshot(config: ImmichConfig) -> Result<ImmichSnapshot, String> {
    let token = config
        .token
        .clone()
        .filter(|t| !t.is_empty())
        .ok_or_else(|| "immich.apiKeyRequired".to_string())?;

    let client = build_client(&config)?;
    let base = base_url(&config);
    let about_url = format!("{}/api/server/about", base);
    let stats_url = format!("{}/api/server/statistics", base);

    let about_fut = client
        .get(&about_url)
        .header("x-api-key", token.as_str())
        .header("Accept", "application/json");
    let stats_fut = client
        .get(&stats_url)
        .header("x-api-key", token.as_str())
        .header("Accept", "application/json");

    let (about_res, stats_res) = tokio::join!(about_fut.send(), stats_fut.send());

    let about: ImmichAbout = about_res
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?
        .json()
        .await
        .map_err(|_| "@err.status".to_string())?;

    let statistics: ImmichStatistics = stats_res
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?
        .json()
        .await
        .map_err(|_| "@err.status".to_string())?;

    let users = statistics.usage_by_user.unwrap_or_default();

    let items: Vec<ImmichItem> = users
        .iter()
        .map(|u| ImmichItem {
            id: u.user_id.clone().unwrap_or_default(),
            title: u
                .user_name
                .clone()
                .unwrap_or_else(|| u.user_id.clone().unwrap_or_default()),
            subtitle: Some("immich.userLibrary".into()),
            trailing: None,
            status: Some("idle".into()),
            icon: None,
        })
        .collect();

    Ok(ImmichSnapshot {
        health: "ok".to_string(),
        stats: vec![
            ImmichStat {
                label: "common.version".into(),
                value: about.version.unwrap_or_else(|| "-".into()),
                hint: None,
                icon: Some("material-symbols:info-rounded".into()),
                tone: Some("primary".into()),
            },
            ImmichStat {
                label: "immich.photos".into(),
                value: fmt_number(statistics.photos),
                hint: None,
                icon: Some("material-symbols:photo-library-rounded".into()),
                tone: Some("secondary".into()),
            },
            ImmichStat {
                label: "immich.videos".into(),
                value: fmt_number(statistics.videos),
                hint: None,
                icon: Some("material-symbols:movie-rounded".into()),
                tone: Some("tertiary".into()),
            },
            ImmichStat {
                label: "immich.users".into(),
                value: fmt_number(Some(users.len() as u64)),
                hint: None,
                icon: Some("material-symbols:group-rounded".into()),
                tone: Some("neutral".into()),
            },
        ],
        items_title: "immich.library".into(),
        empty_text: "immich.noUsers".into(),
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
        ImmichConfig::export(&config).expect("export ImmichConfig");
        ImmichSnapshot::export(&config).expect("export ImmichSnapshot");
        ImmichStat::export(&config).expect("export ImmichStat");
        ImmichItem::export(&config).expect("export ImmichItem");
        ImmichAction::export(&config).expect("export ImmichAction");
    }
}

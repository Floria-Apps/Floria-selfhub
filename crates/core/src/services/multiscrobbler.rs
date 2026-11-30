use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MultiScrobblerConfig {
    pub base_url: String,
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MultiScrobblerSnapshot {
    pub health: String,
    pub stats: Vec<MultiScrobblerStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<MultiScrobblerItem>,
    pub actions: Vec<MultiScrobblerAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MultiScrobblerStat {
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
pub struct MultiScrobblerItem {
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
pub struct MultiScrobblerAction {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Clone)]
struct MsMetric {
    name: String,
    labels: HashMap<String, String>,
    value: f64,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &MultiScrobblerConfig) -> Result<Client, String> {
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

fn base_url(config: &MultiScrobblerConfig) -> String {
    config.base_url.trim_end_matches('/').to_string()
}

fn parse_metrics(text: &str) -> Vec<MsMetric> {
    let mut result = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        // name{labels} value  OR  name value
        let (name_part, value_part) = match trimmed.rsplit_once(char::is_whitespace) {
            Some((a, b)) => (a.trim(), b.trim()),
            None => continue,
        };
        let value: f64 = match value_part.parse() {
            Ok(v) => v,
            Err(_) => continue,
        };
        if !value.is_finite() {
            continue;
        }

        let (name, labels) = if let Some(brace_start) = name_part.find('{') {
            let name = name_part[..brace_start].trim().to_string();
            let labels_str = &name_part[brace_start + 1..name_part.len().saturating_sub(1)];
            let mut labels = HashMap::new();
            for cap in labels_str.split(',') {
                let cap = cap.trim();
                if cap.is_empty() {
                    continue;
                }
                if let Some(eq) = cap.find('=') {
                    let key = cap[..eq].trim().to_string();
                    let mut val = cap[eq + 1..].trim().to_string();
                    if val.starts_with('"') && val.ends_with('"') && val.len() >= 2 {
                        val = val[1..val.len() - 1]
                            .replace("\\n", "\n")
                            .replace("\\\"", "\"")
                            .replace("\\\\", "\\");
                    }
                    labels.insert(key, val);
                }
            }
            (name, labels)
        } else {
            (name_part.to_string(), HashMap::new())
        };

        result.push(MsMetric {
            name,
            labels,
            value,
        });
    }
    result
}

fn value_for(metrics: &[MsMetric], metric_name: &str, name: &str, state: Option<&str>) -> f64 {
    metrics
        .iter()
        .filter(|m| {
            m.name == metric_name
                && m.labels.get("name").map(|s| s.as_str()) == Some(name)
                && (state.is_none() || m.labels.get("state").map(|s| s.as_str()) == state)
        })
        .map(|m| m.value)
        .sum()
}

fn total_for(metrics: &[MsMetric], metric_name: &str) -> f64 {
    metrics
        .iter()
        .filter(|m| m.name == metric_name)
        .map(|m| m.value)
        .sum()
}

fn names_for(metrics: &[MsMetric], metric_names: &[&str]) -> Vec<String> {
    let mut names = std::collections::BTreeSet::new();
    for m in metrics {
        if !metric_names.contains(&m.name.as_str()) {
            continue;
        }
        if let Some(name) = m.labels.get("name") {
            if !name.is_empty() {
                names.insert(name.clone());
            }
        }
    }
    names.into_iter().collect()
}

fn client_icon(name: &str) -> &'static str {
    let lower = name.to_lowercase();
    match lower.as_str() {
        "spotify" => "spotify",
        "apple music" => "apple",
        "youtube music" => "video_library",
        "deezer" => "music_note",
        "amazon music" => "amazon",
        "pandora" => "radio",
        "last.fm" => "favorite",
        "audible" => "headset",
        "itunes" => "music_note",
        "radioboss" => "radio",
        "subsonic" => "music_note",
        "navidrome" => "music_note",
        "jellyfin" => "movie",
        _ => "graphic_eq",
    }
}

fn source_icon(name: &str) -> &'static str {
    let lower = name.to_lowercase();
    match lower.as_str() {
        "spotify" => "spotify",
        "apple music" => "apple",
        "youtube music" => "video_library",
        "deezer" => "music_note",
        "amazon music" => "amazon",
        "pandora" => "radio",
        "last.fm" => "favorite",
        "audible" => "headset",
        "itunes" => "music_note",
        "radioboss" => "radio",
        "subsonic" => "music_note",
        "navidrome" => "music_note",
        "jellyfin" => "movie",
        "radarr" => "movie",
        "sonarr" => "live_tv",
        _ => "graphic_eq",
    }
}

pub async fn snapshot(config: MultiScrobblerConfig) -> Result<MultiScrobblerSnapshot, String> {
    let client = build_client(&config)?;
    let url = format!("{}/api/metrics", base_url(&config));
    let mut req = client.get(&url);
    if let Some(token) = &config.token {
        if !token.is_empty() {
            req = req.header("Authorization", format!("Bearer {}", token));
        }
    }
    let resp = req
        .send()
        .await
        .map_err(|_| "@err.connect".to_string())?
        .error_for_status()
        .map_err(|_| "@err.status".to_string())?;
    let text = resp.text().await.map_err(|_| "@err.connect".to_string())?;
    let metrics = parse_metrics(&text);

    let client_names = names_for(
        &metrics,
        &[
            "multiscrobbler_client_queued",
            "multiscrobbler_client_deadletter",
            "multiscrobbler_client_issues",
            "multiscrobbler_client_plays",
        ],
    );
    let source_names = names_for(
        &metrics,
        &[
            "multiscrobbler_source_discovered",
            "multiscrobbler_source_dead",
            "multiscrobbler_source_queued",
            "multiscrobbler_source_issues",
            "multiscrobbler_source_plays",
        ],
    );

    let mut items: Vec<MultiScrobblerItem> = Vec::new();

    for name in &source_names {
        let discovered = value_for(&metrics, "multiscrobbler_source_discovered", name, None);
        let queued = value_for(&metrics, "multiscrobbler_source_queued", name, None);
        let dead = value_for(&metrics, "multiscrobbler_source_dead", name, None);
        let issues = value_for(&metrics, "multiscrobbler_source_issues", name, None);
        let failed = value_for(
            &metrics,
            "multiscrobbler_source_plays",
            name,
            Some("failed"),
        );
        let status = if issues > 0.0 || dead > 0.0 || failed > 0.0 {
            "warn"
        } else {
            "up"
        };
        items.push(MultiScrobblerItem {
            id: format!("source:{}", name),
            title: name.clone(),
            subtitle: Some("multiScrobbler.sourceSubtitle".to_string()),
            trailing: Some(format!(
                "{} discovered · {} queued",
                discovered as i64, queued as i64
            )),
            status: Some(status.to_string()),
            icon: Some(source_icon(name).to_string()),
        });
    }

    for name in &client_names {
        let queued = value_for(&metrics, "multiscrobbler_client_queued", name, None);
        let deadletter = value_for(&metrics, "multiscrobbler_client_deadletter", name, None);
        let issues = value_for(&metrics, "multiscrobbler_client_issues", name, None);
        let failed = value_for(
            &metrics,
            "multiscrobbler_client_plays",
            name,
            Some("failed"),
        );
        let scrobbled = value_for(
            &metrics,
            "multiscrobbler_client_plays",
            name,
            Some("scrobbled"),
        );
        let status = if issues > 0.0 || deadletter > 0.0 || failed > 0.0 {
            "warn"
        } else {
            "up"
        };
        items.push(MultiScrobblerItem {
            id: format!("client:{}", name),
            title: name.clone(),
            subtitle: Some("multiScrobbler.clientSubtitle".to_string()),
            trailing: Some(format!(
                "{} sent · {} queued",
                scrobbled as i64, queued as i64
            )),
            status: Some(status.to_string()),
            icon: Some(client_icon(name).to_string()),
        });
    }

    let queued_total = total_for(&metrics, "multiscrobbler_client_queued");
    let deadletter_total = total_for(&metrics, "multiscrobbler_client_deadletter");
    let client_issues_total = total_for(&metrics, "multiscrobbler_client_issues");
    let source_issues_total = total_for(&metrics, "multiscrobbler_source_issues");
    let source_dead_total = total_for(&metrics, "multiscrobbler_source_dead");
    let failed_total = metrics
        .iter()
        .filter(|m| {
            m.name == "multiscrobbler_client_plays"
                && m.labels.get("state").map(|s| s.as_str()) == Some("failed")
        })
        .map(|m| m.value)
        .sum::<f64>();
    let source_failed_total = metrics
        .iter()
        .filter(|m| {
            m.name == "multiscrobbler_source_plays"
                && m.labels.get("state").map(|s| s.as_str()) == Some("failed")
        })
        .map(|m| m.value)
        .sum::<f64>();
    let discovered_total = total_for(&metrics, "multiscrobbler_source_discovered");

    let has_problems = client_issues_total > 0.0
        || source_issues_total > 0.0
        || source_dead_total > 0.0
        || deadletter_total > 0.0
        || failed_total > 0.0
        || source_failed_total > 0.0;

    let health = if has_problems {
        "warn".to_string()
    } else {
        "ok".to_string()
    };

    let stats = vec![
        MultiScrobblerStat {
            label: "multiScrobbler.destinations".into(),
            value: client_names.len().to_string(),
            hint: None,
            icon: Some("material-symbols:share-rounded".into()),
            tone: Some("primary".into()),
        },
        MultiScrobblerStat {
            label: "multiScrobbler.discovered".into(),
            value: format!("{}", discovered_total as i64),
            hint: None,
            icon: Some("material-symbols:library-music-rounded".into()),
            tone: Some("secondary".into()),
        },
        MultiScrobblerStat {
            label: "multiScrobbler.queued".into(),
            value: format!("{}", queued_total as i64),
            hint: None,
            icon: Some("material-symbols:schedule-rounded".into()),
            tone: if queued_total > 0.0 {
                Some("tertiary".into())
            } else {
                Some("neutral".into())
            },
        },
        MultiScrobblerStat {
            label: "multiScrobbler.deadletter".into(),
            value: format!("{}", deadletter_total as i64),
            hint: None,
            icon: Some("material-symbols:error-rounded".into()),
            tone: if deadletter_total > 0.0 {
                Some("tertiary".into())
            } else {
                Some("neutral".into())
            },
        },
    ];

    Ok(MultiScrobblerSnapshot {
        health,
        stats,
        items_title: "multiScrobbler.itemsTitle".into(),
        empty_text: "multiScrobbler.empty".into(),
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
        MultiScrobblerConfig::export(&config).expect("export MultiScrobblerConfig");
        MultiScrobblerSnapshot::export(&config).expect("export MultiScrobblerSnapshot");
        MultiScrobblerStat::export(&config).expect("export MultiScrobblerStat");
        MultiScrobblerItem::export(&config).expect("export MultiScrobblerItem");
        MultiScrobblerAction::export(&config).expect("export MultiScrobblerAction");
    }
}

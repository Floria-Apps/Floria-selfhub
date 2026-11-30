use reqwest::{header, Client};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

/// Configuração do Jellyfin para o adapter Rust.
#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JellyfinConfig {
    pub base_url: String,
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
}

/// Snapshot completo do Jellyfin (paridade com o frontend).
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JellyfinSnapshot {
    pub health: String, // "ok" | "warn" | "error"
    pub stats: Vec<JellyfinStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<JellyfinItem>,
    pub actions: Vec<JellyfinAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JellyfinStat {
    pub label: String,
    pub value: String,
    pub icon: String,
    pub tone: String,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JellyfinItem {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub trailing: String,
    pub status: String, // "up" | "idle" | etc.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progress: Option<f64>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JellyfinAction {
    pub id: String,
    pub label: String,
    pub icon: String,
}

/// Respostas da API Jellyfin.
#[derive(Deserialize)]
struct JellyfinInfo {
    #[serde(rename = "Version")]
    version: Option<String>,
}

#[derive(Deserialize)]
struct JellyfinSession {
    #[serde(rename = "Id")]
    id: String,
    #[serde(rename = "NowPlayingItem")]
    now_playing_item: Option<JellyfinNowPlayingItem>,
    #[serde(rename = "PlayState")]
    play_state: Option<JellyfinPlayState>,
    #[serde(rename = "UserName")]
    user_name: Option<String>,
    #[serde(rename = "DeviceName")]
    device_name: Option<String>,
}

#[derive(Deserialize)]
struct JellyfinNowPlayingItem {
    #[serde(rename = "SeriesName")]
    series_name: Option<String>,
    #[serde(rename = "Name")]
    name: Option<String>,
    #[serde(rename = "RunTimeTicks")]
    run_time_ticks: Option<i64>,
}

#[derive(Deserialize, Default)]
struct JellyfinPlayState {
    #[serde(rename = "PositionTicks")]
    position_ticks: Option<i64>,
    #[serde(rename = "IsPaused")]
    is_paused: Option<bool>,
}

#[derive(Deserialize)]
struct JellyfinCounts {
    #[serde(rename = "MovieCount")]
    movie_count: Option<u64>,
    #[serde(rename = "SeriesCount")]
    series_count: Option<u64>,
    #[serde(rename = "EpisodeCount")]
    episode_count: Option<u64>,
    #[serde(rename = "SongCount")]
    song_count: Option<u64>,
}

// --- Client cache por base_url|insecure ---
static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &JellyfinConfig) -> Result<Client, String> {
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

/// Helper para fazer GET com autenticação Jellyfin.
async fn get_json<T: for<'de> Deserialize<'de>>(
    client: &Client,
    base_url: &str,
    path: &str,
    token: &str,
) -> Result<T, String> {
    let url = format!("{}{}", base_url.trim_end_matches('/'), path);
    let response = client
        .get(&url)
        .header(
            header::AUTHORIZATION,
            format!("MediaBrowser Token=\"{}\"", token),
        )
        .header(header::ACCEPT, "application/json")
        .send()
        .await
        .map_err(crate::errors::request_error)?
        .error_for_status()
        .map_err(crate::errors::request_error)?;

    response.json().await.map_err(|_| "@jf.invalid".to_string())
}

/// Obtém o snapshot completo.
pub async fn snapshot(config: JellyfinConfig) -> Result<JellyfinSnapshot, String> {
    let client = build_client(&config)?;
    let base_url = config.base_url.trim_end_matches('/');
    let token = config.token.unwrap_or_default();

    // Paraleliza as 3 chamadas.
    let (info, sessions, counts) = tokio::join!(
        get_json::<JellyfinInfo>(&client, base_url, "/System/Info", &token),
        get_json::<Vec<JellyfinSession>>(&client, base_url, "/Sessions", &token),
        get_json::<JellyfinCounts>(&client, base_url, "/Items/Counts", &token),
    );

    let info = info?;
    let sessions = sessions?;
    let counts = counts?;

    // Filtra sessões que estão reproduzindo algo.
    let playing: Vec<_> = sessions
        .into_iter()
        .filter(|s| s.now_playing_item.is_some())
        .collect();
    let playing_count = playing.len();

    // Converte ticks para segundos (1 tick = 100 nanossegundos = 1e-7 segundos).
    const TICKS_PER_SECOND: f64 = 10_000_000.0;

    let items = playing
        .into_iter()
        .map(|s| {
            let item = s
                .now_playing_item
                .expect("filtered to have now_playing_item");
            let play_state = s.play_state.unwrap_or_default();
            let pos = play_state.position_ticks.unwrap_or(0) as f64 / TICKS_PER_SECOND;
            let total = item.run_time_ticks.unwrap_or(0) as f64 / TICKS_PER_SECOND;
            let progress = if total > 0.0 {
                Some((pos / total).min(1.0))
            } else {
                None
            };
            let title = match (&item.series_name, &item.name) {
                (Some(series), Some(name)) => format!("{} - {}", series, name),
                (None, Some(name)) => name.to_string(),
                _ => s
                    .user_name
                    .as_deref()
                    .map(|u| format!("Playing on {}", u))
                    .unwrap_or_else(|| "Playing".to_string()),
            };
            let subtitle = format!(
                "on {} / {}",
                s.user_name.as_deref().unwrap_or("Unknown"),
                s.device_name.as_deref().unwrap_or("Unknown")
            );
            let trailing = if play_state.is_paused.unwrap_or(false) {
                "Paused".to_string()
            } else {
                format_duration(pos)
            };
            let status = if play_state.is_paused.unwrap_or(false) {
                "idle"
            } else {
                "up"
            };

            JellyfinItem {
                id: s.id,
                title,
                subtitle,
                trailing,
                status: status.to_string(),
                progress,
            }
        })
        .collect();

    // Formata números para exibição (compacto: 1.2k, 5M, etc.).
    let fmt = |n: Option<u64>| format_number_compact(n.unwrap_or(0));

    let stats = vec![
        JellyfinStat {
            label: "Active Sessions".to_string(),
            value: playing_count.to_string(),
            icon: "material-symbols:play-circle-rounded".to_string(),
            tone: "primary".to_string(),
        },
        JellyfinStat {
            label: "Movies".to_string(),
            value: fmt(counts.movie_count),
            icon: "material-symbols:movie-rounded".to_string(),
            tone: "secondary".to_string(),
        },
        JellyfinStat {
            label: "Series".to_string(),
            value: fmt(counts.series_count),
            icon: "material-symbols:tv-rounded".to_string(),
            tone: "tertiary".to_string(),
        },
        JellyfinStat {
            label: "Episodes".to_string(),
            value: fmt(counts.episode_count),
            icon: "material-symbols:video-library-rounded".to_string(),
            tone: "neutral".to_string(),
        },
        JellyfinStat {
            label: "Songs".to_string(),
            value: fmt(counts.song_count),
            icon: "material-symbols:music-note-rounded".to_string(),
            tone: "secondary".to_string(),
        },
        JellyfinStat {
            label: "Version".to_string(),
            value: info.version.unwrap_or_else(|| "-".to_string()),
            icon: "material-symbols:info-rounded".to_string(),
            tone: "neutral".to_string(),
        },
    ];

    Ok(JellyfinSnapshot {
        health: "ok".to_string(),
        stats,
        items_title: "Watching".to_string(),
        empty_text: "Nothing playing".to_string(),
        items,
        actions: vec![JellyfinAction {
            id: "refresh".to_string(),
            label: "Refresh Library".to_string(),
            icon: "material-symbols:sync-rounded".to_string(),
        }],
    })
}

/// Dispara um refresh da biblioteca.
pub async fn refresh_library(config: JellyfinConfig) -> Result<(), String> {
    let client = build_client(&config)?;
    let base_url = config.base_url.trim_end_matches('/');
    let token = config.token.unwrap_or_default();

    let url = format!("{}/Library/Refresh", base_url);
    client
        .post(&url)
        .header(
            header::AUTHORIZATION,
            format!("MediaBrowser Token=\"{}\"", token),
        )
        .header(header::CONTENT_TYPE, "application/json")
        .send()
        .await
        .map_err(crate::errors::request_error)?
        .error_for_status()
        .map_err(crate::errors::request_error)?;

    Ok(())
}

fn format_duration(seconds: f64) -> String {
    let secs = seconds as u64;
    let h = secs / 3600;
    let m = (secs % 3600) / 60;
    let s = secs % 60;
    if h > 0 {
        format!("{}:{:02}:{:02}", h, m, s)
    } else {
        format!("{}:{:02}", m, s)
    }
}

fn format_number_compact(n: u64) -> String {
    if n >= 1_000_000 {
        format!("{:.1}M", n as f64 / 1_000_000.0)
    } else if n >= 1_000 {
        format!("{:.1}k", n as f64 / 1_000.0)
    } else {
        n.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockito::Server;
    use ts_rs::TS;

    #[test]
    fn format_duration_formats_correctly() {
        assert_eq!(format_duration(0.0), "0:00");
        assert_eq!(format_duration(59.0), "0:59");
        assert_eq!(format_duration(60.0), "1:00");
        assert_eq!(format_duration(90.0), "1:30");
        assert_eq!(format_duration(3600.0), "1:00:00");
        assert_eq!(format_duration(3661.0), "1:01:01");
    }

    #[test]
    fn format_number_compact_formats_correctly() {
        assert_eq!(format_number_compact(0), "0");
        assert_eq!(format_number_compact(999), "999");
        assert_eq!(format_number_compact(1_000), "1.0k");
        assert_eq!(format_number_compact(1_500), "1.5k");
        assert_eq!(format_number_compact(999_999), "1000.0k"); // arredonda
        assert_eq!(format_number_compact(1_000_000), "1.0M");
        assert_eq!(format_number_compact(2_500_000), "2.5M");
    }

    #[test]
    fn export_typescript_bindings() {
        let config = ts_rs::Config::from_env();
        JellyfinConfig::export(&config).expect("export JellyfinConfig");
        JellyfinSnapshot::export(&config).expect("export JellyfinSnapshot");
        JellyfinStat::export(&config).expect("export JellyfinStat");
        JellyfinItem::export(&config).expect("export JellyfinItem");
        JellyfinAction::export(&config).expect("export JellyfinAction");
    }

    #[tokio::test]
    async fn snapshot_parses_jellyfin_responses() {
        let mut server = Server::new_async().await;
        let base = server.url();

        let info_mock = server
            .mock("GET", "/System/Info")
            .match_header("Authorization", "MediaBrowser Token=\"test-token\"")
            .with_status(200)
            .with_body(r#"{"Version":"10.9.0","ServerName":"MyJellyfin"}"#)
            .create_async()
            .await;

        let sessions_mock = server
            .mock("GET", "/Sessions")
            .match_header("Authorization", "MediaBrowser Token=\"test-token\"")
            .with_status(200)
            .with_body(
                r#"[{"Id":"sess1","UserName":"user1","DeviceName":"Living Room TV","NowPlayingItem":{"SeriesName":"The Office","Name":"S01E01","RunTimeTicks":15000000000},"PlayState":{"PositionTicks":5000000000,"IsPaused":false}}]"#,
            )
            .create_async()
            .await;

        let counts_mock = server
            .mock("GET", "/Items/Counts")
            .match_header("Authorization", "MediaBrowser Token=\"test-token\"")
            .with_status(200)
            .with_body(r#"{"MovieCount":42,"SeriesCount":10,"EpisodeCount":120,"SongCount":500}"#)
            .create_async()
            .await;

        let cfg = JellyfinConfig {
            base_url: base,
            token: Some("test-token".into()),
            insecure: Some(false),
        };

        let result = snapshot(cfg).await.expect("snapshot should succeed");
        assert_eq!(result.health, "ok");
        assert_eq!(result.items.len(), 1);
        assert!(result.items[0].title.contains("The Office"));
        assert!(result.items[0].subtitle.contains("user1"));
        assert_eq!(result.items[0].status, "up");
        assert!(result.items[0].progress.unwrap() > 0.3 && result.items[0].progress.unwrap() < 0.4);
        assert_eq!(result.stats.len(), 6);

        info_mock.assert_async().await;
        sessions_mock.assert_async().await;
        counts_mock.assert_async().await;
    }

    #[tokio::test]
    async fn refresh_library_sends_post() {
        let mut server = Server::new_async().await;
        let refresh_mock = server
            .mock("POST", "/Library/Refresh")
            .match_header("Authorization", "MediaBrowser Token=\"test-token\"")
            .with_status(200)
            .with_body("{}")
            .create_async()
            .await;

        let cfg = JellyfinConfig {
            base_url: server.url(),
            token: Some("test-token".into()),
            insecure: Some(false),
        };

        refresh_library(cfg).await.expect("refresh should succeed");
        refresh_mock.assert_async().await;
    }
}

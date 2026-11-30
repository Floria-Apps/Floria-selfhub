use futures::join;
use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;
use uuid::Uuid;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct NavidromeConfig {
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
pub struct NavidromeSnapshot {
    pub server_version: Option<String>,
    pub song_count: Option<u64>,
    pub scanning: bool,
    pub last_scan: Option<String>,
    pub now_playing: Vec<NavidromeItem>,
    pub recent_albums: Vec<NavidromeItem>,
    /// Agregados sobre `now_playing` (paridade com o frontend).
    pub total_play_count: u64,
    pub total_duration: u64,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct NavidromeItem {
    pub id: String,
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub username: Option<String>,
    pub year: Option<i64>,
    pub image_url: Option<String>,
    pub starred: bool,
    pub user_rating: Option<f64>,
    /// Duração da faixa em segundos (valor nativo da API Subsonic).
    pub duration: Option<u64>,
    pub play_count: Option<u64>,
    pub genre: Option<String>,
    pub comment: Option<String>,
    pub original_year: Option<i64>,
}

#[derive(Deserialize)]
struct Envelope {
    #[serde(rename = "subsonic-response")]
    response: Option<SubsonicResponse>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SubsonicResponse {
    status: Option<String>,
    error: Option<SubsonicError>,
    server_version: Option<String>,
    version: Option<String>,
    now_playing: Option<NowPlaying>,
    scan_status: Option<ScanStatus>,
    album_list2: Option<AlbumList>,
}

#[derive(Deserialize)]
struct SubsonicError {
    code: Option<i64>,
    message: Option<String>,
}

#[derive(Deserialize)]
struct NowPlaying {
    entry: Option<OneOrMany<SubsonicEntry>>,
}

#[derive(Deserialize)]
struct AlbumList {
    album: Option<OneOrMany<SubsonicEntry>>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum OneOrMany<T> {
    Many(Vec<T>),
    One(T),
}

impl<T> OneOrMany<T> {
    fn into_vec(self) -> Vec<T> {
        match self {
            Self::Many(items) => items,
            Self::One(item) => vec![item],
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScanStatus {
    scanning: Option<bool>,
    count: Option<u64>,
    last_scan: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SubsonicEntry {
    id: Option<String>,
    title: Option<String>,
    name: Option<String>,
    artist: Option<String>,
    album: Option<String>,
    cover_art: Option<String>,
    starred: Option<bool>,
    user_rating: Option<f64>,
    username: Option<String>,
    year: Option<i64>,
    duration: Option<u64>,
    play_count: Option<u64>,
    genre: Option<String>,
    comment: Option<String>,
    original_year: Option<i64>,
}

fn auth_params(config: &NavidromeConfig) -> Vec<(String, String)> {
    let salt = Uuid::new_v4().simple().to_string();
    let password = config.password.as_deref().unwrap_or_default();
    let token = format!("{:x}", md5::compute(format!("{password}{salt}")));

    vec![
        ("u".into(), config.username.clone().unwrap_or_default()),
        ("t".into(), token),
        ("s".into(), salt),
        ("v".into(), "1.16.1".into()),
        ("c".into(), "selfhub".into()),
        ("f".into(), "json".into()),
    ]
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &NavidromeConfig) -> Result<Client, String> {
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

async fn call(
    client: &Client,
    config: &NavidromeConfig,
    endpoint: &str,
    extra_params: &[(&str, &str)],
) -> Result<SubsonicResponse, String> {
    let base_url = config.base_url.trim_end_matches('/');
    let url = format!("{base_url}/rest/{endpoint}.view");
    let mut request = client.get(url).query(&auth_params(config));
    if !extra_params.is_empty() {
        request = request.query(extra_params);
    }

    let response = request.send().await.map_err(crate::errors::request_error)?;
    let response = response
        .error_for_status()
        .map_err(crate::errors::request_error)?;
    let envelope = response
        .json::<Envelope>()
        .await
        .map_err(|_| "@nd.invalid".to_string())?;
    let response = envelope.response.ok_or_else(|| "@nd.invalid".to_string())?;

    if response.status.as_deref() != Some("ok") {
        let error = response.error;
        if error.as_ref().and_then(|item| item.code) == Some(40) {
            return Err("@nd.badLogin".into());
        }
        let message = error
            .and_then(|item| item.message)
            .unwrap_or_else(|| "Unknown Navidrome error".into());
        return Err(format!("@nd.refused:{message}"));
    }

    Ok(response)
}

fn cover_url(config: &NavidromeConfig, cover_art: &str) -> Option<String> {
    let base_url = config.base_url.trim_end_matches('/');
    let mut url = Url::parse(&format!("{base_url}/rest/getCoverArt.view")).ok()?;
    {
        let mut query = url.query_pairs_mut();
        for (key, value) in auth_params(config) {
            query.append_pair(&key, &value);
        }
        query
            .append_pair("id", cover_art)
            .append_pair("size", "160");
    }
    Some(url.into())
}

fn now_playing_item(config: &NavidromeConfig, entry: SubsonicEntry, index: usize) -> NavidromeItem {
    let id = entry.id.unwrap_or_else(|| index.to_string());
    let username = entry.username;
    NavidromeItem {
        id: format!("{id}-{}", username.as_deref().unwrap_or_default()),
        title: entry.title.unwrap_or_else(|| "?".into()),
        artist: entry.artist,
        album: entry.album,
        username,
        year: entry.year,
        image_url: entry
            .cover_art
            .as_deref()
            .and_then(|id| cover_url(config, id)),
        starred: entry.starred.unwrap_or(false),
        user_rating: entry.user_rating,
        duration: entry.duration,
        play_count: entry.play_count,
        genre: entry.genre,
        comment: entry.comment,
        original_year: entry.original_year,
    }
}

fn recent_album_item(
    config: &NavidromeConfig,
    entry: SubsonicEntry,
    index: usize,
) -> NavidromeItem {
    let cover_id = entry.cover_art.clone().or_else(|| entry.id.clone());
    NavidromeItem {
        id: format!("album-{}", entry.id.unwrap_or_else(|| index.to_string())),
        title: entry.name.or(entry.title).unwrap_or_else(|| "?".into()),
        artist: entry.artist,
        album: None,
        username: None,
        year: entry.year,
        image_url: cover_id.as_deref().and_then(|id| cover_url(config, id)),
        starred: false,
        user_rating: None,
        duration: entry.duration,
        play_count: entry.play_count,
        genre: entry.genre,
        comment: entry.comment,
        original_year: entry.original_year,
    }
}

pub async fn snapshot(config: NavidromeConfig) -> Result<NavidromeSnapshot, String> {
    let client = build_client(&config)?;
    // Fetch the independent endpoints in parallel.
    let (ping, now, scan, recent) = join!(
        call(&client, &config, "ping", &[]),
        call(&client, &config, "getNowPlaying", &[]),
        call(&client, &config, "getScanStatus", &[]),
        call(
            &client,
            &config,
            "getAlbumList2",
            &[("type", "recent"), ("size", "10")]
        ),
    );
    let ping = ping?;
    let now = now?;
    let scan = scan?;

    let entries = now
        .now_playing
        .and_then(|data| data.entry)
        .map(OneOrMany::into_vec)
        .unwrap_or_default();
    let now_playing = entries
        .into_iter()
        .enumerate()
        .map(|(index, entry)| now_playing_item(&config, entry, index))
        .collect::<Vec<_>>();

    let total_play_count = now_playing
        .iter()
        .map(|item| item.play_count.unwrap_or(0))
        .sum();
    let total_duration = now_playing
        .iter()
        .map(|item| item.duration.unwrap_or(0))
        .sum();

    // Only use recent albums when nothing is currently playing.
    let recent_albums = if now_playing.is_empty() {
        recent
            .ok()
            .and_then(|response| response.album_list2)
            .and_then(|data| data.album)
            .map(OneOrMany::into_vec)
            .unwrap_or_default()
            .into_iter()
            .enumerate()
            .map(|(index, album)| recent_album_item(&config, album, index))
            .collect()
    } else {
        Vec::new()
    };

    let scan = scan.scan_status;
    Ok(NavidromeSnapshot {
        server_version: ping.server_version.or(ping.version),
        song_count: scan.as_ref().and_then(|status| status.count),
        scanning: scan
            .as_ref()
            .and_then(|status| status.scanning)
            .unwrap_or(false),
        last_scan: scan.and_then(|status| status.last_scan),
        now_playing,
        recent_albums,
        total_play_count,
        total_duration,
    })
}

pub async fn start_scan(config: NavidromeConfig) -> Result<(), String> {
    let client = build_client(&config)?;
    call(&client, &config, "startScan", &[]).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{
        auth_params, cover_url, now_playing_item, snapshot, NavidromeConfig, NavidromeItem,
        NavidromeSnapshot, OneOrMany, SubsonicEntry,
    };
    use mockito::Server;
    use ts_rs::TS;

    fn config() -> NavidromeConfig {
        NavidromeConfig {
            base_url: "http://navidrome.local/".into(),
            username: Some("user name".into()),
            password: Some("pässword".into()),
            insecure: Some(false),
        }
    }

    #[test]
    fn builds_subsonic_auth_and_encodes_cover_url() {
        let config = config();
        let auth = auth_params(&config);
        assert_eq!(auth.len(), 6);
        assert_eq!(auth[0], ("u".into(), "user name".into()));
        assert_eq!(auth[4], ("c".into(), "selfhub".into()));

        let cover = cover_url(&config, "cover id").unwrap();
        assert!(cover.starts_with("http://navidrome.local/rest/getCoverArt.view?"));
        assert!(cover.contains("id=cover+id"));
        assert!(cover.contains("size=160"));
    }

    #[test]
    fn parses_single_and_multiple_subsonic_entries() {
        let single: OneOrMany<SubsonicEntry> = serde_json::from_str(
            r#"{"id":"track-1","title":"Example","artist":"Artist","album":"Album","username":"Alex","starred":true,"userRating":4}"#,
        )
        .unwrap();
        let item = now_playing_item(&config(), single.into_vec().remove(0), 0);
        assert_eq!(item.id, "track-1-Alex");
        assert_eq!(item.title, "Example");
        assert_eq!(item.artist.as_deref(), Some("Artist"));
        assert!(item.starred);
        assert_eq!(item.user_rating, Some(4.0));

        let multiple: OneOrMany<SubsonicEntry> =
            serde_json::from_str(r#"[{"id":"track-1"},{"id":"track-2"}]"#).unwrap();
        assert_eq!(multiple.into_vec().len(), 2);
    }

    #[test]
    fn export_typescript_bindings() {
        // Export types used by the frontend (snapshot + items) to
        // src/types/generated. NavidromeConfig is not consumed by the
        // frontend (Tauri recebe `ServiceConfig`; no servidor a config
        // fica no backend) — reativa o export abaixo se isso mudar.
        let config = ts_rs::Config::from_env();

        // NavidromeConfig::export(&config).expect("export NavidromeConfig");
        NavidromeSnapshot::export(&config).expect("export NavidromeSnapshot");
        NavidromeItem::export(&config).expect("export NavidromeItem");
    }

    #[tokio::test]
    async fn snapshot_parses_subsonic_responses() {
        let mut server = Server::new_async().await;
        let ping = server
            .mock("GET", mockito::Matcher::Regex(r"/rest/ping\.view.*".into()))
            .with_status(200)
            .with_body(
                r#"{"subsonic-response":{"status":"ok","serverVersion":"1.0","version":"1.16.1"}}"#,
            )
            .create_async()
            .await;
        // O mockito compara o matcher contra `path_and_query`, então caminhos exatos
        // precisam ignorar a query de autenticação que `auth_params()` sempre anexa.
        let now = server
            .mock("GET", "/rest/getNowPlaying.view")
            .match_query(mockito::Matcher::Any)
            .with_status(200)
            .with_body(r#"{"subsonic-response":{"status":"ok","nowPlaying":{"entry":[{"id":"t1","title":"Track","artist":"Artist","album":"Album","username":"alex","starred":true,"userRating":4}]}}}"#)
            .create_async()
            .await;
        let scan = server
            .mock("GET", "/rest/getScanStatus.view")
            .match_query(mockito::Matcher::Any)
            .with_status(200)
            .with_body(r#"{"subsonic-response":{"status":"ok","scanStatus":{"scanning":false,"count":42,"lastScan":"2024-01-01"}}}"#)
            .create_async()
            .await;

        let config = NavidromeConfig {
            base_url: server.url(),
            username: Some("user".into()),
            password: Some("pass".into()),
            insecure: Some(false),
        };

        let result = match snapshot(config).await {
            Ok(r) => r,
            Err(e) => panic!("snapshot failed: {e}"),
        };
        assert_eq!(result.server_version.as_deref(), Some("1.0"));
        assert_eq!(result.song_count, Some(42));
        assert!(!result.scanning);
        assert_eq!(result.now_playing.len(), 1);
        assert_eq!(result.now_playing[0].title, "Track");

        ping.assert_async().await;
        now.assert_async().await;
        scan.assert_async().await;
    }
}

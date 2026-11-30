use crate::secrets::KeyringSecretStore;
use floria_core::secrets::{SecretStore, ServiceCredentials};
use floria_core::services;
use floria_core::storage::SqliteStore;
use serde_json::Value;
use tauri::{AppHandle, Manager, State};

#[tauri::command]
pub async fn service_snapshot(
    id: String,
    service_type: String,
    base_url: String,
    insecure: Option<bool>,
    slug: Option<String>,
    store: State<'_, KeyringSecretStore>,
) -> Result<Value, String> {
    let creds = store.get(&id)?.unwrap_or_default();

    match service_type.as_str() {
        "cup" => {
            let cfg = services::cup::CupConfig { base_url, insecure };
            services::cup::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "navidrome" => {
            let cfg = services::navidrome::NavidromeConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::navidrome::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "pihole" => {
            let cfg = services::pihole::PiHoleConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            services::pihole::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "qbittorrent" => {
            let cfg = services::qbittorrent::QbittorrentConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::qbittorrent::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "jellyfin" => {
            let cfg = services::jellyfin::JellyfinConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::jellyfin::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "jellyseerr" => {
            let cfg = services::jellyseerr::JellyseerrConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::jellyseerr::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "sonarr" | "radarr" | "lidarr" | "readarr" | "prowlarr" | "bazarr" => {
            let cfg = services::arr::ArrConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::arr::snapshot(cfg, &service_type)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "gatus" => {
            let cfg = services::gatus::GatusConfig { base_url, insecure };
            services::gatus::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "kuma" => {
            let cfg = services::kuma::KumaConfig {
                base_url,
                slug: slug.unwrap_or_default(),
                insecure,
            };
            services::kuma::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "wud" => {
            let cfg = services::wud::WudConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::wud::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "immich" => {
            let cfg = services::immich::ImmichConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::immich::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "speedtest" => {
            let cfg = services::speedtest::SpeedtestConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::speedtest::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "myspeed" => {
            let cfg = services::myspeed::MySpeedConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            services::myspeed::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "multi-scrobbler" => {
            let cfg = services::multiscrobbler::MultiScrobblerConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::multiscrobbler::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        "adguard" => {
            let cfg = services::adguard::AdGuardConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::adguard::snapshot(cfg)
                .await
                .map(|s| serde_json::to_value(s).expect("serialize snapshot"))
        }
        _ => Err(format!(
            "Service type '{service_type}' not implemented in Rust"
        )),
    }
}

#[tauri::command]
pub async fn service_action(
    id: String,
    service_type: String,
    action_id: String,
    base_url: String,
    insecure: Option<bool>,
    store: State<'_, KeyringSecretStore>,
) -> Result<Value, String> {
    let creds = store.get(&id)?.unwrap_or_default();

    match (service_type.as_str(), action_id.as_str()) {
        ("cup", "refresh") => {
            let cfg = services::cup::CupConfig { base_url, insecure };
            services::cup::refresh(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("navidrome", "scan") => {
            let cfg = services::navidrome::NavidromeConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::navidrome::start_scan(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("pihole", "pause" | "resume") => {
            let cfg = services::pihole::PiHoleConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            let enabled = action_id == "resume";
            services::pihole::set_blocking(cfg, enabled).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("jellyfin", "refresh") => {
            let cfg = services::jellyfin::JellyfinConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::jellyfin::refresh_library(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("speedtest", "run") => {
            let cfg = services::speedtest::SpeedtestConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::speedtest::run_speedtest(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("myspeed", "run") => {
            let cfg = services::myspeed::MySpeedConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            services::myspeed::run_test(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("myspeed", "pause") => {
            let cfg = services::myspeed::MySpeedConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            services::myspeed::pause(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("myspeed", "resume") => {
            let cfg = services::myspeed::MySpeedConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            services::myspeed::resume(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("wud", "watch") => {
            let cfg = services::wud::WudConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::wud::watch(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("adguard", "pause") => {
            let cfg = services::adguard::AdGuardConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::adguard::pause_protection(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        ("adguard", "resume") => {
            let cfg = services::adguard::AdGuardConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::adguard::resume_protection(cfg).await?;
            Ok(serde_json::json!({ "ok": true }))
        }
        _ => Err(format!(
            "Action '{action_id}' for type '{service_type}' not implemented in Rust"
        )),
    }
}

#[tauri::command]
pub async fn db_get(
    key: String,
    database: State<'_, SqliteStore>,
) -> Result<Option<String>, String> {
    let database = database.inner().clone();
    tauri::async_runtime::spawn_blocking(move || database.get(key))
        .await
        .map_err(|error| format!("Database task failed: {error}"))?
}

#[tauri::command]
pub async fn db_set(
    key: String,
    value: String,
    database: State<'_, SqliteStore>,
) -> Result<(), String> {
    let database = database.inner().clone();
    tauri::async_runtime::spawn_blocking(move || database.set(key, value))
        .await
        .map_err(|error| format!("Database task failed: {error}"))?
}

#[tauri::command]
pub async fn legacy_store_get(key: String, app: AppHandle) -> Result<Option<String>, String> {
    use floria_core::storage::legacy_store_get as legacy;
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("Could not resolve the application data directory: {error}"))?;
    legacy(&data_dir, &key)
}

#[tauri::command]
pub fn get_service_credentials(
    service_id: String,
    store: State<'_, KeyringSecretStore>,
) -> Result<Option<ServiceCredentials>, String> {
    store.get(&service_id)
}

#[tauri::command]
pub fn set_service_credentials(
    service_id: String,
    credentials: ServiceCredentials,
    store: State<'_, KeyringSecretStore>,
) -> Result<(), String> {
    store.set(&service_id, &credentials)
}

#[tauri::command]
pub fn delete_service_credentials(
    service_id: String,
    store: State<'_, KeyringSecretStore>,
) -> Result<(), String> {
    store.delete(&service_id)
}

#[tauri::command]
pub fn get_service_state(
    service_id: String,
    database: State<'_, SqliteStore>,
) -> Result<Option<serde_json::Value>, String> {
    database.get_service_state(&service_id)
}

#[tauri::command]
pub fn get_history_samples(
    service_id: String,
    retention_ms: i64,
    limit: i64,
    offset: i64,
    database: State<'_, SqliteStore>,
) -> Result<Vec<serde_json::Value>, String> {
    database.get_history_samples(&service_id, retention_ms, limit, offset)
}

#[tauri::command]
pub fn get_service_snapshot(
    service_id: String,
    database: State<'_, SqliteStore>,
) -> Result<Option<String>, String> {
    database.get(format!("snapshot:{}", service_id))
}

#[tauri::command]
pub async fn cache_service_icon(
    app: AppHandle,
    service_type: String,
    logo_url: String,
) -> Result<String, String> {
    use tauri::Manager;

    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("could not resolve app data dir: {error}"))?;
    let icon_dir = data_dir.join("notification-icons");
    std::fs::create_dir_all(&icon_dir)
        .map_err(|error| format!("could not create icon cache dir: {error}"))?;

    let icon_path = icon_dir.join(format!("{service_type}.png"));
    if icon_path.exists() {
        return Ok(icon_path.to_string_lossy().to_string());
    }

    // The registry serves SVG logos; notifications need a raster image.
    let png_url = logo_url.replace("/svg/", "/png/").replace(".svg", ".png");

    let response = reqwest::get(&png_url)
        .await
        .map_err(|error| format!("could not fetch service icon: {error}"))?;
    let bytes = response
        .bytes()
        .await
        .map_err(|error| format!("could not read service icon: {error}"))?;
    std::fs::write(&icon_path, &bytes)
        .map_err(|error| format!("could not cache service icon: {error}"))?;

    Ok(icon_path.to_string_lossy().to_string())
}

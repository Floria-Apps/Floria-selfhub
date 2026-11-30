use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::Json,
};
use floria_core::{services, storage::Store};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::Arc;

use crate::{ssrf, AppState};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateServiceBody {
    /// Id fornecido pelo cliente (ex.: UUID gerado no frontend). Valido com
    /// a mesma regra do `SecretStore`; se ausente, o servidor gera.
    #[serde(default)]
    pub id: Option<String>,
    #[serde(rename = "type")]
    pub service_type: String,
    pub name: String,
    pub base_url: String,
    #[serde(default)]
    pub alias: Option<String>,
    #[serde(default)]
    pub slug: Option<String>,
    #[serde(default)]
    pub insecure: Option<bool>,
    #[serde(default)]
    pub favorite: Option<bool>,
    #[serde(default)]
    pub group: Option<String>,
    #[serde(default)]
    pub monitoring_paused: Option<bool>,
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub password: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceView {
    pub id: String,
    #[serde(rename = "type")]
    pub service_type: String,
    pub name: String,
    pub base_url: String,
    #[serde(default)]
    pub alias: Option<String>,
    #[serde(default)]
    pub slug: Option<String>,
    pub insecure: bool,
    #[serde(default)]
    pub favorite: bool,
    #[serde(default)]
    pub group: Option<String>,
    pub monitoring_paused: bool,
}

fn to_view(v: &Value) -> ServiceView {
    ServiceView {
        id: v
            .get("id")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .to_string(),
        service_type: v
            .get("type")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .to_string(),
        name: v
            .get("name")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .to_string(),
        base_url: v
            .get("baseUrl")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .to_string(),
        alias: v.get("alias").and_then(|x| x.as_str()).map(String::from),
        slug: v.get("slug").and_then(|x| x.as_str()).map(String::from),
        insecure: v.get("insecure").and_then(|x| x.as_bool()).unwrap_or(false),
        favorite: v.get("favorite").and_then(|x| x.as_bool()).unwrap_or(false),
        group: v.get("group").and_then(|x| x.as_str()).map(String::from),
        monitoring_paused: v
            .get("monitoringPaused")
            .and_then(|x| x.as_bool())
            .unwrap_or(false),
    }
}

pub async fn list_services(
    State(state): State<Arc<AppState>>,
) -> Result<Json<Vec<ServiceView>>, StatusCode> {
    let store = state.store.clone();
    let services = tokio::task::spawn_blocking(move || store.list_services())
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(services.iter().map(to_view).collect()))
}

pub async fn create_service(
    State(state): State<Arc<AppState>>,
    Json(body): Json<CreateServiceBody>,
) -> Result<Json<ServiceView>, StatusCode> {
    if ssrf::validate_base_url(&body.base_url).is_err() {
        return Err(StatusCode::BAD_REQUEST);
    }
    let id = match body.id.as_deref() {
        Some(client_id) if !client_id.is_empty() => {
            floria_core::secrets::validate_service_id(client_id)
                .map_err(|_| StatusCode::BAD_REQUEST)?;
            client_id.to_string()
        }
        _ => format!("{}-{}", body.service_type, uuid::Uuid::new_v4().simple()),
    };
    let mut service = serde_json::json!({
        "id": id,
        "type": body.service_type,
        "name": body.name,
        "baseUrl": body.base_url,
        "insecure": body.insecure.unwrap_or(false),
        "monitoringPaused": body.monitoring_paused.unwrap_or(false),
    });
    if let Some(a) = body.alias {
        service["alias"] = serde_json::json!(a);
    }
    if let Some(s) = body.slug {
        service["slug"] = serde_json::json!(s);
    }
    if let Some(f) = body.favorite {
        service["favorite"] = serde_json::json!(f);
    }
    if let Some(g) = body.group {
        service["group"] = serde_json::json!(g);
    }

    let creds = floria_core::secrets::ServiceCredentials {
        token: body.token,
        username: body.username,
        password: body.password,
    };
    if !creds.is_empty() {
        state
            .secrets
            .set(&id, &creds)
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }

    let store = state.store.clone();
    let svc = service.clone();
    tokio::task::spawn_blocking(move || store.upsert_service(&svc))
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(to_view(&service)))
}

pub async fn get_service(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Json<Value>, StatusCode> {
    let store = state.store.clone();
    let idc = id.clone();
    let services = tokio::task::spawn_blocking(move || store.list_services())
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let svc = services
        .iter()
        .find(|s| s.get("id").and_then(|x| x.as_str()) == Some(&idc));
    match svc {
        Some(v) => Ok(Json(v.clone())),
        None => Err(StatusCode::NOT_FOUND),
    }
}

pub async fn update_service(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Json(body): Json<CreateServiceBody>,
) -> Result<Json<ServiceView>, StatusCode> {
    if ssrf::validate_base_url(&body.base_url).is_err() {
        return Err(StatusCode::BAD_REQUEST);
    }
    let mut service = serde_json::json!({
        "id": id,
        "type": body.service_type,
        "name": body.name,
        "baseUrl": body.base_url,
        "insecure": body.insecure.unwrap_or(false),
        "monitoringPaused": body.monitoring_paused.unwrap_or(false),
    });
    if let Some(a) = body.alias {
        service["alias"] = serde_json::json!(a);
    }
    if let Some(s) = body.slug {
        service["slug"] = serde_json::json!(s);
    }
    if let Some(f) = body.favorite {
        service["favorite"] = serde_json::json!(f);
    }
    if let Some(g) = body.group {
        service["group"] = serde_json::json!(g);
    }

    if body.token.is_some() || body.username.is_some() || body.password.is_some() {
        let creds = floria_core::secrets::ServiceCredentials {
            token: body.token,
            username: body.username,
            password: body.password,
        };
        if creds.is_empty() {
            let _ = state.secrets.delete(&id);
        } else {
            state
                .secrets
                .set(&id, &creds)
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        }
    }

    let store = state.store.clone();
    let svc = service.clone();
    tokio::task::spawn_blocking(move || store.upsert_service(&svc))
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(to_view(&service)))
}

pub async fn delete_service(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> StatusCode {
    let store = state.store.clone();
    let idc = id.clone();
    let _ = tokio::task::spawn_blocking(move || store.delete_service(&idc)).await;
    let _ = state.secrets.delete(&id);
    StatusCode::NO_CONTENT
}

/// Carrega serviço + credenciais do estado; retorna erro padronizado.
async fn load_service_with_creds(
    state: &Arc<AppState>,
    id: &str,
) -> Result<(Value, floria_core::secrets::ServiceCredentials), StatusCode> {
    let store = state.store.clone();
    let idc = id.to_string();
    let services = tokio::task::spawn_blocking(move || store.list_services())
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let svc = services
        .iter()
        .find(|s| s.get("id").and_then(|x| x.as_str()) == Some(&idc))
        .cloned()
        .ok_or(StatusCode::NOT_FOUND)?;

    let creds = state
        .secrets
        .get(&idc)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .unwrap_or_default();

    Ok((svc, creds))
}

/// Constrói config específico do serviço e chama função de snapshot do core.
async fn handle_snapshot(
    state: Arc<AppState>,
    id: String,
    svc: Value,
    creds: floria_core::secrets::ServiceCredentials,
) -> Result<Json<Value>, StatusCode> {
    let service_type = svc.get("type").and_then(|x| x.as_str()).unwrap_or("");
    let base_url = svc
        .get("baseUrl")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();
    let insecure = svc.get("insecure").and_then(|x| x.as_bool());

    let snap_result: Result<Value, String> = match service_type {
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
        "sonarr" | "radarr" | "lidarr" | "readarr" | "prowlarr" | "bazarr" => {
            let cfg = services::arr::ArrConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::arr::snapshot(cfg, service_type)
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
                slug: svc
                    .get("slug")
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .to_string(),
                insecure,
            };
            services::kuma::snapshot(cfg)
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
        _ => return Err(StatusCode::NOT_IMPLEMENTED),
    };

    let v = snap_result.map_err(|_| StatusCode::BAD_GATEWAY)?;

    // Persiste snapshot para o frontend não re-coletar.
    let store = state.store.clone();
    let idc = id.clone();
    let v_clone = v.clone();
    let _ = tokio::task::spawn_blocking(move || {
        let _ = store.set(&format!("snapshot:{}", idc), &v_clone.to_string());
    })
    .await;

    Ok(Json(v))
}

pub async fn snapshot(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Json<Value>, StatusCode> {
    let (svc, creds) = load_service_with_creds(&state, &id).await?;
    handle_snapshot(state, id, svc, creds).await
}

pub async fn run_action(
    State(state): State<Arc<AppState>>,
    Path((id, action)): Path<(String, String)>,
) -> Result<Json<Value>, StatusCode> {
    let (svc, creds) = load_service_with_creds(&state, &id).await?;
    let service_type = svc.get("type").and_then(|x| x.as_str()).unwrap_or("");
    let base_url = svc
        .get("baseUrl")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();
    let insecure = svc.get("insecure").and_then(|x| x.as_bool());

    match (service_type, action.as_str()) {
        ("cup", "refresh") => {
            let cfg = services::cup::CupConfig { base_url, insecure };
            services::cup::refresh(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("navidrome", "scan") => {
            let cfg = services::navidrome::NavidromeConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::navidrome::start_scan(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("pihole", "pause" | "resume") => {
            let cfg = services::pihole::PiHoleConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            let enabled = action == "resume";
            services::pihole::set_blocking(cfg, enabled)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("jellyfin", "refresh") => {
            let cfg = services::jellyfin::JellyfinConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::jellyfin::refresh_library(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("speedtest", "run") => {
            let cfg = services::speedtest::SpeedtestConfig {
                base_url,
                token: creds.token,
                insecure,
            };
            services::speedtest::run_speedtest(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("myspeed", "run") => {
            let cfg = services::myspeed::MySpeedConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            services::myspeed::run_test(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("myspeed", "pause") => {
            let cfg = services::myspeed::MySpeedConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            services::myspeed::pause(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("myspeed", "resume") => {
            let cfg = services::myspeed::MySpeedConfig {
                base_url,
                password: creds.password,
                insecure,
            };
            services::myspeed::resume(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("wud", "watch") => {
            let cfg = services::wud::WudConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::wud::watch(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("adguard", "pause") => {
            let cfg = services::adguard::AdGuardConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::adguard::pause_protection(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        ("adguard", "resume") => {
            let cfg = services::adguard::AdGuardConfig {
                base_url,
                username: creds.username,
                password: creds.password,
                insecure,
            };
            services::adguard::resume_protection(cfg)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            Ok(Json(serde_json::json!({"ok": true})))
        }
        _ => Err(StatusCode::NOT_IMPLEMENTED),
    }
}

#[derive(Deserialize)]
pub struct HistoryQuery {
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

pub async fn history(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Query(query): Query<HistoryQuery>,
) -> Result<Json<Value>, StatusCode> {
    let store = state.store.clone();
    let idc = id.clone();
    let limit = query.limit.unwrap_or(50);
    let offset = query.offset.unwrap_or(0);
    let samples = tokio::task::spawn_blocking(move || {
        store.get_history_samples(&idc, 7 * 24 * 60 * 60 * 1000, limit, offset)
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(serde_json::json!({ "samples": samples })))
}

pub async fn health(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Json<Value>, StatusCode> {
    let store = state.store.clone();
    let st = tokio::task::spawn_blocking(move || store.get_service_state(&id))
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    match st {
        Some(v) => Ok(Json(v)),
        None => Ok(Json(serde_json::json!({"health": "unknown"}))),
    }
}

pub async fn poll_now(State(state): State<Arc<AppState>>) -> StatusCode {
    if state.poll_trigger.send(()).is_err() {
        return StatusCode::INTERNAL_SERVER_ERROR;
    }
    StatusCode::OK
}

/// Healthcheck público (sem auth) — usado por Docker, load balancers, uptime monitoring.
/// Não vaza informação sensível.
pub async fn health_check() -> Json<Value> {
    Json(serde_json::json!({
        "status": "ok",
        "service": "floria-selfhub",
        "version": env!("CARGO_PKG_VERSION"),
    }))
}

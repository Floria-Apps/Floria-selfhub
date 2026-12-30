use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::Json,
};
use floria_core::{services, storage::Store};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::Arc;

use crate::{pooled_store::PooledSqliteStore, ssrf, AppState};
use floria_core::secrets::ServiceCredentials;

fn read_credentials(state: &AppState, id: &str) -> Result<Option<ServiceCredentials>, StatusCode> {
    state.secrets.get(id).map_err(|error| {
        tracing::error!(service_id = %id, %error, "failed to read service credentials");
        StatusCode::INTERNAL_SERVER_ERROR
    })
}

fn write_credentials(
    state: &AppState,
    id: &str,
    credentials: Option<&ServiceCredentials>,
    operation: &'static str,
) -> Result<(), StatusCode> {
    let result = match credentials {
        Some(credentials) if !credentials.is_empty() => state.secrets.set(id, credentials),
        _ => state.secrets.delete(id),
    };
    result.map_err(|error| {
        tracing::error!(service_id = %id, operation, %error, "failed to update service credentials");
        StatusCode::INTERNAL_SERVER_ERROR
    })
}

fn restore_credentials(state: &AppState, id: &str, previous: Option<&ServiceCredentials>) {
    if let Err(error) = write_credentials(state, id, previous, "rollback") {
        tracing::error!(
            service_id = %id,
            status = %error,
            "failed to roll back service credentials"
        );
    }
}

async fn persist_service(
    store: PooledSqliteStore,
    id: &str,
    service: Value,
) -> Result<(), StatusCode> {
    match tokio::task::spawn_blocking(move || store.upsert_service(&service)).await {
        Ok(Ok(())) => Ok(()),
        Ok(Err(error)) => {
            tracing::error!(service_id = %id, %error, "failed to persist service");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
        Err(error) => {
            tracing::error!(service_id = %id, %error, "service persistence task failed");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

async fn remove_service(store: PooledSqliteStore, id: &str) -> Result<(), StatusCode> {
    let service_id = id.to_string();
    match tokio::task::spawn_blocking(move || store.delete_service(&service_id)).await {
        Ok(Ok(())) => Ok(()),
        Ok(Err(error)) => {
            tracing::error!(service_id = %id, %error, "failed to delete service");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
        Err(error) => {
            tracing::error!(service_id = %id, %error, "service deletion task failed");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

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
    pub alerts_enabled: Option<bool>,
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
    pub alerts_enabled: bool,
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
        alerts_enabled: v
            .get("alertsEnabled")
            .and_then(|x| x.as_bool())
            .unwrap_or(true),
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
        "alertsEnabled": body.alerts_enabled.unwrap_or(true),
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
    let previous_credentials = if creds.is_empty() {
        None
    } else {
        let previous = read_credentials(&state, &id)?;
        write_credentials(&state, &id, Some(&creds), "set")?;
        Some(previous)
    };

    if let Err(error) = persist_service(state.store.clone(), &id, service.clone()).await {
        if let Some(previous) = previous_credentials.as_ref() {
            restore_credentials(&state, &id, previous.as_ref());
        }
        return Err(error);
    }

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
        "alertsEnabled": body.alerts_enabled.unwrap_or(true),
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

    let credentials_changed =
        body.token.is_some() || body.username.is_some() || body.password.is_some();
    let mut previous_credentials = None;
    let mut credentials_mutated = false;
    if credentials_changed {
        let creds = floria_core::secrets::ServiceCredentials {
            token: body.token,
            username: body.username,
            password: body.password,
        };
        let previous = read_credentials(&state, &id)?;
        if creds.is_empty() {
            if previous.is_some() {
                write_credentials(&state, &id, None, "delete")?;
                credentials_mutated = true;
            }
        } else {
            write_credentials(&state, &id, Some(&creds), "set")?;
            credentials_mutated = true;
        }
        previous_credentials = Some(previous);
    }

    if let Err(error) = persist_service(state.store.clone(), &id, service.clone()).await {
        if credentials_mutated {
            if let Some(previous) = previous_credentials.as_ref() {
                restore_credentials(&state, &id, previous.as_ref());
            }
        }
        return Err(error);
    }

    Ok(Json(to_view(&service)))
}

pub async fn delete_service(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    let previous_credentials = read_credentials(&state, &id)?;
    if previous_credentials.is_some() {
        write_credentials(&state, &id, None, "delete")?;
    }

    if let Err(error) = remove_service(state.store.clone(), &id).await {
        if previous_credentials.is_some() {
            restore_credentials(&state, &id, previous_credentials.as_ref());
        }
        return Err(error);
    }
    Ok(StatusCode::NO_CONTENT)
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

#[cfg(test)]
mod tests {
    use super::*;
    use floria_core::secrets::{SecretStore, ServiceCredentials};
    use floria_core::storage::Store;
    use std::collections::HashMap;
    use std::sync::Mutex;

    #[derive(Default)]
    struct TestSecretStore {
        credentials: Mutex<HashMap<String, ServiceCredentials>>,
        fail_delete: bool,
    }

    impl SecretStore for TestSecretStore {
        fn get(&self, id: &str) -> Result<Option<ServiceCredentials>, String> {
            Ok(self.credentials.lock().unwrap().get(id).cloned())
        }

        fn set(&self, id: &str, credentials: &ServiceCredentials) -> Result<(), String> {
            self.credentials
                .lock()
                .unwrap()
                .insert(id.to_string(), credentials.clone());
            Ok(())
        }

        fn delete(&self, id: &str) -> Result<(), String> {
            if self.fail_delete {
                return Err("delete failed".into());
            }
            self.credentials.lock().unwrap().remove(id);
            Ok(())
        }
    }

    fn app_state(fail_secret_delete: bool) -> (Arc<AppState>, Arc<TestSecretStore>) {
        let store = PooledSqliteStore::open(":memory:", 1).expect("store should open");
        let secrets = Arc::new(TestSecretStore {
            fail_delete: fail_secret_delete,
            ..Default::default()
        });
        let (poll_trigger, _poll_receiver) = tokio::sync::mpsc::channel(1);
        let state = Arc::new(AppState {
            store,
            secrets: secrets.clone(),
            admin_password: String::new(),
            poll_interval_secs: 60,
            poll_trigger,
        });
        (state, secrets)
    }

    fn test_service() -> Value {
        serde_json::json!({
            "id": "service-1",
            "type": "gatus",
            "name": "Gatus",
            "baseUrl": "http://localhost:8080",
        })
    }

    #[test]
    fn service_view_defaults_alerts_on_for_legacy_services_and_preserves_opt_out() {
        let mut service = test_service();
        assert!(to_view(&service).alerts_enabled);

        service["alertsEnabled"] = serde_json::json!(false);
        assert!(!to_view(&service).alerts_enabled);
    }

    #[tokio::test]
    async fn delete_reports_secret_failure_without_removing_service() {
        let (state, secrets) = app_state(true);
        state
            .store
            .upsert_service(&test_service())
            .expect("service should save");
        secrets
            .set(
                "service-1",
                &ServiceCredentials {
                    token: Some("secret".into()),
                    ..Default::default()
                },
            )
            .expect("credentials should save");

        let result = delete_service(State(state.clone()), Path("service-1".into())).await;

        assert_eq!(result, Err(StatusCode::INTERNAL_SERVER_ERROR));
        assert_eq!(state.store.list_services().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn delete_removes_service_state_history_and_credentials() {
        let (state, secrets) = app_state(false);
        state
            .store
            .upsert_service(&test_service())
            .expect("service should save");
        state
            .store
            .set_service_state("service-1", "good", None, None)
            .expect("state should save");
        state
            .store
            .append_history_sample("service-1", 1, "good", &[])
            .expect("history should save");
        secrets
            .set(
                "service-1",
                &ServiceCredentials {
                    token: Some("secret".into()),
                    ..Default::default()
                },
            )
            .expect("credentials should save");

        let result = delete_service(State(state.clone()), Path("service-1".into())).await;

        assert_eq!(result, Ok(StatusCode::NO_CONTENT));
        assert!(state.store.list_services().unwrap().is_empty());
        assert!(state
            .store
            .get_service_state("service-1")
            .unwrap()
            .is_none());
        assert!(state
            .store
            .get_history_samples("service-1", i64::MAX, 10, 0)
            .unwrap()
            .is_empty());
        assert!(secrets.get("service-1").unwrap().is_none());
    }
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
    match state.poll_trigger.try_send(()) {
        Ok(()) | Err(tokio::sync::mpsc::error::TrySendError::Full(())) => StatusCode::OK,
        Err(tokio::sync::mpsc::error::TrySendError::Closed(())) => {
            StatusCode::INTERNAL_SERVER_ERROR
        }
    }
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

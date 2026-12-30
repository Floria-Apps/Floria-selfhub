pub mod auth;
pub mod pooled_store;
pub mod routes;
pub mod secrets;
pub mod session_store;
pub mod ssrf;
use auth::login_rate_limiter;

use axum::{
    http::{HeaderName, HeaderValue},
    routing::{get, post},
    Router,
};
use axum_server::tls_rustls::RustlsConfig;
use floria_core::secrets::SecretStore;
use pooled_store::PooledSqliteStore;
use rustls::pki_types::{CertificateDer, PrivateKeyDer};
use rustls::ServerConfig;
use rustls_pemfile::{certs, pkcs8_private_keys};
use session_store::SqliteSessionStore;
use std::fs;
use std::io::BufReader;
use std::sync::Arc;
use std::thread;
use tower_http::services::ServeDir;
use tower_http::set_header::SetResponseHeaderLayer;
use tower_sessions::cookie::SameSite;
use tower_sessions::SessionManagerLayer;

pub struct AppState {
    pub store: PooledSqliteStore,
    pub secrets: Arc<dyn SecretStore>,
    pub admin_password: String,
    pub poll_interval_secs: u64,
    /// Dispara um ciclo de polling imediato no worker de background.
    pub poll_trigger: tokio::sync::mpsc::Sender<()>,
}

/// Worker de polling em thread própria (runtime current-thread), para que as
/// chamadas síncronas do SQLite (rusqlite via r2d2) nunca rodem dentro do runtime
/// tokio principal do servidor. Aceita gatilhos imediatos via canal mpsc.
fn start_poll_worker(
    store: PooledSqliteStore,
    secrets: Arc<dyn SecretStore>,
    interval_secs: u64,
) -> tokio::sync::mpsc::Sender<()> {
    let (trigger_tx, trigger_rx) = tokio::sync::mpsc::channel(1);
    thread::spawn(move || {
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("poll worker runtime");
        runtime.block_on(async move {
            let mut trigger = trigger_rx;
            let mut trigger_open = true;
            let interval = std::time::Duration::from_secs(interval_secs);
            loop {
                tokio::select! {
                    _ = tokio::time::sleep(interval) => {}
                    immediate = trigger.recv(), if trigger_open => {
                        if immediate.is_none() {
                            // Keep periodic polling without spinning after the sender is dropped.
                            tracing::warn!("poll trigger channel closed; continuing on interval only");
                            trigger_open = false;
                            continue;
                        }
                    }
                }
                if let Err(error) = floria_core::polling::tick(&store, &*secrets).await {
                    tracing::warn!("polling tick failed: {error}");
                }
            }
        });
    });
    trigger_tx
}

pub async fn run() -> Result<(), String> {
    let data_dir = std::env::var("SELFHUB_DATA_DIR")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| std::path::PathBuf::from("./data"));
    std::fs::create_dir_all(&data_dir).map_err(|e| format!("could not create data dir: {e}"))?;

    let store = PooledSqliteStore::open(data_dir.join("selfhub.sqlite3"), 10)
        .map_err(|e| format!("could not open database: {e}"))?;

    let admin_password = std::env::var("SELFHUB_ADMIN_PASSWORD").unwrap_or_else(|_| {
        tracing::warn!("SELFHUB_ADMIN_PASSWORD not set; using default 'admin' (insecure)");
        "admin".to_string()
    });

    // Em produção, recusa subir com a senha padrão 'admin' a menos que o operador
    // opte explicitamente por `SELFHUB_ALLOW_INSECURE_DEFAULT=1` (dev/teste).
    if admin_password == "admin"
        && !matches!(
            std::env::var("SELFHUB_ALLOW_INSECURE_DEFAULT").as_deref(),
            Ok("1") | Ok("true") | Ok("TRUE") | Ok("yes") | Ok("YES")
        )
    {
        return Err(
            "SELFHUB_ADMIN_PASSWORD is set to the insecure default 'admin'. \
             Set a strong password or SELFHUB_ALLOW_INSECURE_DEFAULT=1 to override."
                .into(),
        );
    }

    // Segredos: arquivo criptografado se SELFHUB_SECRETS_KEY estiver set,
    // senão fallback para env/arquivo JSON (somente leitura em runtime).
    let secrets = secrets::server_secret_store(&data_dir);

    // Session store ainda usa o SqliteStore original (compatibilidade tower-sessions)
    let legacy_store = floria_core::storage::SqliteStore::open(data_dir.join("selfhub.sqlite3"))
        .map_err(|e| format!("could not open database for sessions: {e}"))?;
    let session_store = SqliteSessionStore::new(legacy_store);

    // Carrega TLS se configurado (SELFHUB_TLS_CERT e SELFHUB_TLS_KEY)
    let tls_config = load_tls_config()?;
    let tls_enabled = tls_config.is_some();

    let session_layer = SessionManagerLayer::new(session_store)
        .with_name("selfhub.sid")
        .with_http_only(true)
        .with_same_site(SameSite::Strict)
        // Atrás de proxy TLS o app vê HTTP; permita forçar via env.
        .with_secure(tls_enabled || env_flag("SELFHUB_COOKIE_SECURE"));

    let poll_interval_secs = std::env::var("SELFHUB_POLL_INTERVAL")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(60);
    let poll_trigger = start_poll_worker(store.clone(), secrets.clone(), poll_interval_secs);

    let state = Arc::new(AppState {
        store,
        secrets,
        admin_password: admin_password.clone(),
        poll_interval_secs,
        poll_trigger,
    });

    // Startup validations & logging
    if admin_password == "admin" {
        tracing::warn!("SECURITY: SELFHUB_ADMIN_PASSWORD is default 'admin' — set a strong password in production");
    }
    if std::env::var("SELFHUB_SECRETS_KEY").is_ok() {
        tracing::info!("Encrypted secret store enabled (SELFHUB_SECRETS_KEY set)");
    } else {
        tracing::info!("Using env/file secret store (read-only at runtime); set SELFHUB_SECRETS_KEY to enable encrypted secrets");
    }
    tracing::info!(
        "Config: bind={}, poll_interval={}s, db_pool=10, tls={}",
        std::env::var("SELFHUB_BIND").unwrap_or_else(|_| "0.0.0.0:8080".to_string()),
        poll_interval_secs,
        if tls_enabled { "on" } else { "off" }
    );

    // Rotas públicas (sem auth): login, logout, me, health
    let public_routes = Router::new()
        .route("/health", get(routes::health_check))
        .route(
            "/api/auth/login",
            post(auth::login).layer(login_rate_limiter()),
        )
        .route("/api/auth/logout", post(auth::logout))
        .route("/api/auth/me", get(auth::me));

    // Rotas protegidas (com auth): services, snapshot, history, poll
    let protected_routes = Router::new()
        .route(
            "/api/services",
            get(routes::list_services).post(routes::create_service),
        )
        .route(
            "/api/services/{id}",
            get(routes::get_service)
                .put(routes::update_service)
                .delete(routes::delete_service),
        )
        .route("/api/services/{id}/snapshot", get(routes::snapshot))
        .route(
            "/api/services/{id}/actions/{action}",
            post(routes::run_action),
        )
        .route("/api/services/{id}/history", get(routes::history))
        .route("/api/services/{id}/health", get(routes::health))
        .route("/api/poll", post(routes::poll_now))
        .layer(axum::middleware::from_fn_with_state(
            state.clone(),
            auth::require_auth,
        ));

    // Cabeçalhos de segurança aplicados a todas as respostas. A CSP permite
    // apenas recursos do próprio host, ícones remotos (https) e a API de
    // releases do GitHub usada pela checagem de atualização.
    const CSP: &str = "default-src 'self'; \
        img-src 'self' data: https:; \
        style-src 'self' 'unsafe-inline'; \
        script-src 'self'; \
        connect-src 'self' https://api.github.com; \
        font-src 'self' data:; \
        object-src 'none'; \
        base-uri 'self'; \
        frame-ancestors 'none'; \
        form-action 'self'";

    // O fallback (arquivos estáticos) precisa ser registrado ANTES das layers
    // de cabeçalhos, senão o ServeDir responde fora delas.
    let mut app = public_routes
        .merge(protected_routes)
        .layer(session_layer)
        .with_state(state.clone())
        .fallback_service(
            ServeDir::new(
                std::env::var("SELFHUB_STATIC_DIR").unwrap_or_else(|_| "./dist".to_string()),
            )
            .append_index_html_on_directories(true),
        )
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("content-security-policy"),
            HeaderValue::from_static(CSP),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("x-content-type-options"),
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("x-frame-options"),
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("referrer-policy"),
            HeaderValue::from_static("no-referrer"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("permissions-policy"),
            HeaderValue::from_static(
                "geolocation=(), microphone=(), camera=(), payment=(), usb=()",
            ),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("cross-origin-opener-policy"),
            HeaderValue::from_static("same-origin"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("cross-origin-resource-policy"),
            HeaderValue::from_static("same-origin"),
        ));

    // HSTS só faz sentido quando o navegador enxerga HTTPS (TLS direto ou
    // terminado por um proxy configurado com cookie Secure).
    if tls_enabled || env_flag("SELFHUB_COOKIE_SECURE") {
        app = app.layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("strict-transport-security"),
            HeaderValue::from_static("max-age=31536000"),
        ));
    }

    let bind = std::env::var("SELFHUB_BIND").unwrap_or_else(|_| "0.0.0.0:8080".to_string());
    let addr: std::net::SocketAddr = bind
        .parse()
        .map_err(|e| format!("invalid SELFHUB_BIND '{bind}': {e}"))?;
    tracing::info!("Floria SelfHub server listening on {addr}");

    let handle = axum_server::Handle::new();
    let graceful = handle.clone();
    tokio::spawn(async move {
        tokio::signal::ctrl_c().await.ok();
        graceful.graceful_shutdown(None);
    });

    if let Some(tls_config) = tls_config {
        // HTTPS com rustls via axum_server
        let rustls_config = RustlsConfig::from_config(Arc::new(tls_config));
        axum_server::bind_rustls(addr, rustls_config)
            .handle(handle)
            .serve(app.into_make_service_with_connect_info::<std::net::SocketAddr>())
            .await
            .map_err(|e| format!("server error: {e}"))?;
    } else {
        // HTTP plano
        axum_server::bind(addr)
            .handle(handle)
            .serve(app.into_make_service_with_connect_info::<std::net::SocketAddr>())
            .await
            .map_err(|e| format!("server error: {e}"))?;
    }
    Ok(())
}

/// Interpreta uma variável de ambiente como booleano (`1`, `true`, `yes`, `on`).
pub(crate) fn env_flag(name: &str) -> bool {
    matches!(
        std::env::var(name).as_deref(),
        Ok("1" | "true" | "TRUE" | "yes" | "YES" | "on" | "ON")
    )
}

/// Carrega configuração TLS a partir de arquivos PEM.
/// Retorna None se SELFHUB_TLS_CERT ou SELFHUB_TLS_KEY não estiverem setados.
fn load_tls_config() -> Result<Option<ServerConfig>, String> {
    let cert_path = match std::env::var("SELFHUB_TLS_CERT") {
        Ok(p) => p,
        Err(_) => return Ok(None),
    };
    let key_path = match std::env::var("SELFHUB_TLS_KEY") {
        Ok(p) => p,
        Err(_) => return Err("SELFHUB_TLS_KEY must be set when SELFHUB_TLS_CERT is set".into()),
    };

    // Lê certificado
    let cert_file = fs::File::open(&cert_path)
        .map_err(|e| format!("could not open TLS cert file {}: {e}", cert_path))?;
    let mut cert_reader = BufReader::new(cert_file);
    let cert_chain_raw: Vec<Vec<u8>> =
        certs(&mut cert_reader).map_err(|e| format!("failed to parse TLS cert: {e}"))?;
    if cert_chain_raw.is_empty() {
        return Err("TLS cert file contains no certificates".into());
    }
    let cert_chain: Vec<CertificateDer<'static>> = cert_chain_raw
        .into_iter()
        .map(CertificateDer::from)
        .collect();

    // Lê chave privada (PKCS#8)
    let key_file = fs::File::open(&key_path)
        .map_err(|e| format!("could not open TLS key file {}: {e}", key_path))?;
    let mut key_reader = BufReader::new(key_file);
    let mut keys_raw: Vec<Vec<u8>> =
        pkcs8_private_keys(&mut key_reader).map_err(|e| format!("failed to parse TLS key: {e}"))?;
    if keys_raw.is_empty() {
        return Err("TLS key file contains no PKCS#8 private keys".into());
    }
    let private_key = PrivateKeyDer::Pkcs8(keys_raw.remove(0).into());

    let mut config = ServerConfig::builder()
        .with_no_client_auth()
        .with_single_cert(cert_chain, private_key)
        .map_err(|e| format!("failed to build TLS config: {e}"))?;

    // Habilita ALPN para HTTP/2
    config.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];

    tracing::info!("TLS enabled: cert={}, key={}", cert_path, key_path);
    Ok(Some(config))
}

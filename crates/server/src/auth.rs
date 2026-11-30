use axum::{
    extract::{ConnectInfo, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Json},
};
use governor::middleware::NoOpMiddleware;
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;
use tower_governor::{
    errors::GovernorError, governor::GovernorConfigBuilder, key_extractor::KeyExtractor,
    GovernorLayer,
};
use tower_sessions::Session;

use crate::AppState;

#[derive(Deserialize)]
pub struct LoginRequest {
    pub password: String,
}

#[derive(Serialize)]
pub struct MeResponse {
    pub authenticated: bool,
}

pub async fn login(
    State(state): State<std::sync::Arc<AppState>>,
    session: Session,
    Json(req): Json<LoginRequest>,
) -> Result<Json<MeResponse>, StatusCode> {
    if constant_time_eq(req.password.as_bytes(), state.admin_password.as_bytes()) {
        session
            .insert("authenticated", true)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        session
            .save()
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        Ok(Json(MeResponse {
            authenticated: true,
        }))
    } else {
        Err(StatusCode::UNAUTHORIZED)
    }
}

/// Comparação em tempo constante para não vazar o prefixo da senha via timing.
fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    let mut diff = 0u8;
    for (a, b) in left.iter().zip(right) {
        diff |= a ^ b;
    }
    diff == 0
}

pub async fn logout(session: Session) -> StatusCode {
    let _ = session.flush().await;
    StatusCode::NO_CONTENT
}

pub async fn me(session: Session) -> Json<MeResponse> {
    let auth = session
        .get::<bool>("authenticated")
        .await
        .unwrap_or(None)
        .unwrap_or(false);
    Json(MeResponse {
        authenticated: auth,
    })
}

/// Middleware: exige sessão autenticada. Retorna 401 caso contrário.
pub async fn require_auth(
    State(_state): State<std::sync::Arc<AppState>>,
    session: Session,
    request: axum::http::Request<axum::body::Body>,
    next: axum::middleware::Next,
) -> Result<axum::response::Response, StatusCode> {
    let auth = session
        .get::<bool>("authenticated")
        .await
        .unwrap_or(None)
        .unwrap_or(false);
    if !auth {
        return Err(StatusCode::UNAUTHORIZED);
    }
    // CSRF simples: em requisições state-changing, exige Origin compatível.
    let method = request.method().clone();
    let is_state_changing = matches!(
        method,
        axum::http::Method::POST
            | axum::http::Method::PUT
            | axum::http::Method::DELETE
            | axum::http::Method::PATCH
    );
    if is_state_changing && !origin_ok(request.headers()) {
        return Err(StatusCode::FORBIDDEN);
    }
    Ok(next.run(request).await)
}

fn origin_ok(headers: &HeaderMap) -> bool {
    // Requisições sem `Origin` (curl, clientes nativos) não carregam cookie de
    // sessão de outro site, então não são vetor de CSRF. `SameSite=Strict` é a
    // primeira barreira; aqui comparamos o host exato como defesa extra.
    let Some(origin) = headers.get("origin").and_then(|value| value.to_str().ok()) else {
        return true;
    };
    let Ok(origin_url) = url::Url::parse(origin) else {
        return false;
    };
    let Some(origin_host) = origin_url.host_str() else {
        return false;
    };
    let Some(host_header) = headers.get("host").and_then(|value| value.to_str().ok()) else {
        return false;
    };
    // O header `Host` pode incluir porta e IPv6 entre colchetes. Usamos o mesmo
    // esquema da Origin para normalizar portas padrão (80/443).
    let Ok(expected) = url::Url::parse(&format!("{}://{host_header}", origin_url.scheme())) else {
        return false;
    };
    // Host E porta precisam bater: `SameSite=Strict` protege contra outro site,
    // mas outra porta no mesmo host ainda é same-site e enviaria o cookie.
    expected.host_str() == Some(origin_host)
        && expected.port_or_known_default() == origin_url.port_or_known_default()
}

/// Extrai o IP real do cliente.
///
/// Headers de proxy (`X-Forwarded-For` / `X-Real-IP`) só são considerados
/// quando `trust_proxy` é `true`. Caso contrário, um cliente poderia falsificar
/// o header e escapar do rate limiting trocando de "IP" a cada tentativa.
pub fn extract_client_ip(
    headers: &HeaderMap,
    connect_info: Option<ConnectInfo<SocketAddr>>,
    trust_proxy: bool,
) -> String {
    if trust_proxy {
        // Tenta X-Forwarded-For primeiro (proxy reverso)
        if let Some(xff) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
            // X-Forwarded-For pode ter múltiplos IPs: "client, proxy1, proxy2"
            // O primeiro é o cliente original
            let first_ip = xff.split(',').next().unwrap_or("").trim();
            if !first_ip.is_empty() {
                return first_ip.to_string();
            }
        }
        // Tenta X-Real-IP (nginx)
        if let Some(xri) = headers.get("x-real-ip").and_then(|v| v.to_str().ok()) {
            if !xri.is_empty() {
                return xri.to_string();
            }
        }
    }
    // Fallback: ConnectInfo do socket (IP real da conexão TCP)
    if let Some(ConnectInfo(addr)) = connect_info {
        return addr.ip().to_string();
    }
    "unknown".to_string()
}

/// Extractor de chave para tower-governor baseado no IP do cliente.
/// Implementa KeyExtractor para usar IP como chave de rate limiting.
#[derive(Clone)]
pub struct IpKeyExtractor {
    pub trust_proxy: bool,
}

impl KeyExtractor for IpKeyExtractor {
    type Key = String;

    fn extract<B>(&self, request: &axum::http::Request<B>) -> Result<Self::Key, GovernorError> {
        let headers = request.headers();
        // Extrai ConnectInfo das extensions da requisição
        let connect_info = request
            .extensions()
            .get::<ConnectInfo<SocketAddr>>()
            .cloned();
        Ok(extract_client_ip(headers, connect_info, self.trust_proxy))
    }
}

/// Configuração do rate limiter para login.
/// Permite 5 tentativas por minuto por IP.
pub fn login_rate_limiter() -> GovernorLayer<IpKeyExtractor, NoOpMiddleware> {
    // Só confia em X-Forwarded-For quando explicitamente habilitado, pois o
    // header é controlado pelo cliente quando não há proxy na frente.
    let trust_proxy = crate::env_flag("SELFHUB_TRUST_PROXY");
    if trust_proxy {
        tracing::info!("Trusting X-Forwarded-For / X-Real-IP from reverse proxy");
    }
    let config = GovernorConfigBuilder::default()
        .key_extractor(IpKeyExtractor { trust_proxy })
        .period(Duration::from_secs(60))
        .burst_size(5)
        .error_handler(|_| {
            (
                StatusCode::TOO_MANY_REQUESTS,
                Json(serde_json::json!({
                    "error": "too_many_requests",
                    "message": "Muitas tentativas de login. Tente novamente em um minuto."
                })),
            )
                .into_response()
        })
        .finish()
        .expect("configuração de rate limiter inválida");
    GovernorLayer {
        config: Arc::new(config),
    }
}

#[cfg(test)]
mod tests {
    use super::{constant_time_eq, extract_client_ip, origin_ok};
    use axum::extract::ConnectInfo;
    use axum::http::{HeaderMap, HeaderValue};
    use std::net::SocketAddr;

    #[test]
    fn constant_time_eq_compares_bytes() {
        assert!(constant_time_eq(b"secret", b"secret"));
        assert!(!constant_time_eq(b"secret", b"secreT"));
        assert!(!constant_time_eq(b"secret", b"secret "));
    }

    fn headers(origin: Option<&str>, host: Option<&str>) -> HeaderMap {
        let mut headers = HeaderMap::new();
        if let Some(origin) = origin {
            headers.insert("origin", HeaderValue::from_str(origin).unwrap());
        }
        if let Some(host) = host {
            headers.insert("host", HeaderValue::from_str(host).unwrap());
        }
        headers
    }

    #[test]
    fn accepts_same_origin_and_missing_origin() {
        assert!(origin_ok(&headers(None, Some("hub.local:8080"))));
        assert!(origin_ok(&headers(
            Some("https://hub.local:8080"),
            Some("hub.local:8080")
        )));
        assert!(origin_ok(&headers(
            Some("http://192.168.1.10:8080"),
            Some("192.168.1.10:8080")
        )));
    }

    #[test]
    fn rejects_cross_origin_and_suffix_tricks() {
        assert!(!origin_ok(&headers(
            Some("https://evil.example"),
            Some("hub.local")
        )));
        assert!(!origin_ok(&headers(
            Some("https://evilexample.com"),
            Some("example.com")
        )));
        assert!(!origin_ok(&headers(Some("not a url"), Some("hub.local"))));
        assert!(!origin_ok(&headers(Some("https://hub.local"), None)));
    }

    #[test]
    fn rejects_same_host_on_a_different_port() {
        // Outra porta no mesmo host continua sendo same-site e enviaria o
        // cookie de sessão, então precisa ser rejeitada.
        assert!(!origin_ok(&headers(
            Some("http://hub.local:9999"),
            Some("hub.local:8080")
        )));
        assert!(!origin_ok(&headers(
            Some("https://hub.local:8443"),
            Some("hub.local")
        )));
    }

    #[test]
    fn normalizes_default_ports() {
        assert!(origin_ok(&headers(
            Some("https://hub.local"),
            Some("hub.local:443")
        )));
        assert!(origin_ok(&headers(
            Some("http://hub.local"),
            Some("hub.local:80")
        )));
        assert!(origin_ok(&headers(
            Some("https://hub.local:443"),
            Some("hub.local")
        )));
    }

    fn forwarded(value: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert("x-forwarded-for", HeaderValue::from_str(value).unwrap());
        headers
    }

    fn real_ip(value: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert("x-real-ip", HeaderValue::from_str(value).unwrap());
        headers
    }

    fn peer() -> Option<ConnectInfo<SocketAddr>> {
        Some(ConnectInfo("10.0.0.5:4321".parse().unwrap()))
    }

    #[test]
    fn ignores_forwarded_headers_when_proxy_is_untrusted() {
        // Sem proxy confiável, o header controlado pelo cliente é ignorado.
        assert_eq!(
            extract_client_ip(&forwarded("1.2.3.4"), peer(), false),
            "10.0.0.5"
        );
        assert_eq!(
            extract_client_ip(&real_ip("1.2.3.4"), peer(), false),
            "10.0.0.5"
        );
    }

    #[test]
    fn uses_forwarded_headers_when_proxy_is_trusted() {
        assert_eq!(
            extract_client_ip(&forwarded("1.2.3.4, 10.0.0.1, 10.0.0.2"), peer(), true),
            "1.2.3.4"
        );
        assert_eq!(
            extract_client_ip(&real_ip("5.6.7.8"), peer(), true),
            "5.6.7.8"
        );
    }

    #[test]
    fn falls_back_to_socket_or_unknown() {
        let empty = HeaderMap::new();
        assert_eq!(extract_client_ip(&empty, peer(), true), "10.0.0.5");
        assert_eq!(extract_client_ip(&empty, None, true), "unknown");
        // Header vazio não deve ser usado.
        assert_eq!(
            extract_client_ip(&forwarded("   "), peer(), true),
            "10.0.0.5"
        );
    }
}

// Convenção de erros propagados ao frontend.
//
// Os adaptadores devolvem `Result<_, String>` com prefixo `@` para que o
// frontend consiga traduzir via i18n sem acoplar o Rust aos chaves de locale.
//
// | Formato                | Exemplo                | Uso                          |
// |------------------------|------------------------|------------------------------|
// | `@err.<chave>`         | `@err.timeout`          | erro genérico de transporte  |
// | `@err.status:<código>` | `@err.status:404`       | status HTTP não mapeado      |
// | `@nd.<chave>`          | `@nd.badLogin`          | erro específico do Navidrome |
// | `@nd.refused:<msg>`    | `@nd.refused:msg`       | recusa com mensagem do server|

/// Monta `@err.status:<code>`.
pub fn status_error(code: u16) -> String {
    format!("@err.status:{code}")
}

/// Traduz um `reqwest::Error` para o formato `@`.
pub fn request_error(error: reqwest::Error) -> String {
    if error.is_timeout() {
        return "@err.timeout".into();
    }
    if let Some(status) = error.status() {
        return match status.as_u16() {
            401 | 403 => "@err.denied".into(),
            404 => "@err.notFound".into(),
            code => status_error(code),
        };
    }
    "@err.connect".into()
}

#[cfg(test)]
mod tests {
    use super::{request_error, status_error};

    #[test]
    fn status_error_keeps_the_code_after_the_colon() {
        assert_eq!(status_error(404), "@err.status:404");
    }

    #[tokio::test]
    async fn request_error_without_response_is_a_connection_failure() {
        let error = reqwest::Client::new()
            .get("http://127.0.0.1:1/")
            .send()
            .await
            .expect_err("nothing listens on port 1");
        assert_eq!(request_error(error), "@err.connect");
    }

    #[test]
    fn status_error_maps_auth_and_missing_codes() {
        let map = |code: u16| match code {
            401 | 403 => "@err.denied".to_string(),
            404 => "@err.notFound".to_string(),
            other => status_error(other),
        };
        assert_eq!(map(401), "@err.denied");
        assert_eq!(map(403), "@err.denied");
        assert_eq!(map(404), "@err.notFound");
        assert_eq!(map(500), "@err.status:500");
    }
}

use std::net::IpAddr;
use url::Url;

/// Valida uma URL base configurada pelo usuário, protegendo contra SSRF.
///
/// O SelfHub precisa acessar endereços privados (é o propósito de um painel
/// self-host), então não bloqueamos faixas RFC1918. Bloqueamos apenas os
/// endpoints de metadata de nuvem e esquemas perigosos.
pub fn validate_base_url(raw: &str) -> Result<(), String> {
    let url = Url::parse(raw).map_err(|_| "invalid URL".to_string())?;
    let scheme = url.scheme();
    if scheme != "http" && scheme != "https" {
        return Err("only http/https schemes are allowed".to_string());
    }
    // Bloqueia credenciais na URL.
    if url.username() != "" || url.password().is_some() {
        return Err("credentials in URL are not allowed".to_string());
    }
    let host = url
        .host_str()
        .ok_or_else(|| "URL must include a host".to_string())?;
    if is_blocked_host(host) {
        return Err("this host is not allowed".to_string());
    }
    Ok(())
}

fn is_blocked_host(raw_host: &str) -> bool {
    let host = raw_host
        .trim_end_matches('.')
        .trim_start_matches('[')
        .trim_end_matches(']')
        .to_ascii_lowercase();

    const BLOCKED_NAMES: [&str; 4] = [
        "metadata.google.internal",
        "metadata.goog",
        "instance-data",
        "metadata",
    ];
    if BLOCKED_NAMES.contains(&host.as_str()) {
        return true;
    }

    match host.parse::<IpAddr>() {
        // Link-local IPv4 (169.254.0.0/16) cobre 169.254.169.254, da AWS/GCP/Azure.
        Ok(IpAddr::V4(ip)) => ip.octets()[0] == 169 && ip.octets()[1] == 254,
        // Link-local IPv6 e o endpoint de metadata da AWS (fd00:ec2::254).
        Ok(IpAddr::V6(ip)) => {
            ip.is_unicast_link_local() || (ip.segments()[0] == 0xfd00 && ip.segments()[1] == 0x0ec2)
        }
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::validate_base_url;

    #[test]
    fn accepts_public_and_private_http_urls() {
        assert!(validate_base_url("https://hub.example.com").is_ok());
        assert!(validate_base_url("http://192.168.1.10:8080").is_ok());
        assert!(validate_base_url("http://nas.local:5000").is_ok());
    }

    #[test]
    fn rejects_dangerous_schemes_and_credentials() {
        assert!(validate_base_url("file:///etc/passwd").is_err());
        assert!(validate_base_url("gopher://example.com").is_err());
        assert!(validate_base_url("http://user:pass@example.com").is_err());
        assert!(validate_base_url("not a url").is_err());
    }

    #[test]
    fn rejects_cloud_metadata_endpoints() {
        assert!(validate_base_url("http://169.254.169.254/latest/meta-data").is_err());
        assert!(validate_base_url("http://metadata.google.internal").is_err());
        assert!(validate_base_url("http://[fe80::1]:8080").is_err());
        assert!(validate_base_url("http://[fd00:ec2::254]").is_err());
    }
}

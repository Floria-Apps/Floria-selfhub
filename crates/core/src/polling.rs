//! Polling em background, executado pelo consumidor (Tauri ou servidor).
//!
//! O `core` expõe `tick()` (função async) e o consumidor o agenda.

use crate::models::ServiceConfig;
use crate::secrets::SecretStore;
use crate::services::{
    adguard, arr, cup, gatus, immich, jellyfin, jellyseerr, kuma, multiscrobbler, myspeed,
    navidrome, pihole, qbittorrent, speedtest, wud,
};
use crate::storage::Store;
use serde_json::{json, Value};
use std::time::{SystemTime, UNIX_EPOCH};

/// Intervalo mínimo entre amostras do mesmo serviço (5 minutos), espelhando
/// `HISTORY_SAMPLE_INTERVAL` do frontend.
pub const HISTORY_SAMPLE_INTERVAL_MS: i64 = 5 * 60 * 1000;

/// Retenção padrão de histórico (7 dias).
pub const DEFAULT_RETENTION_MS: i64 = 7 * 24 * 60 * 60 * 1000;

/// Executa um ciclo de polling: lê serviços do storage, coleta snapshot dos
/// serviços suportados e persiste estado + histórico.
pub async fn tick(store: &dyn Store, secrets: &dyn SecretStore) -> Result<(), String> {
    let services = store.list_services().map_err(|e| e.to_string())?;
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let now_ms = (now as i64) * 1000;

    for service in services {
        let Ok(config) = serde_json::from_value::<ServiceConfig>(service.clone()) else {
            continue;
        };
        if config.is_paused() {
            continue;
        }

        // Verifica intervalo de polling
        let last_poll_key = format!("last_poll:{}", config.id);
        let last_poll_at: u64 = store
            .get(&last_poll_key)
            .map_err(|e| e.to_string())?
            .and_then(|v| v.parse().ok())
            .unwrap_or(0);

        if now.saturating_sub(last_poll_at) < config.poll_interval() {
            continue;
        }

        let snapshot = match config.service_type.as_str() {
            "navidrome" => poll_navidrome(secrets, &config).await,
            "pihole" => poll_pihole(secrets, &config).await,
            "jellyfin" => poll_jellyfin(secrets, &config).await,
            "gatus" => poll_gatus(&config).await,
            "kuma" => poll_kuma(&config).await,
            "sonarr" | "radarr" | "lidarr" | "readarr" | "prowlarr" | "bazarr" => {
                poll_arr(secrets, &config).await
            }
            "speedtest" => poll_speedtest(secrets, &config).await,
            "myspeed" => poll_myspeed(secrets, &config).await,
            "immich" => poll_immich(secrets, &config).await,
            "jellyseerr" => poll_jellyseerr(secrets, &config).await,
            "qbittorrent" => poll_qbittorrent(secrets, &config).await,
            "wud" => poll_wud(secrets, &config).await,
            "multi-scrobbler" => poll_multiscrobbler(secrets, &config).await,
            "adguard" => poll_adguard(secrets, &config).await,
            "cup" => poll_cup(&config).await,
            _ => Ok(None),
        };

        match snapshot {
            Ok(Some(snapshot)) => {
                persist_snapshot(store, &config, &snapshot, now_ms)?;
                let _ = store.set(&last_poll_key, &now.to_string());
            }
            Ok(None) => {}
            Err(error) => {
                let _ = store.set_service_state(&config.id, "bad", Some(&error));
                record_history(store, &config.id, now_ms, "bad", &[]);
            }
        }
    }
    Ok(())
}

/// Persiste o snapshot, o estado e uma amostra de histórico (com throttle).
fn persist_snapshot(
    store: &dyn Store,
    config: &ServiceConfig,
    snapshot: &Value,
    now_ms: i64,
) -> Result<(), String> {
    store
        .set(&format!("snapshot:{}", config.id), &snapshot.to_string())
        .map_err(|e| e.to_string())?;
    store
        .set_service_state(&config.id, "ok", None)
        .map_err(|e| e.to_string())?;

    let health = snapshot
        .get("health")
        .and_then(Value::as_str)
        .unwrap_or("ok");
    let stats = snapshot
        .get("stats")
        .and_then(Value::as_array)
        .map(|stats| history_stats(stats))
        .unwrap_or_default();
    record_history(store, &config.id, now_ms, health, &stats);
    Ok(())
}

/// Grava uma amostra de histórico no máximo a cada `HISTORY_SAMPLE_INTERVAL_MS`.
fn record_history(store: &dyn Store, service_id: &str, now_ms: i64, health: &str, stats: &[Value]) {
    let key = format!("last_history:{service_id}");
    let last_at = store
        .get(&key)
        .ok()
        .flatten()
        .and_then(|value| value.parse::<i64>().ok())
        .unwrap_or(0);
    if now_ms - last_at < HISTORY_SAMPLE_INTERVAL_MS {
        return;
    }
    if store
        .append_history_sample(service_id, now_ms, health, stats)
        .is_ok()
    {
        let _ = store.set(&key, &now_ms.to_string());
    }
}

/// Converte as stats do snapshot (`{label, value}` com valor formatado) para o
/// formato numérico do histórico, ignorando valores não numéricos (versões,
/// estados, `-`, valores com sufixo `K`/`M`).
fn history_stats(stats: &[Value]) -> Vec<Value> {
    stats
        .iter()
        .enumerate()
        .filter_map(|(index, stat)| {
            let label = stat.get("label")?.as_str()?;
            let raw = stat.get("value")?.as_str()?;
            let (value, unit) = parse_stat_value(raw)?;
            Some(json!({
                "index": index,
                "label": label,
                "value": value,
                "unit": unit,
            }))
        })
        .collect()
}

/// Espelha `parseStatValue` do frontend: aceita números com `%`, `ms` ou
/// `Mbps` no final. Separadores de milhar/decimal são normalizados.
fn parse_stat_value(raw: &str) -> Option<(f64, String)> {
    let text = raw.trim();
    let lower = text.to_ascii_lowercase();
    let (number, unit) = if let Some(head) = lower.strip_suffix("mbps") {
        (text[..head.len()].trim_end(), "Mbps")
    } else if let Some(head) = lower.strip_suffix("ms") {
        (text[..head.len()].trim_end(), "ms")
    } else if let Some(head) = text.strip_suffix('%') {
        (head.trim_end(), "%")
    } else {
        (text, "")
    };

    let mut chars = number.chars();
    let first = chars.next()?;
    if first.is_ascii_digit() {
        // Primeiro caractere já é um dígito.
    } else if first == '+' || first == '-' {
        if !chars.next()?.is_ascii_digit() {
            return None;
        }
    } else {
        return None;
    }
    if !chars.all(|c| c.is_ascii_digit() || matches!(c, '.' | ',' | ' ' | '\u{a0}' | '\u{202f}')) {
        return None;
    }

    let normalized = normalize_number(number);
    normalized
        .parse::<f64>()
        .ok()
        .map(|value| (value, unit.into()))
}

fn normalize_number(number: &str) -> String {
    let cleaned: String = number
        .chars()
        .filter(|c| !matches!(c, ' ' | '\u{a0}' | '\u{202f}'))
        .collect();
    match (cleaned.rfind('.'), cleaned.rfind(',')) {
        (Some(dot), Some(comma)) => {
            if dot > comma {
                // Decimal no ponto; vírgula é separador de milhar.
                cleaned.replace(',', "")
            } else {
                // Decimal na vírgula; ponto é separador de milhar.
                cleaned.replace('.', "").replace(',', ".")
            }
        }
        (None, Some(_)) => cleaned.replace(',', "."),
        _ => cleaned,
    }
}

async fn poll_navidrome(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = navidrome::NavidromeConfig {
        base_url: config.base_url.clone(),
        username: creds.username,
        password: creds.password,
        insecure: config.insecure,
    };
    let snapshot = navidrome::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_pihole(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = pihole::PiHoleConfig {
        base_url: config.base_url.clone(),
        password: creds.password,
        insecure: config.insecure,
    };
    let snapshot = pihole::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_jellyfin(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = jellyfin::JellyfinConfig {
        base_url: config.base_url.clone(),
        token: creds.token,
        insecure: config.insecure,
    };
    let snapshot = jellyfin::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_gatus(config: &ServiceConfig) -> Result<Option<Value>, String> {
    let cfg = gatus::GatusConfig {
        base_url: config.base_url.clone(),
        insecure: config.insecure,
    };
    let snapshot = gatus::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_kuma(config: &ServiceConfig) -> Result<Option<Value>, String> {
    let cfg = kuma::KumaConfig {
        base_url: config.base_url.clone(),
        slug: config.slug.clone().unwrap_or_default(),
        insecure: config.insecure,
    };
    let snapshot = kuma::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_arr(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = arr::ArrConfig {
        base_url: config.base_url.clone(),
        token: creds.token,
        insecure: config.insecure,
    };
    let snapshot = arr::snapshot(cfg, &config.service_type).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_speedtest(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = speedtest::SpeedtestConfig {
        base_url: config.base_url.clone(),
        token: creds.token,
        insecure: config.insecure,
    };
    let snapshot = speedtest::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_wud(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = wud::WudConfig {
        base_url: config.base_url.clone(),
        username: creds.username,
        password: creds.password,
        insecure: config.insecure,
    };
    let snapshot = wud::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_qbittorrent(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = qbittorrent::QbittorrentConfig {
        base_url: config.base_url.clone(),
        username: creds.username,
        password: creds.password,
        insecure: config.insecure,
    };
    let snapshot = qbittorrent::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_jellyseerr(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = jellyseerr::JellyseerrConfig {
        base_url: config.base_url.clone(),
        token: creds.token,
        insecure: config.insecure,
    };
    let snapshot = jellyseerr::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_immich(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = immich::ImmichConfig {
        base_url: config.base_url.clone(),
        token: creds.token,
        insecure: config.insecure,
    };
    let snapshot = immich::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_myspeed(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = myspeed::MySpeedConfig {
        base_url: config.base_url.clone(),
        password: creds.password,
        insecure: config.insecure,
    };
    let snapshot = myspeed::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_multiscrobbler(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = multiscrobbler::MultiScrobblerConfig {
        base_url: config.base_url.clone(),
        token: creds.token,
        insecure: config.insecure,
    };
    let snapshot = multiscrobbler::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_adguard(
    secrets: &dyn SecretStore,
    config: &ServiceConfig,
) -> Result<Option<Value>, String> {
    let creds = secrets.get(&config.id)?.unwrap_or_default();
    let cfg = adguard::AdGuardConfig {
        base_url: config.base_url.clone(),
        username: creds.username,
        password: creds.password,
        insecure: config.insecure,
    };
    let snapshot = adguard::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

async fn poll_cup(config: &ServiceConfig) -> Result<Option<Value>, String> {
    let cfg = cup::CupConfig {
        base_url: config.base_url.clone(),
        insecure: config.insecure,
    };
    let snapshot = cup::snapshot(cfg).await?;
    serde_json::to_value(snapshot)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::{
        history_stats, parse_stat_value, persist_snapshot, DEFAULT_RETENTION_MS,
        HISTORY_SAMPLE_INTERVAL_MS,
    };
    use crate::models::ServiceConfig;
    use crate::storage::SqliteStore;
    use serde_json::json;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn parses_numbers_with_supported_units() {
        assert_eq!(parse_stat_value("42"), Some((42.0, "".into())));
        assert_eq!(parse_stat_value("12.5%"), Some((12.5, "%".into())));
        assert_eq!(parse_stat_value("120 ms"), Some((120.0, "ms".into())));
        assert_eq!(parse_stat_value("940.2 Mbps"), Some((940.2, "Mbps".into())));
        assert_eq!(parse_stat_value("-3"), Some((-3.0, "".into())));
    }

    #[test]
    fn rejects_non_numeric_values() {
        assert_eq!(parse_stat_value("-"), None);
        assert_eq!(parse_stat_value("1.2.3"), None);
        assert_eq!(parse_stat_value("1,2K"), None);
        assert_eq!(parse_stat_value("ag.on"), None);
    }

    #[test]
    fn builds_history_stats_with_indexes() {
        let stats = vec![
            json!({ "label": "st.download", "value": "940.2" }),
            json!({ "label": "st.version", "value": "1.2.3" }),
        ];
        let history = history_stats(&stats);
        assert_eq!(history.len(), 1);
        assert_eq!(
            history[0],
            json!({ "index": 0, "label": "st.download", "value": 940.2, "unit": "" })
        );
    }

    #[test]
    fn persists_history_samples_with_throttle() {
        let store = SqliteStore::open(":memory:").expect("in-memory store");
        let config: ServiceConfig = serde_json::from_value(json!({
            "id": "svc-1",
            "type": "gatus",
            "name": "Gatus",
            "baseUrl": "http://gatus.local"
        }))
        .expect("service config");
        let snapshot = json!({
            "health": "warn",
            "stats": [
                { "label": "g.up", "value": "5" },
                { "label": "g.avg", "value": "42 ms" }
            ]
        });
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock")
            .as_millis() as i64;

        persist_snapshot(&store, &config, &snapshot, now).expect("first persist");
        let samples = store
            .get_history_samples("svc-1", DEFAULT_RETENTION_MS, 10, 0)
            .expect("history");
        assert_eq!(samples.len(), 1);
        assert_eq!(samples[0]["health"], "warn");
        assert_eq!(samples[0]["stats"][0]["index"], 0);
        assert_eq!(samples[0]["stats"][0]["value"], 5.0);
        assert_eq!(samples[0]["stats"][1]["unit"], "ms");

        // Dentro do intervalo: não grava outra amostra.
        persist_snapshot(&store, &config, &snapshot, now + 1_000).expect("throttled persist");
        assert_eq!(
            store
                .get_history_samples("svc-1", DEFAULT_RETENTION_MS, 10, 0)
                .expect("history")
                .len(),
            1
        );

        // Após o intervalo: grava.
        persist_snapshot(
            &store,
            &config,
            &snapshot,
            now + HISTORY_SAMPLE_INTERVAL_MS + 1,
        )
        .expect("persist after interval");
        assert_eq!(
            store
                .get_history_samples("svc-1", DEFAULT_RETENTION_MS, 10, 0)
                .expect("history")
                .len(),
            2
        );
    }
}

//! Adaptador Gatus.
//!
//! Espelha `src/services/gatus.ts`: tenta `/api/v1/endpoints/statuses` e,
//! se vier 404, cai para o caminho antigo `/api/v1/statuses`.

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use ts_rs::TS;

#[derive(Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GatusConfig {
    pub base_url: String,
    #[serde(default)]
    pub insecure: Option<bool>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GatusSnapshot {
    pub health: String,
    pub stats: Vec<GatusStat>,
    pub items_title: String,
    pub empty_text: String,
    pub items: Vec<GatusItem>,
    pub actions: Vec<GatusAction>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GatusStat {
    pub label: String,
    pub value: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tone: Option<String>,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GatusItem {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trailing: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
}

#[derive(Serialize, TS, Clone)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GatusAction {
    pub id: String,
    pub label: String,
    pub icon: String,
}

// --- Respostas da API ---

#[derive(Deserialize)]
struct GatusResult {
    #[serde(default)]
    duration: Option<f64>,
    #[serde(default)]
    success: Option<bool>,
}

#[derive(Deserialize)]
struct GatusEndpoint {
    #[serde(default)]
    key: Option<String>,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    group: Option<String>,
    #[serde(default)]
    results: Option<Vec<GatusResult>>,
}

static CLIENT_CACHE: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();

fn client_cache() -> &'static Mutex<HashMap<String, Client>> {
    CLIENT_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn build_client(config: &GatusConfig) -> Result<Client, String> {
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

async fn fetch_statuses(client: &Client, base: &str) -> Result<Vec<GatusEndpoint>, String> {
    let primary = format!("{base}/api/v1/endpoints/statuses");
    let fallback = format!("{base}/api/v1/statuses");

    let req = client.get(&primary).header("Accept", "application/json");
    match req.send().await {
        Ok(resp) if resp.status().is_success() => resp
            .json::<Vec<GatusEndpoint>>()
            .await
            .map_err(|_| "@gatus.invalid".to_string()),
        Ok(resp) if resp.status().as_u16() == 404 => {
            // Versões antigas do Gatus usam outro caminho.
            let resp = client
                .get(&fallback)
                .header("Accept", "application/json")
                .send()
                .await
                .map_err(crate::errors::request_error)?
                .error_for_status()
                .map_err(crate::errors::request_error)?;
            resp.json::<Vec<GatusEndpoint>>()
                .await
                .map_err(|_| "@gatus.invalid".to_string())
        }
        Ok(resp) => {
            // Não é sucesso nem 404: converte o status em erro `@`.
            match resp.error_for_status() {
                Ok(_) => Err("@gatus.invalid".to_string()),
                Err(e) => Err(crate::errors::request_error(e)),
            }
        }
        Err(e) => Err(crate::errors::request_error(e)),
    }
}

fn status_rank(s: &str) -> u8 {
    match s {
        "down" => 0,
        "warn" => 1,
        "idle" => 2,
        _ => 3,
    }
}

/// Obtém o snapshot completo.
pub async fn snapshot(config: GatusConfig) -> Result<GatusSnapshot, String> {
    let client = build_client(&config)?;
    let base = config.base_url.trim_end_matches('/');

    let data = fetch_statuses(&client, base).await?;

    let mut items: Vec<GatusItem> = data
        .iter()
        .map(|ep| {
            let last = ep.results.as_ref().and_then(|r| r.first());
            let id = ep
                .key
                .clone()
                .or_else(|| ep.name.clone())
                .unwrap_or_default();
            let title = ep.name.clone().unwrap_or_default();
            let trailing = last
                .and_then(|r| r.duration)
                .filter(|d| d.is_finite())
                .map(|d| format!("{} ms", (d / 1e6).round()));
            let status = match last {
                Some(r) => match r.success {
                    Some(true) => "up",
                    Some(false) => "down",
                    _ => "idle",
                },
                None => "idle",
            };
            GatusItem {
                id,
                title,
                subtitle: ep.group.clone(),
                trailing,
                status: Some(status.to_string()),
            }
        })
        .collect();

    let healthy = items
        .iter()
        .filter(|i| i.status.as_deref() == Some("up"))
        .count();
    let failing = items
        .iter()
        .filter(|i| i.status.as_deref() == Some("down"))
        .count();

    let durations: Vec<f64> = data
        .iter()
        .filter_map(|ep| ep.results.as_ref().and_then(|r| r.first()))
        .filter_map(|r| r.duration)
        .filter(|d| d.is_finite())
        .collect();
    let avg_ms = durations
        .iter()
        .map(|d| d / 1e6)
        .reduce(|a, b| a + b)
        .map(|sum| (sum / durations.len() as f64).round());

    let health = if failing > 0 { "warn" } else { "ok" };

    let stats = vec![
        GatusStat {
            label: "gatus.endpoints".into(),
            value: items.len().to_string(),
            hint: None,
            icon: Some("material-symbols:vital-signs-rounded".into()),
            tone: Some("primary".into()),
        },
        GatusStat {
            label: "gatus.healthy".into(),
            value: healthy.to_string(),
            hint: None,
            icon: Some("material-symbols:check-circle-rounded".into()),
            tone: Some("secondary".into()),
        },
        GatusStat {
            label: "gatus.failing".into(),
            value: failing.to_string(),
            hint: None,
            icon: Some("material-symbols:error-rounded".into()),
            tone: Some(if failing > 0 { "tertiary" } else { "neutral" }.into()),
        },
        GatusStat {
            label: "gatus.avg".into(),
            value: avg_ms
                .map(|m| format!("{m} ms"))
                .unwrap_or_else(|| "-".into()),
            hint: None,
            icon: Some("material-symbols:timer-rounded".into()),
            tone: Some("neutral".into()),
        },
    ];

    // Ordena a lista por gravidade para o painel.
    items.sort_by(|a, b| {
        status_rank(&a.status.clone().unwrap_or_default())
            .cmp(&status_rank(&b.status.clone().unwrap_or_default()))
    });

    Ok(GatusSnapshot {
        health: health.into(),
        stats,
        items_title: "gatus.endpoints".into(),
        empty_text: "gatus.empty".into(),
        items,
        actions: vec![],
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockito::Server;
    use ts_rs::TS;

    #[test]
    fn export_typescript_bindings() {
        let c = ts_rs::Config::from_env();
        GatusConfig::export(&c).expect("export GatusConfig");
        GatusSnapshot::export(&c).expect("export GatusSnapshot");
        GatusStat::export(&c).expect("export GatusStat");
        GatusItem::export(&c).expect("export GatusItem");
        GatusAction::export(&c).expect("export GatusAction");
    }

    #[tokio::test]
    async fn snapshot_parses_gatus_endpoints() {
        let mut server = Server::new_async().await;
        server
            .mock("GET", "/api/v1/endpoints/statuses")
            .with_status(200)
            .with_body(
                r#"[{"key":"api","name":"API","group":"web","results":[{"duration":5000000,"success":true}]},{"key":"db","name":"Database","results":[{"duration":15000000,"success":false}]}]"#,
            )
            .create_async()
            .await;

        let cfg = GatusConfig {
            base_url: server.url(),
            insecure: Some(false),
        };

        let result = snapshot(cfg).await.expect("snapshot failed");
        assert_eq!(result.health, "warn");
        assert_eq!(result.items.len(), 2);
        assert_eq!(result.stats[0].value, "2");
        assert_eq!(result.stats[1].value, "1");
        assert_eq!(result.stats[2].value, "1");
        // média: (5 + 15)/2 = 10 ms
        assert_eq!(result.stats[3].value, "10 ms");
        // item com falha vem primeiro
        assert_eq!(result.items[0].id, "db");
    }

    #[tokio::test]
    async fn snapshot_falls_back_to_legacy_path() {
        let mut server = Server::new_async().await;
        server
            .mock("GET", "/api/v1/endpoints/statuses")
            .with_status(404)
            .create_async()
            .await;
        server
            .mock("GET", "/api/v1/statuses")
            .with_status(200)
            .with_body(r#"[{"name":"legacy","results":[{"duration":1000000,"success":true}]}]"#)
            .create_async()
            .await;

        let cfg = GatusConfig {
            base_url: server.url(),
            insecure: Some(false),
        };

        let result = snapshot(cfg).await.expect("snapshot failed");
        assert_eq!(result.items.len(), 1);
        assert_eq!(result.items[0].title, "legacy");
        assert_eq!(result.items[0].status.as_deref(), Some("up"));
    }
}

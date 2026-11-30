#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "floria_server=info,tower_http=info".into()),
        )
        .init();

    if let Err(err) = floria_server::run().await {
        eprintln!("floria-server failed: {err}");
        std::process::exit(1);
    }
}

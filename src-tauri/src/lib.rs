mod commands;
mod secrets;

use commands::{
    cache_service_icon, db_get, db_set, delete_service_credentials, get_history_samples,
    get_service_credentials, get_service_snapshot, get_service_state, legacy_store_get,
    service_action, service_snapshot, set_service_credentials,
};
use floria_core::storage::SqliteStore;
use secrets::KeyringSecretStore;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{image::Image, Manager};

#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    WindowEvent,
};

#[tauri::command]
fn set_close_to_tray(enabled: bool, close_to_tray: tauri::State<'_, AtomicBool>) {
    close_to_tray.store(enabled, Ordering::Relaxed);
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if let Err(error) = window.show().and_then(|()| window.set_focus()) {
            eprintln!("Não foi possível mostrar a janela do SelfHub: {error}");
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        // Requisições HTTP saem pelo Rust, então não há bloqueio de CORS
        .plugin(tauri_plugin_http::init())
        // Abre endereços no navegador padrão
        .plugin(tauri_plugin_opener::init())
        // Detecta o idioma configurado no sistema
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_notification::init());

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder.plugin(
            tauri_plugin_autostart::Builder::new()
                .args(["--hidden"])
                .build(),
        );
    }

    builder
        .manage(AtomicBool::new(true))
        .manage(KeyringSecretStore)
        .invoke_handler(tauri::generate_handler![
            set_close_to_tray,
            cache_service_icon,
            get_service_credentials,
            set_service_credentials,
            delete_service_credentials,
            db_get,
            db_set,
            legacy_store_get,
            service_snapshot,
            service_action,
            get_service_state,
            get_history_samples,
            get_service_snapshot,
        ])
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            app.manage(SqliteStore::open(data_dir.join("selfhub.sqlite3"))?);

            // NOTA: Polling em background foi movido para o core (floria-core::polling).
            // O app Tauri não agenda mais o tick; o server mode roda sua própria task.

            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            {
                let open =
                    MenuItem::with_id(app, "open", "Open Floria SelfHub", true, None::<&str>)?;
                let quit =
                    MenuItem::with_id(app, "quit", "Quit Floria SelfHub", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&open, &quit])?;
                let icon = Image::from_bytes(include_bytes!("../icons/floria-selfhub/64x64.png"))?;

                TrayIconBuilder::new()
                    .icon(icon)
                    .menu(&menu)
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "open" => show_main_window(app),
                        "quit" => app.exit(0),
                        _ => {}
                    })
                    .build(app)?;

                if let Some(window) = app.get_webview_window("main") {
                    let hidden = std::env::args().any(|argument| argument == "--hidden");
                    let window_icon =
                        Image::from_bytes(include_bytes!("../icons/floria-selfhub/icon.png"))?;
                    window.set_icon(window_icon)?;
                    window.set_skip_taskbar(false)?;

                    if hidden {
                        window.hide()?;
                    } else {
                        window.show()?;
                        window.set_focus()?;
                    }

                    let close_window = window.clone();
                    let app_handle = app.handle().clone();
                    window.on_window_event(move |event| {
                        if let WindowEvent::CloseRequested { api, .. } = event {
                            if app_handle.state::<AtomicBool>().load(Ordering::Relaxed) {
                                api.prevent_close();
                                if let Err(error) = close_window.hide() {
                                    eprintln!(
                                        "Não foi possível ocultar a janela do SelfHub: {error}"
                                    );
                                }
                            }
                        }
                    });
                }
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o SelfHub");
}

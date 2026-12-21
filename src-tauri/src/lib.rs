mod commands;
mod models;
mod sftp_manager;
mod ssh_manager;
mod storage;
mod tunnel_manager;

use commands::AppState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let state = AppState::new().expect("failed to initialize GlassSSH application state");
            app.manage(state);

            #[cfg(target_os = "windows")]
            {
                use tauri::window::{Effect, EffectState, EffectsBuilder};
                if let Some(window) = app.get_webview_window("main") {
                    let effects = EffectsBuilder::new()
                        .effect(Effect::Acrylic)
                        .state(EffectState::Active)
                        .build();
                    let _ = window.set_effects(Some(effects));
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_hosts,
            commands::save_host,
            commands::delete_host,
            commands::list_keys,
            commands::generate_key,
            commands::import_key,
            commands::delete_key,
            commands::list_snippets,
            commands::save_snippet,
            commands::delete_snippet,
            commands::list_tunnels,
            commands::save_tunnel,
            commands::delete_tunnel,
            commands::start_tunnel,
            commands::stop_tunnel,
            commands::ssh_connect,
            commands::ssh_write,
            commands::ssh_resize,
            commands::ssh_disconnect,
            commands::ssh_exec_stats,
            commands::sftp_list,
            commands::sftp_upload,
            commands::sftp_download,
            commands::sftp_read_file,
            commands::sftp_write_file,
            commands::sftp_mkdir,
            commands::sftp_delete,
            commands::sftp_rename,
            commands::load_settings,
            commands::save_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

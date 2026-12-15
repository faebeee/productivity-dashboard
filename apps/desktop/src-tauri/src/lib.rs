//! Native shell. Kept deliberately thin: product logic (integrations,
//! storage schema, what goes in the tray) lives in TypeScript under `src/`.
//! Rust provides what a webview can't do itself, and holds the OAuth tokens
//! so the webview never sees them (`vault.rs`).

mod desktop;
mod local_folders;
mod oauth_loopback;
mod secrets;
mod vault;

use tauri_plugin_autostart::MacosLauncher;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        // Must be first: a second launch focuses the running app instead.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            desktop::show_main_window(app);
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_sql::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        // Only Rust opens dialogs (local folders); the webview has no dialog permission.
        .plugin(tauri_plugin_dialog::init())
        .manage(oauth_loopback::LoopbackState::default())
        .manage(vault::VaultState::new())
        .manage(local_folders::LocalFoldersState::default())
        .setup(|app| {
            desktop::setup_tray(app.handle())?;
            Ok(())
        })
        .on_window_event(desktop::on_window_event)
        .invoke_handler(tauri::generate_handler![
            secrets::encryption_key,
            oauth_loopback::oauth_authorize,
            oauth_loopback::oauth_cancel,
            vault::vault_exchange_code,
            vault::vault_commit,
            vault::vault_discard,
            vault::vault_remove,
            vault::vault_import,
            vault::vault_stage_token,
            vault::vault_stage_login,
            vault::vault_request,
            local_folders::local_folders_list,
            local_folders::local_folders_add,
            local_folders::local_folders_remove,
            local_folders::local_git,
            local_folders::local_open,
            desktop::show_window,
            desktop::quit_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building the application");

    app.run(|_app, _event| {
        // Clicking the Dock icon while the window is hidden brings it back.
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } = _event
        {
            desktop::show_main_window(_app);
        }
    });
}

//! Desktop host for K-Word AI (ADR 0001).
//!
//! The window loads the web UI. Native capabilities are exposed as a small set of explicit commands:
//! document open/save through native dialogs (`files`) and Claude calls with a keychain-held key (`ai`).

mod ai;
mod files;

/// Builds and runs the Tauri application. Returns an error instead of panicking so `main` can
/// report start-up failures.
pub fn run() -> tauri::Result<()> {
    ai::init_keychain();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(files::FileState::default())
        .invoke_handler(tauri::generate_handler![
            files::open_document,
            files::take_document,
            files::save_document,
            ai::ai_key_status,
            ai::ai_set_key,
            ai::ai_clear_key,
            ai::ai_complete
        ])
        .run(tauri::generate_context!())
}

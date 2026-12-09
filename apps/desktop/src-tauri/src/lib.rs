//! Desktop host for K-Word AI (ADR 0001).
//!
//! The window loads the web UI. Native capabilities are exposed as a small set of explicit commands:
//! document open/save through native dialogs (`files`). AI provider calls are added in phase 6.

mod files;

/// Builds and runs the Tauri application. Returns an error instead of panicking so `main` can
/// report start-up failures.
pub fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(files::FileState::default())
        .invoke_handler(tauri::generate_handler![
            files::open_document,
            files::take_document,
            files::save_document
        ])
        .run(tauri::generate_context!())
}

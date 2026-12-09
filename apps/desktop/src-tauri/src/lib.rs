//! Desktop host for K-Word AI (ADR 0001).
//!
//! This increment only opens the window that loads the web UI. File access, the HWPX codec bridge
//! and the AI provider calls (ADR 0003, ADR 0005) are added as explicit commands in later phases,
//! each with its own capability entry.

/// Builds and runs the Tauri application. Returns an error instead of panicking so `main` can
/// report start-up failures.
pub fn run() -> tauri::Result<()> {
    tauri::Builder::default().run(tauri::generate_context!())
}

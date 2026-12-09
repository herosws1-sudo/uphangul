// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if let Err(error) = k_word_ai_lib::run() {
        eprintln!("K-Word AI failed to start: {error}");
        std::process::exit(1);
    }
}

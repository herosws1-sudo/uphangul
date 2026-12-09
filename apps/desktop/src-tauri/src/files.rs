//! Document file access (ADR 0003, docs/SECURITY.md).
//!
//! The web UI never receives general file-system access. It can only:
//! - ask the user to pick a file (native dialog) and read that file,
//! - save to a path the user picked in a dialog, or to a file opened or saved earlier in this session.
//!
//! Paths are kept here and referred to by opaque tokens, so the UI cannot name arbitrary paths.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

/// Largest document accepted, matching MAX_INPUT_BYTES in packages/hwpx/src/limits.ts.
const MAX_DOCUMENT_BYTES: u64 = 100 * 1024 * 1024;
const HWPX_EXTENSION: &str = "hwpx";
const FILTER_NAME: &str = "HWPX 문서";

#[derive(Default)]
pub struct FileState {
    next_token: Mutex<u32>,
    paths: Mutex<HashMap<u32, PathBuf>>,
    pending: Mutex<HashMap<u32, Vec<u8>>>,
}

#[derive(Serialize)]
pub struct FileRef {
    token: u32,
    name: String,
}

fn file_name(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn remember(state: &FileState, path: PathBuf) -> Result<FileRef, String> {
    let mut next = state.next_token.lock().map_err(|_| "STATE_POISONED")?;
    *next += 1;
    let token = *next;
    let name = file_name(&path);
    state
        .paths
        .lock()
        .map_err(|_| "STATE_POISONED")?
        .insert(token, path);
    Ok(FileRef { token, name })
}

/// Shows the open dialog and reads the chosen file. Returns `None` when the user cancels.
#[tauri::command]
pub async fn open_document(
    app: AppHandle,
    state: State<'_, FileState>,
) -> Result<Option<FileRef>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter(FILTER_NAME, &[HWPX_EXTENSION])
        .blocking_pick_file();
    let Some(picked) = picked else {
        return Ok(None);
    };
    let path = picked
        .into_path()
        .map_err(|_| "IO_ERROR: not a local file")?;
    let size = fs::metadata(&path)
        .map_err(|_| "IO_ERROR: cannot read file")?
        .len();
    if size > MAX_DOCUMENT_BYTES {
        return Err("FILE_TOO_LARGE".into());
    }
    let bytes = fs::read(&path).map_err(|_| "IO_ERROR: cannot read file")?;
    let file = remember(&state, path)?;
    state
        .pending
        .lock()
        .map_err(|_| "STATE_POISONED")?
        .insert(file.token, bytes);
    Ok(Some(file))
}

/// Hands the bytes read by `open_document` to the UI as a raw binary response (once).
#[tauri::command]
pub fn take_document(token: u32, state: State<'_, FileState>) -> Result<Response, String> {
    let bytes = state
        .pending
        .lock()
        .map_err(|_| "STATE_POISONED")?
        .remove(&token)
        .ok_or("NOT_FOUND")?;
    Ok(Response::new(bytes))
}

fn header<'a>(request: &'a Request<'_>, name: &str) -> Option<&'a str> {
    request.headers().get(name).and_then(|v| v.to_str().ok())
}

/// Decodes the percent-encoded suggested file name sent by the UI (HTTP headers are ASCII).
fn decode_name(raw: &str) -> String {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(v) = u8::from_str_radix(raw.get(i + 1..i + 3).unwrap_or(""), 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Writes through a temporary file and a rename, so a failed save never leaves a half-written document.
fn write_atomically(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension("hwpx.kwtmp");
    fs::write(&tmp, bytes).map_err(|_| "IO_ERROR: cannot write file")?;
    fs::rename(&tmp, path).map_err(|_| {
        let _ = fs::remove_file(&tmp);
        "IO_ERROR: cannot replace file".to_string()
    })
}

/// Saves the raw request body. Header `x-kw-token` saves over a known file; without it (or with
/// `x-kw-save-as: 1`) a save dialog asks for the location, prefilled with `x-kw-name`.
#[tauri::command]
pub async fn save_document(
    app: AppHandle,
    state: State<'_, FileState>,
    request: Request<'_>,
) -> Result<Option<FileRef>, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("INVALID_ARGUMENT: expected raw bytes".into());
    };
    if bytes.len() as u64 > MAX_DOCUMENT_BYTES {
        return Err("FILE_TOO_LARGE".into());
    }
    let save_as = header(&request, "x-kw-save-as") == Some("1");
    let known = header(&request, "x-kw-token")
        .and_then(|t| t.parse::<u32>().ok())
        .and_then(|t| state.paths.lock().ok()?.get(&t).cloned().map(|p| (t, p)));
    if let (false, Some((token, path))) = (save_as, known) {
        write_atomically(&path, bytes)?;
        return Ok(Some(FileRef {
            token,
            name: file_name(&path),
        }));
    }
    let suggested = header(&request, "x-kw-name")
        .map(decode_name)
        .unwrap_or_default();
    let picked = app
        .dialog()
        .file()
        .add_filter(FILTER_NAME, &[HWPX_EXTENSION])
        .set_file_name(suggested)
        .blocking_save_file();
    let Some(picked) = picked else {
        return Ok(None);
    };
    let mut path = picked
        .into_path()
        .map_err(|_| "IO_ERROR: not a local file")?;
    if path.extension().and_then(|e| e.to_str()) != Some(HWPX_EXTENSION) {
        path.set_extension(HWPX_EXTENSION);
    }
    write_atomically(&path, bytes)?;
    remember(&state, path).map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_percent_encoded_korean_names() {
        assert_eq!(
            decode_name("%EB%B3%B4%EA%B3%A0%EC%84%9C.hwpx"),
            "보고서.hwpx"
        );
        assert_eq!(decode_name("plain.hwpx"), "plain.hwpx");
        assert_eq!(decode_name("bad%zz"), "bad%zz");
    }

    #[test]
    fn atomic_write_replaces_existing_file() {
        let dir = std::env::temp_dir().join(format!("kword-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("doc.hwpx");
        write_atomically(&path, b"one").unwrap();
        write_atomically(&path, b"two").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"two");
        assert!(!path.with_extension("hwpx.kwtmp").exists());
        fs::remove_dir_all(&dir).unwrap();
    }
}

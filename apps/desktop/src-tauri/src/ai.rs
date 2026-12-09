//! Claude provider (ADR 0005, docs/SECURITY.md §AI).
//!
//! - The API key lives in the OS credential store (Windows Credential Manager / macOS Keychain).
//!   It is read here and never returned to the web UI.
//! - The web UI sends a fully built request (system text, prompt, effort). It shows the user exactly
//!   that text before sending, so nothing else about the document leaves the machine.
//! - Request shape follows the Messages API reference (POST /v1/messages, `anthropic-version`
//!   2026-10-21, adaptive thinking, `output_config.effort`, server-side refusal fallbacks).
//! - Nothing here logs prompts, responses or keys.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const API_URL: &str = "https://api.anthropic.com/v1/messages";
const API_VERSION: &str = "2026-10-21";
/// Server-side fallback beta: on a refusal the API retries on a fallback model in the same call.
const FALLBACK_BETA: &str = "server-side-fallback-2026-07-01";
const MODEL: &str = "claude-opus-5-5";
/// Non-streaming requests: keep output modest so a single call stays within HTTP timeouts.
const MAX_OUTPUT_TOKENS: u32 = 16_000;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(300);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
/// Retries for overload / rate-limit / transient server errors.
const MAX_RETRIES: u32 = 2;
const BASE_BACKOFF: Duration = Duration::from_secs(2);
/// Longest `retry-after` we wait for inside one request before giving up with AI_RATE_LIMIT.
const MAX_RETRY_AFTER: Duration = Duration::from_secs(20);
/// Upper bounds on what the UI may send (characters). The UI enforces a smaller document limit.
const MAX_SYSTEM_CHARS: usize = 20_000;
const MAX_PROMPT_CHARS: usize = 600_000;
const MAX_KEY_CHARS: usize = 512;

const KEY_SERVICE: &str = "ai.kword.desktop";
const KEY_USER: &str = "anthropic-api-key";
/// Fallback credential for developers: used only when the credential store holds no key.
const KEY_ENV: &str = "ANTHROPIC_API_KEY";

const EFFORTS: [&str; 3] = ["low", "medium", "high"];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiRequest {
    system: String,
    prompt: String,
    effort: String,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AiResponse {
    text: String,
    model: String,
    /// True when the answer stopped at the output limit.
    truncated: bool,
    /// True when a fallback model answered after the primary model declined.
    fallback_used: bool,
    input_tokens: u64,
    output_tokens: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyStatus {
    /// Where the key would come from: "keychain", "environment" or "none".
    source: &'static str,
    /// Whether this platform build has a credential store.
    keychain_available: bool,
}

/// Errors are "CODE: detail" strings, the same convention as files.rs. Details never contain
/// document text or the key.
fn fail(code: &str, detail: &str) -> String {
    format!("{code}: {detail}")
}

/// Registers the platform credential store. Called once at start-up.
pub fn init_keychain() {
    #[cfg(target_os = "windows")]
    if let Ok(store) = windows_native_keyring_store::Store::new() {
        keyring_core::set_default_store(store);
    }
    #[cfg(target_os = "macos")]
    if let Ok(store) = apple_native_keyring_store::keychain::Store::new() {
        keyring_core::set_default_store(store);
    }
}

fn keychain_available() -> bool {
    keyring_core::get_default_store().is_some()
}

fn entry() -> Result<keyring_core::Entry, String> {
    keyring_core::Entry::new(KEY_SERVICE, KEY_USER)
        .map_err(|_| fail("AI_AUTH", "credential store unavailable"))
}

fn stored_key() -> Option<String> {
    if !keychain_available() {
        return None;
    }
    entry().ok()?.get_password().ok().filter(|k| !k.is_empty())
}

fn env_key() -> Option<String> {
    std::env::var(KEY_ENV).ok().filter(|k| !k.trim().is_empty())
}

fn api_key() -> Result<String, String> {
    stored_key()
        .or_else(env_key)
        .ok_or_else(|| fail("AI_AUTH", "no API key"))
}

#[tauri::command]
pub fn ai_key_status() -> KeyStatus {
    let source = if stored_key().is_some() {
        "keychain"
    } else if env_key().is_some() {
        "environment"
    } else {
        "none"
    };
    KeyStatus {
        source,
        keychain_available: keychain_available(),
    }
}

/// Checks the format loosely: Anthropic keys are opaque, so only reject obviously wrong input.
fn validate_key(key: &str) -> Result<&str, String> {
    let key = key.trim();
    if key.is_empty()
        || key.len() > MAX_KEY_CHARS
        || key.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err(fail("INVALID_ARGUMENT", "malformed key"));
    }
    Ok(key)
}

#[tauri::command]
pub fn ai_set_key(key: String) -> Result<(), String> {
    let key = validate_key(&key)?;
    if !keychain_available() {
        return Err(fail("AI_AUTH", "credential store unavailable"));
    }
    entry()?
        .set_password(key)
        .map_err(|_| fail("AI_AUTH", "could not store key"))
}

#[tauri::command]
pub fn ai_clear_key() -> Result<(), String> {
    if !keychain_available() {
        return Ok(());
    }
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring_core::Error::NoEntry) => Ok(()),
        Err(_) => Err(fail("AI_AUTH", "could not delete key")),
    }
}

fn validate_request(req: &AiRequest) -> Result<(), String> {
    if !EFFORTS.contains(&req.effort.as_str()) {
        return Err(fail("INVALID_ARGUMENT", "unknown effort"));
    }
    if req.prompt.trim().is_empty() {
        return Err(fail("INVALID_ARGUMENT", "empty prompt"));
    }
    if req.system.chars().count() > MAX_SYSTEM_CHARS
        || req.prompt.chars().count() > MAX_PROMPT_CHARS
    {
        return Err(fail("INVALID_ARGUMENT", "request too large"));
    }
    Ok(())
}

/// The Messages API body. Thinking is adaptive (the model decides); `fallbacks: "default"` lets the
/// API route a refused request to a fallback model chosen by refusal category.
fn build_body(req: &AiRequest) -> Value {
    json!({
        "model": MODEL,
        "max_tokens": MAX_OUTPUT_TOKENS,
        "thinking": { "type": "adaptive" },
        "output_config": { "effort": req.effort },
        "fallbacks": "default",
        "system": req.system,
        "messages": [{ "role": "user", "content": req.prompt }],
    })
}

/// Maps an HTTP error status to an app error code.
fn status_code(status: u16) -> &'static str {
    match status {
        401 | 403 => "AI_AUTH",
        408 | 504 => "AI_TIMEOUT",
        429 => "AI_RATE_LIMIT",
        400 | 404 | 413 => "AI_BAD_REQUEST",
        _ => "AI_PROVIDER",
    }
}

fn retryable(status: u16) -> bool {
    matches!(status, 429 | 500 | 502 | 503 | 504 | 529)
}

/// Reads a successful response. A refusal is reported as an error so the UI never shows it as a
/// suggestion.
fn parse_success(body: &Value) -> Result<AiResponse, String> {
    let stop = body
        .get("stop_reason")
        .and_then(Value::as_str)
        .unwrap_or("");
    if stop == "refusal" {
        return Err(fail("AI_REFUSED", "the model declined this request"));
    }
    let content = body
        .get("content")
        .and_then(Value::as_array)
        .ok_or_else(|| fail("AI_PROVIDER", "unexpected response"))?;
    let mut text = String::new();
    let mut fallback_used = false;
    for block in content {
        match block.get("type").and_then(Value::as_str) {
            Some("text") => text.push_str(block.get("text").and_then(Value::as_str).unwrap_or("")),
            Some("fallback") => fallback_used = true,
            _ => {}
        }
    }
    let usage = body.get("usage");
    let tokens = |name: &str| {
        usage
            .and_then(|u| u.get(name))
            .and_then(Value::as_u64)
            .unwrap_or(0)
    };
    if !fallback_used {
        // Sticky fallback turns carry no fallback block; usage.iterations reports them instead.
        fallback_used = usage
            .and_then(|u| u.get("iterations"))
            .and_then(Value::as_array)
            .is_some_and(|its| {
                its.iter()
                    .any(|i| i.get("type").and_then(Value::as_str) == Some("fallback_message"))
            });
    }
    Ok(AiResponse {
        text,
        model: body
            .get("model")
            .and_then(Value::as_str)
            .unwrap_or(MODEL)
            .to_string(),
        truncated: stop == "max_tokens",
        fallback_used,
        input_tokens: tokens("input_tokens"),
        output_tokens: tokens("output_tokens"),
    })
}

fn retry_after(headers: &reqwest::header::HeaderMap) -> Option<Duration> {
    headers
        .get("retry-after")?
        .to_str()
        .ok()?
        .trim()
        .parse::<u64>()
        .ok()
        .map(Duration::from_secs)
}

#[tauri::command]
pub async fn ai_complete(request: AiRequest) -> Result<AiResponse, String> {
    validate_request(&request)?;
    let key = api_key()?;
    let client = reqwest::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .connect_timeout(CONNECT_TIMEOUT)
        .build()
        .map_err(|_| fail("AI_PROVIDER", "client setup failed"))?;
    let body = build_body(&request);
    let mut attempt = 0;
    loop {
        let sent = client
            .post(API_URL)
            .header("x-api-key", &key)
            .header("anthropic-version", API_VERSION)
            .header("anthropic-beta", FALLBACK_BETA)
            .json(&body)
            .send()
            .await;
        let response = match sent {
            Ok(r) => r,
            Err(e) if e.is_timeout() => return Err(fail("AI_TIMEOUT", "request timed out")),
            Err(_) => return Err(fail("AI_NETWORK", "could not reach the API")),
        };
        let status = response.status().as_u16();
        if response.status().is_success() {
            let value: Value = response
                .json()
                .await
                .map_err(|_| fail("AI_PROVIDER", "unreadable response"))?;
            return parse_success(&value);
        }
        if retryable(status) && attempt < MAX_RETRIES {
            let wait = retry_after(response.headers()).unwrap_or(BASE_BACKOFF * 2u32.pow(attempt));
            if wait <= MAX_RETRY_AFTER {
                attempt += 1;
                tokio::time::sleep(wait).await;
                continue;
            }
        }
        return Err(fail(status_code(status), &format!("HTTP {status}")));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(effort: &str, prompt: &str) -> AiRequest {
        AiRequest {
            system: "s".into(),
            prompt: prompt.into(),
            effort: effort.into(),
        }
    }

    #[test]
    fn body_uses_current_api_shape() {
        let body = build_body(&request("medium", "hello"));
        assert_eq!(body["model"], "claude-opus-5-5");
        assert_eq!(body["thinking"]["type"], "adaptive");
        assert_eq!(body["output_config"]["effort"], "medium");
        assert_eq!(body["fallbacks"], "default");
        assert_eq!(body["messages"][0]["role"], "user");
        assert_eq!(body["messages"][0]["content"], "hello");
        assert!(body.get("temperature").is_none());
        assert!(body["thinking"].get("budget_tokens").is_none());
    }

    #[test]
    fn rejects_bad_requests() {
        assert!(validate_request(&request("max", "x")).is_err());
        assert!(validate_request(&request("low", "  ")).is_err());
        assert!(validate_request(&request("low", &"가".repeat(MAX_PROMPT_CHARS + 1))).is_err());
        assert!(validate_request(&request("high", "ok")).is_ok());
    }

    #[test]
    fn validates_keys() {
        assert!(validate_key("").is_err());
        assert!(validate_key("a b").is_err());
        assert_eq!(validate_key("  sk-test  ").ok(), Some("sk-test"));
    }

    #[test]
    fn maps_statuses() {
        assert_eq!(status_code(401), "AI_AUTH");
        assert_eq!(status_code(429), "AI_RATE_LIMIT");
        assert_eq!(status_code(504), "AI_TIMEOUT");
        assert_eq!(status_code(529), "AI_PROVIDER");
        assert_eq!(status_code(400), "AI_BAD_REQUEST");
        assert!(retryable(529) && retryable(429) && !retryable(401));
    }

    #[test]
    fn parses_text_and_usage() {
        let body = json!({
            "model": "claude-opus-5-5",
            "stop_reason": "end_turn",
            "content": [
                { "type": "thinking", "thinking": "" },
                { "type": "text", "text": "안녕" },
                { "type": "text", "text": "하세요" }
            ],
            "usage": { "input_tokens": 10, "output_tokens": 3 }
        });
        let r = parse_success(&body).expect("parsed");
        assert_eq!(r.text, "안녕하세요");
        assert_eq!(r.input_tokens, 10);
        assert!(!r.truncated && !r.fallback_used);
    }

    #[test]
    fn refusal_is_an_error_and_fallback_is_reported() {
        let refused = json!({ "stop_reason": "refusal", "content": [] });
        assert!(parse_success(&refused)
            .unwrap_err()
            .starts_with("AI_REFUSED"));
        let fell_back = json!({
            "model": "claude-opus-4-8",
            "stop_reason": "max_tokens",
            "content": [
                { "type": "fallback", "from": { "model": "claude-opus-5-5" }, "to": { "model": "claude-opus-4-8" } },
                { "type": "text", "text": "x" }
            ]
        });
        let r = parse_success(&fell_back).expect("parsed");
        assert!(r.fallback_used && r.truncated);
        assert_eq!(r.model, "claude-opus-4-8");
    }
}

//! Keys in the OS credential store (macOS Keychain, Windows Credential
//! Manager, Secret Service on Linux), never next to the data they protect.
//!
//! Two keys, on purpose:
//! - `token-encryption-key` is handed to the webview. It encrypts what the
//!   webview stores itself (API cache, AI summaries, OAuth client secrets,
//!   LLM keys) and, from older versions, tokens not yet moved to the vault.
//! - `token-vault-key` never leaves this process. It encrypts the OAuth
//!   tokens in the token vault (`vault.rs`).

use base64::{engine::general_purpose::STANDARD, Engine};
use tauri::AppHandle;

const WEBVIEW_KEY_NAME: &str = "token-encryption-key";

/// Returns the webview's base64 key, creating and storing a random one on
/// first use.
#[tauri::command]
pub async fn encryption_key(app: AppHandle) -> Result<String, String> {
    load_key(&app, WEBVIEW_KEY_NAME).await
}

/// Base64 of a random 32-byte key stored under `name`, created on first use.
pub async fn load_key(app: &AppHandle, name: &'static str) -> Result<String, String> {
    let service = app.config().identifier.clone();
    tauri::async_runtime::spawn_blocking(move || load_or_create(&service, name))
        .await
        .map_err(|e| e.to_string())?
}

/// Decodes a key returned by `load_key`.
pub fn decode_key(key: &str) -> Result<[u8; 32], String> {
    STANDARD
        .decode(key)
        .ok()
        .and_then(|bytes| bytes.try_into().ok())
        .ok_or_else(|| "The key in the OS keychain is not a 32-byte key".to_string())
}

fn load_or_create(service: &str, name: &str) -> Result<String, String> {
    let entry = keyring::Entry::new(service, name).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(key) => Ok(key),
        Err(keyring::Error::NoEntry) => {
            let mut bytes = [0u8; 32];
            getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
            let key = STANDARD.encode(bytes);
            entry.set_password(&key).map_err(|e| e.to_string())?;
            Ok(key)
        }
        Err(e) => Err(format!("Could not read the encryption key from the OS keychain: {e}")),
    }
}

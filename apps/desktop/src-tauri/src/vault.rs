//! Token vault: OAuth tokens live only in this process.
//!
//! The webview never sees an access or refresh token. It names a connection
//! (the integration id, e.g. "github") and this module:
//! - exchanges authorization codes and refreshes tokens, at token endpoints
//!   fixed here per integration,
//! - stores the tokens encrypted (AES-256-GCM) in `token-vault` in the app's
//!   config directory, with a key from the OS keychain that is never handed
//!   to the webview (`secrets.rs`),
//! - sends `GET` requests to the integration's own API hosts (fixed here
//!   too) and adds the bearer token itself.
//!
//! So code running in the webview (a compromised dependency, a mail that
//! escaped its sandbox) can at most read data through the APIs while the app
//! runs. It can't take the tokens with it, use them on other hosts, or
//! write to the APIs.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager, State, Url};
use tauri_plugin_http::reqwest::{
    self,
    header::{HeaderName, HeaderValue, ACCEPT, CONTENT_TYPE, SET_COOKIE},
    redirect,
};
use tokio::sync::{Mutex, MutexGuard};

use crate::secrets;

const VAULT_FILE: &str = "token-vault";
const VAULT_KEY_NAME: &str = "token-vault-key";
const NONCE_BYTES: usize = 12;
/// Refresh this long before the access token actually expires.
const REFRESH_SKEW_MS: i64 = 60_000;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(60);
const MAX_REDIRECTS: usize = 5;
const USER_AGENT: &str = concat!("productivity-dashboard/", env!("CARGO_PKG_VERSION"));
/// A connection being set up: usable for requests (to read the account)
/// until it's committed or discarded. Kept in memory only.
const PENDING_SUFFIX: &str = "#pending";

// ---------------------------------------------------------------------------
// Providers: where each integration's tokens may be sent.
// ---------------------------------------------------------------------------

enum HostRule {
    Exact(&'static str),
    /// The domain itself and any subdomain (Sentry region hosts).
    WithSubdomains(&'static str),
}

struct Api {
    host: HostRule,
    /// Ending in `/`: any path below it. Otherwise this exact path only
    /// (Vercel: `/v9/projects` must not open `/v9/projects/{id}/env`).
    path_prefix: &'static str,
}

struct Provider {
    /// None: the integration signs in with a token the user pastes (no
    /// OAuth, never refreshed); see `vault_stage_token`.
    token_endpoint: Option<&'static str>,
    /// Some: the integration signs in with the user's email and password,
    /// POSTed here once for a token (`vault_stage_login`). The password is
    /// never stored; only the token is.
    login_endpoint: Option<&'static str>,
    apis: &'static [Api],
}

const GOOGLE_TOKEN: &str = "https://oauth2.googleapis.com/token";
const MICROSOFT_TOKEN: &str = "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const GRAPH: &[Api] = &[Api {
    host: HostRule::Exact("graph.microsoft.com"),
    path_prefix: "/",
}];

/// Keep in sync with the integrations' API clients and `oauth.ts` files in
/// `packages/app/src/integrations/`.
fn provider(integration: &str) -> Option<&'static Provider> {
    static GITHUB: Provider = Provider {
        token_endpoint: Some("https://github.com/login/oauth/access_token"),
        login_endpoint: None,
        apis: &[Api {
            host: HostRule::Exact("api.github.com"),
            path_prefix: "/",
        }],
    };
    static JIRA: Provider = Provider {
        token_endpoint: Some("https://auth.atlassian.com/oauth/token"),
        login_endpoint: None,
        apis: &[Api {
            host: HostRule::Exact("api.atlassian.com"),
            path_prefix: "/",
        }],
    };
    static GMAIL: Provider = Provider {
        token_endpoint: Some(GOOGLE_TOKEN),
        login_endpoint: None,
        apis: &[Api {
            host: HostRule::Exact("gmail.googleapis.com"),
            path_prefix: "/gmail/",
        }],
    };
    static GOOGLE_CALENDAR: Provider = Provider {
        token_endpoint: Some(GOOGLE_TOKEN),
        login_endpoint: None,
        apis: &[Api {
            host: HostRule::Exact("www.googleapis.com"),
            path_prefix: "/calendar/",
        }],
    };
    static OUTLOOK: Provider = Provider {
        token_endpoint: Some(MICROSOFT_TOKEN),
        login_endpoint: None,
        apis: GRAPH,
    };
    static SENTRY: Provider = Provider {
        token_endpoint: Some("https://sentry.io/oauth/token/"),
        login_endpoint: None,
        apis: &[Api {
            host: HostRule::WithSubdomains("sentry.io"),
            path_prefix: "/api/",
        }],
    };
    static VERCEL: Provider = Provider {
        token_endpoint: None,
        login_endpoint: None,
        apis: &[
            Api {
                host: HostRule::Exact("api.vercel.com"),
                path_prefix: "/v2/user",
            },
            Api {
                host: HostRule::Exact("api.vercel.com"),
                path_prefix: "/v2/teams",
            },
            Api {
                host: HostRule::Exact("api.vercel.com"),
                path_prefix: "/v6/deployments",
            },
            Api {
                host: HostRule::Exact("api.vercel.com"),
                path_prefix: "/v9/projects",
            },
        ],
    };
    static CREWMEISTER: Provider = Provider {
        token_endpoint: None,
        login_endpoint: Some("https://api.crewmeister.com/api/v3/auth/user/"),
        apis: &[
            Api {
                host: HostRule::Exact("api.crewmeister.com"),
                path_prefix: "/api/v3/timetracking/",
            },
            Api {
                host: HostRule::Exact("api.crewmeister.com"),
                path_prefix: "/api/v3/absencemanager/",
            },
            // Only the user list (who you are), not the rest of platform-app.
            Api {
                host: HostRule::Exact("api.crewmeister.com"),
                path_prefix: "/api/v3/platform-app/users",
            },
        ],
    };
    // An API key (ideally read-only), sent as a Bearer token to API v3.
    // Exact paths: the monitor list, the incident list and the account.
    static UPTIMEROBOT: Provider = Provider {
        token_endpoint: None,
        login_endpoint: None,
        apis: &[
            Api {
                host: HostRule::Exact("api.uptimerobot.com"),
                path_prefix: "/v3/monitors",
            },
            Api {
                host: HostRule::Exact("api.uptimerobot.com"),
                path_prefix: "/v3/incidents",
            },
            Api {
                host: HostRule::Exact("api.uptimerobot.com"),
                path_prefix: "/v3/user/me",
            },
        ],
    };
    match integration {
        "crewmeister" => Some(&CREWMEISTER),
        "github" => Some(&GITHUB),
        "jira" => Some(&JIRA),
        "gmail" => Some(&GMAIL),
        "google-calendar" => Some(&GOOGLE_CALENDAR),
        "outlook" | "outlook-calendar" => Some(&OUTLOOK),
        "sentry" => Some(&SENTRY),
        "vercel" => Some(&VERCEL),
        "uptimerobot" => Some(&UPTIMEROBOT),
        _ => None,
    }
}

impl Provider {
    fn allows(&self, url: &Url) -> bool {
        if url.scheme() != "https"
            || !url.username().is_empty()
            || url.password().is_some()
            || url.port().is_some()
        {
            return false;
        }
        let Some(host) = url.host_str() else {
            return false;
        };
        self.apis.iter().any(|api| {
            let host_ok = match api.host {
                HostRule::Exact(expected) => host == expected,
                HostRule::WithSubdomains(domain) => {
                    host == domain
                        || host
                            .strip_suffix(domain)
                            .is_some_and(|sub| sub.ends_with('.') && sub.len() > 1)
                }
            };
            let path_ok = if api.path_prefix.ends_with('/') {
                url.path().starts_with(api.path_prefix)
            } else {
                url.path() == api.path_prefix
            };
            host_ok && path_ok
        })
    }
}

// ---------------------------------------------------------------------------
// Stored data
// ---------------------------------------------------------------------------

/// The OAuth app that issued a connection's tokens, kept for refreshing.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientCredentials {
    client_id: String,
    /// Empty for public clients (Microsoft).
    #[serde(default)]
    client_secret: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct TokenSet {
    access_token: String,
    refresh_token: Option<String>,
    /// Unix ms; None = doesn't expire (GitHub OAuth App tokens).
    expires_at: Option<i64>,
    scopes: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct StoredConnection {
    tokens: TokenSet,
    client: ClientCredentials,
}

#[derive(Default, Serialize, Deserialize)]
struct VaultData {
    connections: HashMap<String, StoredConnection>,
}

struct Store {
    path: PathBuf,
    cipher: Aes256Gcm,
    data: VaultData,
}

impl Store {
    async fn open(app: &AppHandle) -> Result<Self, VaultError> {
        let dir = app
            .path()
            .app_config_dir()
            .map_err(|e| VaultError::Storage(e.to_string()))?;
        std::fs::create_dir_all(&dir).map_err(|e| VaultError::Storage(e.to_string()))?;
        let key = secrets::load_key(app, VAULT_KEY_NAME)
            .await
            .and_then(|key| secrets::decode_key(&key))
            .map_err(VaultError::Storage)?;
        let cipher = Aes256Gcm::new(&key.into());
        let path = dir.join(VAULT_FILE);
        let data = match std::fs::read(&path) {
            Ok(bytes) => match decrypt(&cipher, &bytes) {
                Some(data) => data,
                None => {
                    // E.g. the keychain entry was deleted. Keep the file for
                    // inspection; the user reconnects.
                    eprintln!("[vault] unreadable token vault, starting empty");
                    let _ = std::fs::rename(&path, path.with_extension("unreadable"));
                    VaultData::default()
                }
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => VaultData::default(),
            Err(e) => return Err(VaultError::Storage(e.to_string())),
        };
        Ok(Self { path, cipher, data })
    }

    fn persist(&self) -> Result<(), VaultError> {
        let plaintext =
            serde_json::to_vec(&self.data).map_err(|e| VaultError::Storage(e.to_string()))?;
        let bytes = encrypt(&self.cipher, &plaintext).map_err(VaultError::Storage)?;
        write_private(&self.path, &bytes).map_err(|e| VaultError::Storage(e.to_string()))
    }
}

/// `nonce || ciphertext+tag`.
fn encrypt(cipher: &Aes256Gcm, plaintext: &[u8]) -> Result<Vec<u8>, String> {
    let mut nonce = [0u8; NONCE_BYTES];
    getrandom::fill(&mut nonce).map_err(|e| e.to_string())?;
    let sealed = cipher
        .encrypt(Nonce::from_slice(&nonce), plaintext)
        .map_err(|_| "encryption failed".to_string())?;
    Ok([nonce.as_slice(), &sealed].concat())
}

fn decrypt(cipher: &Aes256Gcm, bytes: &[u8]) -> Option<VaultData> {
    if bytes.len() < NONCE_BYTES {
        return None;
    }
    let (nonce, sealed) = bytes.split_at(NONCE_BYTES);
    let plaintext = cipher.decrypt(Nonce::from_slice(nonce), sealed).ok()?;
    serde_json::from_slice(&plaintext).ok()
}

/// Atomic replace, readable by the current user only.
fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let tmp = path.with_extension("tmp");
    {
        use std::io::Write;
        let mut options = std::fs::OpenOptions::new();
        options.write(true).create(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = options.open(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
    }
    std::fs::rename(tmp, path)
}

// ---------------------------------------------------------------------------
// State and errors
// ---------------------------------------------------------------------------

pub struct VaultState {
    store: Mutex<Option<Store>>,
    pending: Mutex<HashMap<String, StoredConnection>>,
    /// One refresh at a time, so parallel requests don't refresh twice
    /// (Atlassian rotates refresh tokens: the second refresh would fail).
    refresh: Mutex<()>,
    http: reqwest::Client,
}

impl VaultState {
    pub fn new() -> Self {
        let http = reqwest::Client::builder()
            // GitHub rejects requests without one (403).
            .user_agent(USER_AGENT)
            .timeout(REQUEST_TIMEOUT)
            // Follow redirects only within the same origin, so the token
            // never goes anywhere the allowlist didn't approve.
            .redirect(redirect::Policy::custom(|attempt| {
                let same_origin = attempt
                    .previous()
                    .last()
                    .is_some_and(|previous| previous.origin() == attempt.url().origin());
                if same_origin && attempt.previous().len() <= MAX_REDIRECTS {
                    attempt.follow()
                } else {
                    attempt.stop()
                }
            }))
            .build()
            .expect("HTTP client for the token vault");
        Self {
            store: Mutex::new(None),
            pending: Mutex::new(HashMap::new()),
            refresh: Mutex::new(()),
            http,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "snake_case")]
pub enum VaultError {
    /// No tokens for this connection: connect (again).
    NotConnected(String),
    /// Tokens expired and couldn't be refreshed: reconnect.
    Unauthorized(String),
    /// The URL isn't one of the integration's APIs.
    Forbidden(String),
    Network(String),
    Storage(String),
    Invalid(String),
}

/// "github" or "github#pending" → ("github", pending?).
fn parse_connection(connection: &str) -> Result<(&str, bool, &'static Provider), VaultError> {
    let (integration, pending) = match connection.strip_suffix(PENDING_SUFFIX) {
        Some(integration) => (integration, true),
        None => (connection, false),
    };
    let provider = provider(integration)
        .ok_or_else(|| VaultError::Invalid(format!("Unknown integration {integration:?}")))?;
    Ok((integration, pending, provider))
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or_default()
}

fn needs_refresh(tokens: &TokenSet, now: i64) -> bool {
    tokens
        .expires_at
        .is_some_and(|expires_at| expires_at - REFRESH_SKEW_MS <= now)
}

impl VaultState {
    async fn store(&self, app: &AppHandle) -> Result<MutexGuard<'_, Option<Store>>, VaultError> {
        let mut guard = self.store.lock().await;
        if guard.is_none() {
            *guard = Some(Store::open(app).await?);
        }
        Ok(guard)
    }

    async fn get(
        &self,
        app: &AppHandle,
        integration: &str,
        pending: bool,
    ) -> Result<StoredConnection, VaultError> {
        let found = if pending {
            self.pending.lock().await.get(integration).cloned()
        } else {
            let guard = self.store(app).await?;
            guard.as_ref().and_then(|s| s.data.connections.get(integration).cloned())
        };
        found.ok_or_else(|| VaultError::NotConnected("Account not connected.".into()))
    }

    async fn save(
        &self,
        app: &AppHandle,
        integration: &str,
        connection: StoredConnection,
    ) -> Result<(), VaultError> {
        let mut guard = self.store(app).await?;
        let store = guard.as_mut().expect("store is loaded");
        store.data.connections.insert(integration.to_string(), connection);
        store.persist()
    }

    /// Replaces the tokens only if the connection still exists (it may have
    /// been disconnected while a refresh was running).
    async fn update_tokens(
        &self,
        app: &AppHandle,
        integration: &str,
        pending: bool,
        tokens: TokenSet,
    ) -> Result<(), VaultError> {
        if pending {
            if let Some(entry) = self.pending.lock().await.get_mut(integration) {
                entry.tokens = tokens;
            }
            return Ok(());
        }
        let mut guard = self.store(app).await?;
        let store = guard.as_mut().expect("store is loaded");
        match store.data.connections.get_mut(integration) {
            Some(entry) => {
                entry.tokens = tokens;
                store.persist()
            }
            None => Ok(()),
        }
    }

    /// A valid access token, refreshed when it's (about to be) expired.
    async fn access_token(
        &self,
        app: &AppHandle,
        integration: &str,
        pending: bool,
        provider: &Provider,
    ) -> Result<String, VaultError> {
        let current = self.get(app, integration, pending).await?;
        if !needs_refresh(&current.tokens, now_ms()) {
            return Ok(current.tokens.access_token);
        }

        let _refreshing = self.refresh.lock().await;
        // Another request may have refreshed while this one waited.
        let current = self.get(app, integration, pending).await?;
        if !needs_refresh(&current.tokens, now_ms()) {
            return Ok(current.tokens.access_token);
        }
        let Some(refresh_token) = current.tokens.refresh_token.clone() else {
            return Err(VaultError::Unauthorized(
                "Session expired. Reconnect the account.".into(),
            ));
        };
        let refreshed = self
            .token_request(
                provider,
                &current.client,
                &[("grant_type", "refresh_token"), ("refresh_token", &refresh_token)],
                &current.tokens.scopes,
            )
            .await
            .map_err(|e| match e {
                TokenError::Network(message) => VaultError::Network(message),
                TokenError::Rejected(message) => {
                    VaultError::Unauthorized(format!("Could not refresh access: {message}"))
                }
            })?;
        let tokens = TokenSet {
            // Some providers don't rotate refresh tokens: keep the old one.
            refresh_token: refreshed.refresh_token.or(Some(refresh_token)),
            ..refreshed
        };
        let access_token = tokens.access_token.clone();
        self.update_tokens(app, integration, pending, tokens).await?;
        Ok(access_token)
    }

    async fn token_request(
        &self,
        provider: &Provider,
        client: &ClientCredentials,
        params: &[(&str, &str)],
        fallback_scopes: &[String],
    ) -> Result<TokenSet, TokenError> {
        let mut form: Vec<(&str, &str)> = params.to_vec();
        form.push(("client_id", &client.client_id));
        // Public clients (Microsoft) must not send a secret at all.
        if !client.client_secret.is_empty() {
            form.push(("client_secret", &client.client_secret));
        }
        let response = self
            .http
            .post(provider.token_endpoint.ok_or_else(|| {
                TokenError::Rejected("This integration signs in with a pasted token.".into())
            })?)
            .header(ACCEPT, "application/json")
            .form(&form)
            .send()
            .await
            .map_err(|e| TokenError::Network(without_url(e).to_string()))?;
        let status = response.status().as_u16();
        let body = response
            .text()
            .await
            .map_err(|e| TokenError::Network(without_url(e).to_string()))?;
        parse_token_response(status, &body, fallback_scopes, now_ms())
    }
}

/// reqwest errors include the URL; token endpoint URLs carry nothing secret,
/// but API URLs can carry mail search queries. Keep messages short.
fn without_url(error: reqwest::Error) -> reqwest::Error {
    error.without_url()
}

#[derive(Debug, PartialEq)]
enum TokenError {
    Network(String),
    Rejected(String),
}

fn parse_token_response(
    status: u16,
    body: &str,
    fallback_scopes: &[String],
    now: i64,
) -> Result<TokenSet, TokenError> {
    let json: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    // GitHub reports errors with HTTP 200 and an `error` field.
    if let Some(error) = json.get("error").and_then(Value::as_str) {
        let description = json.get("error_description").and_then(Value::as_str);
        return Err(TokenError::Rejected(match description {
            Some(description) => format!("{error}: {description}"),
            None => error.to_string(),
        }));
    }
    if !(200..300).contains(&status) {
        return Err(TokenError::Rejected(format!(
            "token_request_failed: HTTP {status}"
        )));
    }
    let access_token = json
        .get("access_token")
        .and_then(Value::as_str)
        .filter(|t| !t.is_empty())
        .ok_or_else(|| TokenError::Rejected("invalid_token_response".into()))?;
    let expires_in = match json.get("expires_in") {
        Some(Value::Number(n)) => n.as_f64(),
        Some(Value::String(s)) => s.parse().ok(),
        _ => None,
    };
    // GitHub separates scopes with commas, everyone else with spaces.
    let scopes = json
        .get("scope")
        .and_then(Value::as_str)
        .map(|s| {
            s.split(|c: char| c.is_whitespace() || c == ',')
                .filter(|s| !s.is_empty())
                .map(str::to_string)
                .collect::<Vec<_>>()
        })
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| fallback_scopes.to_vec());
    Ok(TokenSet {
        access_token: access_token.to_string(),
        refresh_token: json
            .get("refresh_token")
            .and_then(Value::as_str)
            .map(str::to_string),
        expires_at: expires_in.map(|secs| now + (secs * 1000.0) as i64),
        scopes,
    })
}

/// Request headers the webview may set. Credentials and hop-by-hop headers
/// are the vault's business.
fn allowed_request_header(name: &str) -> bool {
    !matches!(
        name.to_ascii_lowercase().as_str(),
        "authorization"
            | "cookie"
            | "host"
            | "origin"
            | "referer"
            | "content-length"
            | "connection"
            | "transfer-encoding"
            | "proxy-authorization"
    )
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

/// What the webview learns about tokens: never the tokens themselves.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenInfo {
    /// Connection id to use for requests until `vault_commit`.
    connection: String,
    scopes: Vec<String>,
    expires_at: Option<i64>,
}

#[derive(Serialize)]
pub struct ProviderResponse {
    status: u16,
    headers: Vec<(String, String)>,
    body: String,
}

/// Tokens stored by the webview before the vault existed.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedTokens {
    access_token: String,
    refresh_token: Option<String>,
    expires_at: Option<i64>,
    scopes: Vec<String>,
}

/// Exchanges an authorization code. The tokens go to a pending slot
/// (`<integration>#pending`) until `vault_commit`.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn vault_exchange_code(
    vault: State<'_, VaultState>,
    integration: String,
    client: ClientCredentials,
    code: String,
    code_verifier: Option<String>,
    redirect_uri: String,
    fallback_scopes: Vec<String>,
) -> Result<TokenInfo, VaultError> {
    let (integration, _, provider) = parse_connection(&integration)?;
    let mut params = vec![
        ("grant_type", "authorization_code"),
        ("code", code.as_str()),
        ("redirect_uri", redirect_uri.as_str()),
    ];
    if let Some(verifier) = code_verifier.as_deref() {
        params.push(("code_verifier", verifier));
    }
    let tokens = vault
        .token_request(provider, &client, &params, &fallback_scopes)
        .await
        .map_err(|e| match e {
            TokenError::Network(message) => VaultError::Network(message),
            TokenError::Rejected(message) => VaultError::Unauthorized(message),
        })?;
    let info = TokenInfo {
        connection: format!("{integration}{PENDING_SUFFIX}"),
        scopes: tokens.scopes.clone(),
        expires_at: tokens.expires_at,
    };
    vault
        .pending
        .lock()
        .await
        .insert(integration.to_string(), StoredConnection { tokens, client });
    Ok(info)
}

/// Limits on a pasted token: what an API token looks like, nothing more.
const MAX_PASTED_TOKEN_LEN: usize = 4096;

/// Pure: the pasted token, trimmed, if it could be one (no spaces or
/// control characters, which would break or forge the header).
fn pasted_token(token: &str) -> Result<String, VaultError> {
    let token = token.trim();
    if token.is_empty() {
        return Err(VaultError::Invalid("Paste a token first.".into()));
    }
    if token.len() > MAX_PASTED_TOKEN_LEN
        || token.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err(VaultError::Invalid("That doesn't look like an API token.".into()));
    }
    Ok(token.to_string())
}

/// Keeps a token the user pasted (integrations without OAuth) as the
/// pending connection, like a code exchange would. It never leaves the vault.
#[tauri::command]
pub async fn vault_stage_token(
    vault: State<'_, VaultState>,
    integration: String,
    token: String,
) -> Result<TokenInfo, VaultError> {
    let (integration, _, provider) = parse_connection(&integration)?;
    if provider.token_endpoint.is_some() {
        return Err(VaultError::Invalid(format!("{integration} signs in with OAuth.")));
    }
    if provider.login_endpoint.is_some() {
        return Err(VaultError::Invalid(format!("{integration} signs in with email and password.")));
    }
    stage_pending(&vault, integration, pasted_token(&token)?).await
}

/// Keeps `token` as the integration's pending connection (no expiry, no
/// refresh), until `vault_commit` or `vault_discard`.
async fn stage_pending(
    vault: &VaultState,
    integration: &str,
    access_token: String,
) -> Result<TokenInfo, VaultError> {
    let tokens = TokenSet {
        access_token,
        refresh_token: None,
        expires_at: None,
        scopes: Vec::new(),
    };
    let info = TokenInfo {
        connection: format!("{integration}{PENDING_SUFFIX}"),
        scopes: Vec::new(),
        expires_at: None,
    };
    let client = ClientCredentials {
        client_id: String::new(),
        client_secret: String::new(),
    };
    vault
        .pending
        .lock()
        .await
        .insert(integration.to_string(), StoredConnection { tokens, client });
    Ok(info)
}

/// Limits on what a sign-in form may send: plausible, nothing more.
const MAX_USERNAME_LEN: usize = 320;
const MAX_PASSWORD_LEN: usize = 1024;

/// Pure: the token from a login response, or why there is none.
fn parse_login_response(status: u16, body: &str) -> Result<String, VaultError> {
    if status == 401 || status == 403 {
        return Err(VaultError::Unauthorized(
            "The email or password was not accepted.".into(),
        ));
    }
    if !(200..300).contains(&status) {
        return Err(VaultError::Unauthorized(format!("Sign-in failed: HTTP {status}")));
    }
    let json: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let token = json
        .get("token")
        .and_then(Value::as_str)
        .ok_or_else(|| VaultError::Unauthorized("The sign-in response had no token.".into()))?;
    pasted_token(token).map_err(|_| VaultError::Unauthorized("The sign-in response had no usable token.".into()))
}

/// Signs in with the user's email and password at the integration's fixed
/// login endpoint and keeps the token it returns as the pending connection.
/// The password is sent once and never stored.
#[tauri::command]
pub async fn vault_stage_login(
    vault: State<'_, VaultState>,
    integration: String,
    username: String,
    password: String,
) -> Result<TokenInfo, VaultError> {
    let (integration, _, provider) = parse_connection(&integration)?;
    let endpoint = provider.login_endpoint.ok_or_else(|| {
        VaultError::Invalid(format!("{integration} doesn't sign in with email and password."))
    })?;
    let username = username.trim();
    if username.is_empty() || password.is_empty() {
        return Err(VaultError::Invalid("Enter your email and password.".into()));
    }
    if username.len() > MAX_USERNAME_LEN || password.len() > MAX_PASSWORD_LEN {
        return Err(VaultError::Invalid("That email or password is too long.".into()));
    }
    let body = serde_json::json!({ "username": username, "password": password }).to_string();
    let response = vault
        .http
        .post(endpoint)
        .header(ACCEPT, "application/json")
        .header(CONTENT_TYPE, "application/json")
        .body(body)
        .send()
        .await
        .map_err(|e| VaultError::Network(without_url(e).to_string()))?;
    let status = response.status().as_u16();
    let text = response
        .text()
        .await
        .map_err(|e| VaultError::Network(without_url(e).to_string()))?;
    let token = parse_login_response(status, &text)?;
    stage_pending(&vault, integration, token).await
}

/// Makes the pending connection the integration's connection.
#[tauri::command]
pub async fn vault_commit(
    app: AppHandle,
    vault: State<'_, VaultState>,
    integration: String,
) -> Result<(), VaultError> {
    let (integration, _, _) = parse_connection(&integration)?;
    let pending = vault
        .pending
        .lock()
        .await
        .remove(integration)
        .ok_or_else(|| VaultError::NotConnected("Nothing to commit.".into()))?;
    vault.save(&app, integration, pending).await
}

/// Drops a pending connection (connecting failed half-way).
#[tauri::command]
pub async fn vault_discard(
    vault: State<'_, VaultState>,
    integration: String,
) -> Result<(), VaultError> {
    let (integration, _, _) = parse_connection(&integration)?;
    vault.pending.lock().await.remove(integration);
    Ok(())
}

/// Forgets the integration's tokens (disconnect).
#[tauri::command]
pub async fn vault_remove(
    app: AppHandle,
    vault: State<'_, VaultState>,
    integration: String,
) -> Result<(), VaultError> {
    let (integration, _, _) = parse_connection(&integration)?;
    vault.pending.lock().await.remove(integration);
    let mut guard = vault.store(&app).await?;
    let store = guard.as_mut().expect("store is loaded");
    if store.data.connections.remove(integration).is_some() {
        store.persist()?;
    }
    Ok(())
}

/// One-time move of tokens the webview stored before the vault existed.
#[tauri::command]
pub async fn vault_import(
    app: AppHandle,
    vault: State<'_, VaultState>,
    integration: String,
    tokens: ImportedTokens,
    client: ClientCredentials,
) -> Result<(), VaultError> {
    let (integration, _, _) = parse_connection(&integration)?;
    let tokens = TokenSet {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: tokens.expires_at,
        scopes: tokens.scopes,
    };
    vault
        .save(&app, integration, StoredConnection { tokens, client })
        .await
}

/// `GET url` with the connection's token, if `url` is one of its APIs.
#[tauri::command]
pub async fn vault_request(
    app: AppHandle,
    vault: State<'_, VaultState>,
    connection: String,
    url: String,
    headers: Vec<(String, String)>,
) -> Result<ProviderResponse, VaultError> {
    let (integration, pending, provider) = parse_connection(&connection)?;
    let url = Url::parse(&url).map_err(|e| VaultError::Invalid(e.to_string()))?;
    if !provider.allows(&url) {
        return Err(VaultError::Forbidden(format!(
            "{} is not an API of {integration}",
            url.origin().ascii_serialization()
        )));
    }

    let mut request = vault.http.get(url);
    for (name, value) in headers {
        if !allowed_request_header(&name) {
            continue;
        }
        let name = HeaderName::from_bytes(name.as_bytes())
            .map_err(|_| VaultError::Invalid(format!("Invalid header name {name:?}")))?;
        let value = HeaderValue::from_str(&value)
            .map_err(|_| VaultError::Invalid(format!("Invalid value for header {name}")))?;
        request = request.header(name, value);
    }

    let token = vault
        .access_token(&app, integration, pending, provider)
        .await?;
    let response = request
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| VaultError::Network(without_url(e).to_string()))?;

    let status = response.status().as_u16();
    let headers = response
        .headers()
        .iter()
        .filter(|(name, _)| *name != SET_COOKIE)
        .filter_map(|(name, value)| Some((name.to_string(), value.to_str().ok()?.to_string())))
        .collect();
    let body = response
        .text()
        .await
        .map_err(|e| VaultError::Network(without_url(e).to_string()))?;
    Ok(ProviderResponse {
        status,
        headers,
        body,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn allowed(integration: &str, url: &str) -> bool {
        provider(integration)
            .unwrap()
            .allows(&Url::parse(url).unwrap())
    }

    #[test]
    fn accepts_only_plausible_pasted_tokens() {
        assert_eq!(pasted_token("  vcp_abc123 \n").ok(), Some("vcp_abc123".into()));
        assert!(pasted_token("").is_err());
        assert!(pasted_token("   ").is_err());
        assert!(pasted_token("abc def").is_err());
        assert!(pasted_token("abc\r\nX-Injected: 1").is_err());
        assert!(pasted_token(&"a".repeat(MAX_PASTED_TOKEN_LEN + 1)).is_err());
        // Only integrations without OAuth take pasted tokens.
        assert!(provider("vercel").unwrap().token_endpoint.is_none());
        assert!(provider("github").unwrap().token_endpoint.is_some());
    }

    #[test]
    fn allows_only_the_integrations_own_apis() {
        assert!(allowed("github", "https://api.github.com/user"));
        assert!(allowed("gmail", "https://gmail.googleapis.com/gmail/v1/users/me/profile"));
        assert!(allowed("google-calendar", "https://www.googleapis.com/calendar/v3/users/me/calendarList"));
        assert!(allowed("outlook-calendar", "https://graph.microsoft.com/v1.0/me"));
        assert!(allowed("sentry", "https://sentry.io/api/0/organizations/"));
        assert!(allowed("sentry", "https://de.sentry.io/api/0/organizations/acme/issues/"));
        assert!(allowed("vercel", "https://api.vercel.com/v2/user"));
        assert!(allowed("vercel", "https://api.vercel.com/v6/deployments?projectId=p&teamId=t"));
        assert!(allowed("vercel", "https://api.vercel.com/v9/projects?limit=100"));
        assert!(allowed("uptimerobot", "https://api.uptimerobot.com/v3/monitors?limit=200&cursor=1234"));
        assert!(allowed("uptimerobot", "https://api.uptimerobot.com/v3/incidents?started_after=2026-12-08T00%3A00%3A00.000Z&limit=50"));
        assert!(allowed("uptimerobot", "https://api.uptimerobot.com/v3/user/me"));

        assert!(allowed("crewmeister", "https://api.crewmeister.com/api/v3/timetracking/stamps?sort=-timestamp"));
        assert!(allowed("crewmeister", "https://api.crewmeister.com/api/v3/absencemanager/absences"));
        assert!(allowed("crewmeister", "https://api.crewmeister.com/api/v3/platform-app/users?size=1"));

        // Another integration's API.
        assert!(!allowed("github", "https://api.atlassian.com/me"));
        // Other paths on a shared host.
        assert!(!allowed("google-calendar", "https://www.googleapis.com/drive/v3/files"));
        assert!(!allowed("sentry", "https://sentry.io/settings/"));
        // UptimeRobot: the two lists and the account only, not a monitor's
        // settings (HTTP credentials), alert contacts or the v2 API.
        assert!(!allowed("uptimerobot", "https://api.uptimerobot.com/v3/monitors/1"));
        assert!(!allowed("uptimerobot", "https://api.uptimerobot.com/v3/user/alert-contacts"));
        assert!(!allowed("uptimerobot", "https://api.uptimerobot.com/v3/alert-contacts"));
        assert!(!allowed("uptimerobot", "https://api.uptimerobot.com/v2/getMonitors"));
        assert!(!allowed("uptimerobot", "https://uptimerobot.com/v3/monitors"));
        // Vercel: exact paths only, never the token endpoint or a project's env.
        assert!(!allowed("vercel", "https://api.vercel.com/login/oauth/token"));
        assert!(!allowed("vercel", "https://api.vercel.com/v9/projects/p/env"));
        assert!(!allowed("vercel", "https://api.vercel.com/v10/projects/p/env"));
        assert!(!allowed("vercel", "https://api.vercel.com/v2/teams/t/members"));
        assert!(!allowed("vercel", "https://vercel.com/v2/user"));
        // Crewmeister: never its login, other users' tokens or settings.
        assert!(!allowed("crewmeister", "https://api.crewmeister.com/api/v3/auth/user/"));
        assert!(!allowed("crewmeister", "https://api.crewmeister.com/api/v3/platform-app/user-authentication-tokens"));
        assert!(!allowed("crewmeister", "https://api.crewmeister.com/api/v3/platform-app/users/1/tokens"));
        assert!(!allowed("crewmeister", "https://api.crewmeister.com/api/v3/notifications/user-push-tokens"));
        assert!(!allowed("crewmeister", "https://api.crewmeister-stage.com/api/v3/timetracking/stamps"));
        // Look-alike hosts.
        assert!(!allowed("github", "https://api.github.com.evil.example/user"));
        assert!(!allowed("sentry", "https://evilsentry.io/api/0/"));
        assert!(!allowed("sentry", "https://sentry.io.evil.example/api/0/"));
        assert!(!allowed("github", "https://evil.example@api.github.com/user"));
        // Scheme and port.
        assert!(!allowed("github", "http://api.github.com/user"));
        assert!(!allowed("github", "https://api.github.com:8443/user"));
        // Dot segments are resolved before the check.
        assert!(!allowed("google-calendar", "https://www.googleapis.com/calendar/../drive/v3/files"));
    }

    #[test]
    fn takes_only_the_token_from_login_responses() {
        assert_eq!(
            parse_login_response(200, r#"{"token":"eyJ.abc.def"}"#).ok(),
            Some("eyJ.abc.def".into())
        );
        assert!(matches!(
            parse_login_response(401, r#"{"message":"bad credentials"}"#),
            Err(VaultError::Unauthorized(_))
        ));
        assert!(parse_login_response(500, "").is_err());
        assert!(parse_login_response(200, r#"{"no":"token"}"#).is_err());
        assert!(parse_login_response(200, r#"{"token":"a b\r\nX-Injected: 1"}"#).is_err());
        // Only Crewmeister signs in with a password; it takes no pasted token.
        assert!(provider("crewmeister").unwrap().login_endpoint.is_some());
        assert!(provider("crewmeister").unwrap().token_endpoint.is_none());
        assert!(provider("vercel").unwrap().login_endpoint.is_none());
    }

    #[test]
    fn knows_only_listed_integrations() {
        assert!(parse_connection("github").is_ok());
        assert!(matches!(parse_connection("github#pending"), Ok(("github", true, _))));
        assert!(parse_connection("evil").is_err());
        assert!(parse_connection("evil#pending").is_err());
    }

    #[test]
    fn strips_credentials_from_webview_headers() {
        assert!(allowed_request_header("Accept"));
        assert!(allowed_request_header("If-None-Match"));
        assert!(allowed_request_header("X-GitHub-Api-Version"));
        assert!(!allowed_request_header("Authorization"));
        assert!(!allowed_request_header("cookie"));
        assert!(!allowed_request_header("Host"));
    }

    #[test]
    fn parses_token_responses() {
        let scopes = vec!["read".to_string()];
        assert_eq!(
            parse_token_response(
                200,
                r#"{"access_token":"at","refresh_token":"rt","expires_in":3600,"scope":"a,b"}"#,
                &scopes,
                1_000,
            ),
            Ok(TokenSet {
                access_token: "at".into(),
                refresh_token: Some("rt".into()),
                expires_at: Some(1_000 + 3_600_000),
                scopes: vec!["a".into(), "b".into()],
            })
        );
        // String expires_in, space-separated scopes.
        let tokens =
            parse_token_response(200, r#"{"access_token":"at","expires_in":"60","scope":"x y"}"#, &scopes, 0)
                .unwrap();
        assert_eq!(tokens.expires_at, Some(60_000));
        assert_eq!(tokens.scopes, vec!["x", "y"]);
        // No expiry, no scope: doesn't expire, requested scopes.
        let tokens = parse_token_response(200, r#"{"access_token":"at"}"#, &scopes, 0).unwrap();
        assert_eq!(tokens.expires_at, None);
        assert_eq!(tokens.refresh_token, None);
        assert_eq!(tokens.scopes, scopes);
    }

    #[test]
    fn reports_token_errors() {
        // GitHub: error with HTTP 200.
        assert_eq!(
            parse_token_response(
                200,
                r#"{"error":"bad_verification_code","error_description":"expired"}"#,
                &[],
                0
            ),
            Err(TokenError::Rejected("bad_verification_code: expired".into()))
        );
        assert_eq!(
            parse_token_response(502, "bad gateway", &[], 0),
            Err(TokenError::Rejected("token_request_failed: HTTP 502".into()))
        );
        assert_eq!(
            parse_token_response(200, r#"{"access_token":""}"#, &[], 0),
            Err(TokenError::Rejected("invalid_token_response".into()))
        );
    }

    #[test]
    fn refreshes_shortly_before_expiry() {
        let tokens = |expires_at| TokenSet {
            access_token: "at".into(),
            refresh_token: None,
            expires_at,
            scopes: vec![],
        };
        assert!(!needs_refresh(&tokens(None), 0));
        assert!(!needs_refresh(&tokens(Some(120_000)), 0));
        assert!(needs_refresh(&tokens(Some(60_000)), 0));
        assert!(needs_refresh(&tokens(Some(0)), 10));
    }

    #[test]
    fn encrypts_the_vault() {
        let cipher = Aes256Gcm::new(&[7u8; 32].into());
        let mut data = VaultData::default();
        data.connections.insert(
            "github".into(),
            StoredConnection {
                tokens: TokenSet {
                    access_token: "secret-token".into(),
                    refresh_token: None,
                    expires_at: None,
                    scopes: vec![],
                },
                client: ClientCredentials {
                    client_id: "id".into(),
                    client_secret: String::new(),
                },
            },
        );
        let bytes = encrypt(&cipher, &serde_json::to_vec(&data).unwrap()).unwrap();
        assert!(!String::from_utf8_lossy(&bytes).contains("secret-token"));
        let back = decrypt(&cipher, &bytes).unwrap();
        assert_eq!(back.connections["github"].tokens.access_token, "secret-token");
        // Another key can't read it.
        assert!(decrypt(&Aes256Gcm::new(&[8u8; 32].into()), &bytes).is_none());
    }
}

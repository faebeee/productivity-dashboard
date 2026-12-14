/**
 * The only URLs the webview may call directly: LLM providers (a local
 * Ollama included) and the usage APIs of the AI usage page (Claude's and
 * Ollama's are under the hosts above; GitHub's are the signed-in user and
 * their billing reports only). Patterns use Tauri's syntax (`*` matches anything,
 * including `/`).
 *
 * Provider APIs and OAuth token endpoints are deliberately not here: only
 * the native token vault calls them, with hosts fixed per integration in
 * `apps/desktop/src-tauri/src/vault.rs`. Adding an integration means adding
 * its API hosts and token endpoint there.
 *
 * Enforced by the desktop app's HTTP capability
 * (`apps/desktop/src-tauri/capabilities/default.json`, kept in sync by a
 * test).
 */
export const WEBVIEW_URL_PATTERNS = [
	"https://api.anthropic.com/v1/*",
	"https://ollama.com/api/*",
	"https://models.github.ai/inference/*",
	"http://127.0.0.1:11434/api/*",
	"https://api.github.com/user",
	"https://api.github.com/users/*/settings/billing/*",
] as const;

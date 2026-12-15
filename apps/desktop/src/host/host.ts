import type { SqlDriver } from "@dashboard/platform/db/driver";
import { fromBase64Url } from "@dashboard/platform/encoding";
import {
	BrowserAuthError,
	type BrowserAuthErrorKind,
	type GitOutput,
	type Host,
	type LocalFolder,
	type LocalFolders,
	type TokenVault,
	TokenVaultError,
	type TokenVaultErrorKind,
} from "@dashboard/platform/host";
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { openUrl } from "@tauri-apps/plugin-opener";
import Database from "@tauri-apps/plugin-sql";
import { createTauriDesktopShell } from "./desktop";
import { withoutOrigin } from "./fetch";

/**
 * Host implementation for the Tauri shell. The only module that imports
 * `@tauri-apps/*`; the Rust side lives in `src-tauri/src/`.
 */

/** Relative to the app's config directory (see tauri-plugin-sql). */
const DATABASE_URL = "sqlite:dashboard.db";

export interface TauriHostOptions {
	/** In-app navigation, used by native menus (tray). */
	navigate: (path: string) => void;
}

export function createTauriHost({ navigate }: TauriHostOptions): Host {
	const openExternal = (url: string) => openUrl(url);
	return {
		fetch: withoutOrigin(tauriFetch),
		builtInOAuthClients: __BUILT_IN_OAUTH_CLIENTS__,
		appVersion: __APP_VERSION__,

		async openDatabase() {
			return createPluginSqlDriver(await Database.load(DATABASE_URL));
		},

		async loadEncryptionKey() {
			return fromBase64Url(await invoke<string>("encryption_key"));
		},

		async authorizeInBrowser({ url, port, callbackPath, timeoutSeconds }) {
			try {
				const redirect = await invoke<string>("oauth_authorize", {
					url: url.toString(),
					port,
					path: callbackPath,
					timeoutSecs: timeoutSeconds,
				});
				return new URL(redirect);
			} catch (cause) {
				throw toBrowserAuthError(cause);
			}
		},

		async cancelAuthorization() {
			await invoke("oauth_cancel");
		},

		tokenVault: createTauriTokenVault(),

		openExternal,

		desktop: createTauriDesktopShell({ navigate, openExternal }),

		localFolders: createTauriLocalFolders(),
	};
}

/** Folders and git, see src-tauri/src/local_folders.rs. */
function createTauriLocalFolders(): LocalFolders {
	const call = async <T>(
		command: string,
		args: Record<string, unknown> = {},
	) => {
		try {
			return await invoke<T>(command, args);
		} catch (cause) {
			throw new Error(typeof cause === "string" ? cause : String(cause));
		}
	};
	return {
		list: () => call<LocalFolder[]>("local_folders_list"),
		add: () => call<string | null>("local_folders_add"),
		remove: (folder) => call<void>("local_folders_remove", { folder }),
		git: (repo, query) => call<GitOutput>("local_git", { repo, query }),
		open: (repo, target) => call<void>("local_open", { repo, target }),
	};
}

/** The token vault in the Rust process, see src-tauri/src/vault.rs. */
function createTauriTokenVault(): TokenVault {
	const call = async <T>(command: string, args: Record<string, unknown>) => {
		try {
			return await invoke<T>(command, args);
		} catch (cause) {
			throw toTokenVaultError(cause);
		}
	};
	const date = (ms: number | null) => (ms === null ? null : new Date(ms));

	return {
		async exchangeCode({ integrationId, code, codeVerifier, request }) {
			const info = await call<{
				connection: string;
				scopes: string[];
				expiresAt: number | null;
			}>("vault_exchange_code", {
				integration: integrationId,
				client: request.credentials,
				code,
				codeVerifier,
				redirectUri: request.redirectUri,
				fallbackScopes: request.scopes,
			});
			return { ...info, expiresAt: date(info.expiresAt) };
		},

		async stageToken({ integrationId, token }) {
			const info = await call<{
				connection: string;
				scopes: string[];
				expiresAt: number | null;
			}>("vault_stage_token", { integration: integrationId, token });
			return { ...info, expiresAt: date(info.expiresAt) };
		},

		async stageLogin({ integrationId, username, password }) {
			const info = await call<{
				connection: string;
				scopes: string[];
				expiresAt: number | null;
			}>("vault_stage_login", {
				integration: integrationId,
				username,
				password,
			});
			return { ...info, expiresAt: date(info.expiresAt) };
		},

		commit: (integration) => call("vault_commit", { integration }),
		discard: (integration) => call("vault_discard", { integration }),
		remove: (integration) => call("vault_remove", { integration }),

		importTokens: ({ integrationId, tokens, credentials }) =>
			call("vault_import", {
				integration: integrationId,
				tokens: {
					...tokens,
					expiresAt: tokens.expiresAt?.getTime() ?? null,
				},
				client: credentials,
			}),

		async fetch(connection, input, init) {
			const response = await call<{
				status: number;
				headers: [string, string][];
				body: string;
			}>("vault_request", {
				connection,
				url: String(input),
				headers: [...new Headers(init?.headers).entries()],
			});
			// 204/304 responses can't carry a body.
			const nullBody = [101, 204, 205, 304].includes(response.status);
			return new Response(nullBody ? null : response.body, {
				status: response.status,
				headers: response.headers,
			});
		},
	};
}

/** Rust serializes errors as `{ kind, message }`, see vault.rs. */
function toTokenVaultError(cause: unknown): TokenVaultError {
	const kinds: TokenVaultErrorKind[] = [
		"not_connected",
		"unauthorized",
		"forbidden",
		"network",
		"storage",
		"invalid",
	];
	if (typeof cause === "object" && cause !== null && "kind" in cause) {
		const { kind, message } = cause as { kind: string; message?: string };
		if (kinds.includes(kind as TokenVaultErrorKind)) {
			return new TokenVaultError(kind as TokenVaultErrorKind, message ?? kind);
		}
	}
	return new TokenVaultError("invalid", String(cause));
}

function createPluginSqlDriver(db: Database): SqlDriver {
	return {
		async execute(sql, params) {
			await db.execute(sql, params);
		},
		async select(sql, params) {
			// The plugin returns objects keyed by column, in SELECT order.
			const rows = await db.select<Record<string, unknown>[]>(sql, params);
			return rows.map((row) => Object.values(row));
		},
	};
}

/** Rust serializes errors as `{ kind, message }`, see oauth_loopback.rs. */
function toBrowserAuthError(cause: unknown): BrowserAuthError {
	const kinds: BrowserAuthErrorKind[] = [
		"cancelled",
		"timeout",
		"port_unavailable",
		"browser",
		"io",
	];
	if (typeof cause === "object" && cause !== null && "kind" in cause) {
		const { kind, message } = cause as { kind: string; message?: string };
		if (kinds.includes(kind as BrowserAuthErrorKind)) {
			return new BrowserAuthError(
				kind as BrowserAuthErrorKind,
				message ?? kind,
			);
		}
	}
	return new BrowserAuthError("io", String(cause));
}

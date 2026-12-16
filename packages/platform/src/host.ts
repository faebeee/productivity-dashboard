import type {
	OAuthClientCredentials,
	OAuthTokenRequest,
} from "@dashboard/core/oauth";
import type { SqlDriver } from "./db/driver";

export type FetchFn = typeof fetch;

/**
 * Everything the app needs from the machine it runs on. The rest of
 * `@dashboard/platform` depends only on this port. `apps/desktop` adapts
 * it to Tauri; another shell (Electron, a test harness…) only has to
 * implement this interface.
 */
export interface Host {
	/** fetch without browser CORS restrictions (LLM providers). */
	fetch: FetchFn;
	/** Opens the local SQLite database (migrations are applied by the caller). */
	openDatabase(): Promise<SqlDriver>;
	/**
	 * 32-byte key for what the app encrypts itself (API cache, summaries,
	 * client secrets, LLM keys), created on first use. OAuth tokens are not
	 * among them: they live in `tokenVault`.
	 */
	loadEncryptionKey(): Promise<Uint8Array>;
	/**
	 * OAuth apps that ship with the build, keyed by OAuthClientRef.id (e.g.
	 * "github"). Used when the user hasn't saved their own.
	 */
	builtInOAuthClients?: Readonly<Record<string, OAuthClientCredentials>>;
	/** The app's version, e.g. "0.1.0" (shown in the sidebar). */
	appVersion?: string;
	/** Holds OAuth tokens outside this code and makes the API calls with them. */
	tokenVault: TokenVault;
	/**
	 * Opens `url` in the system browser and waits on the loopback listener
	 * (127.0.0.1:`port`) for the provider's redirect to `callbackPath`.
	 * Resolves with the full redirect URL, including `code`/`state`.
	 */
	authorizeInBrowser(input: {
		url: URL;
		port: number;
		callbackPath: string;
		timeoutSeconds: number;
	}): Promise<URL>;
	/** Aborts a pending `authorizeInBrowser` (it rejects with "cancelled"). */
	cancelAuthorization(): Promise<void>;
	/** Opens a link in the system browser instead of the app window. */
	openExternal(url: string): Promise<void>;
	/** Native app integration: menu bar, Dock, notifications, login item. */
	desktop: DesktopShell;
	/**
	 * Git repositories in folders on this computer. Absent where the shell
	 * can't read the disk (the UI says so).
	 */
	localFolders?: LocalFolders;
}

/** A folder the user added, and the git repositories found in it. */
export interface LocalFolder {
	path: string;
	/** False when it was moved or deleted since it was added. */
	exists: boolean;
	/** The folder itself when it is a repository, else the ones below it. */
	repos: { path: string; name: string }[];
}

/** The read-only git commands the app may run (fixed arguments each). */
export type GitQuery =
	| { kind: "status" }
	| { kind: "diff-stat" }
	| { kind: "last-commit" }
	| { kind: "unpushed" }
	| { kind: "recent-branches" }
	| { kind: "user-email" }
	| { kind: "recent-commits"; days: number }
	| { kind: "local-only-commits" }
	| { kind: "file-diff"; file: string; untracked: boolean };

export interface GitOutput {
	/** git succeeded (a diff with changes counts). */
	ok: boolean;
	stdout: string;
	stderr: string;
	/** The output was cut (a huge diff). */
	truncated: boolean;
}

/**
 * Folders with git repositories. Folders are only added through the
 * shell's own folder picker, and git only runs inside them, so this code
 * can't read other places on disk.
 */
export interface LocalFolders {
	list(): Promise<LocalFolder[]>;
	/** Asks for a folder (native picker) and adds it; null when cancelled. */
	add(): Promise<string | null>;
	remove(folder: string): Promise<void>;
	git(repo: string, query: GitQuery): Promise<GitOutput>;
	/** Shows the repository in the file manager, or opens a terminal there. */
	open(repo: string, target: "finder" | "terminal"): Promise<void>;
}

/** What the menu-bar icon, its menu and the Dock badge show. */
export interface UrgentSummary {
	/** 0 hides the count and the badge. */
	count: number;
	/** Most urgent first; the shell may show only the first few. */
	items: { id: string; title: string; detail: string; url: string }[];
}

export type NotificationPermission = "granted" | "denied" | "default";

/** A desktop notification. */
export interface DesktopNotification {
	title: string;
	body: string;
	/** In-app path shown when the notification itself is clicked ("/digest"). */
	open?: string;
	/**
	 * Buttons. A press is reported to `onNotificationAction` listeners with
	 * the action id and `data`; the shell may show them in a menu.
	 */
	actions?: { id: string; title: string }[];
	/** Handed back with an action, e.g. which item a "Snooze" is about. */
	data?: Record<string, string>;
}

/** A button pressed on a notification. */
export interface NotificationAction {
	actionId: string;
	data: Record<string, string>;
}

/** What a shell can do. Shared UI adapts its wording and hides what's missing. */
export interface ShellCapabilities {
	/** "Open at login" can be toggled. */
	launchAtLogin: boolean;
	/** Global shortcuts also fire while the app is in the background. */
	backgroundShortcuts: boolean;
	/** The app keeps running with its window closed (menu bar, tray). */
	runsInBackground: boolean;
}

export interface DesktopShell {
	capabilities: ShellCapabilities;
	setUrgentSummary(summary: UrgentSummary): Promise<void>;
	notificationPermission(): Promise<NotificationPermission>;
	/** Asks the OS once; resolves with the resulting permission. */
	requestNotificationPermission(): Promise<NotificationPermission>;
	notify(notification: DesktopNotification): Promise<void>;
	/**
	 * Calls `handler` when a notification's button is pressed. A click on
	 * the notification itself is handled by the shell (it opens `open`).
	 * Returns a function that stops listening.
	 */
	onNotificationAction(
		handler: (action: NotificationAction) => void,
	): () => void;
	getLaunchAtLogin(): Promise<boolean>;
	setLaunchAtLogin(enabled: boolean): Promise<void>;
	/** Brings the (possibly hidden) main window to the front. */
	showWindow(): Promise<void>;
	/**
	 * A system-wide shortcut that works while the app is in the background,
	 * e.g. "Control+Alt+Space". Resolves with a function that removes it.
	 */
	registerGlobalShortcut(
		accelerator: string,
		onPress: () => void,
	): Promise<() => Promise<void>>;
	/** In-app updates; null when this build can't update itself. */
	updates: AppUpdates | null;
}

/** A newer version than the one running. */
export interface AvailableUpdate {
	version: string;
	/** The release notes (Markdown), if the release has any. */
	notes: string | null;
	date: Date | null;
}

export interface AppUpdates {
	/** The newest version, or null when this one is up to date. */
	check(): Promise<AvailableUpdate | null>;
	/**
	 * Downloads and installs the update `check` last found, then restarts
	 * the app. `onProgress` gets the downloaded fraction (null while the
	 * size is unknown).
	 */
	install(onProgress?: (fraction: number | null) => void): Promise<void>;
}

/** Tokens from before the token vault, moved into it once. */
export interface LegacyTokens {
	accessToken: string;
	refreshToken: string | null;
	expiresAt: Date | null;
	scopes: string[];
}

/** What a code exchange reveals: never the tokens themselves. */
export interface ExchangedConnection {
	/** Use for requests (to read the account) until `commit` or `discard`. */
	connection: string;
	scopes: string[];
	expiresAt: Date | null;
}

/**
 * OAuth tokens kept by the shell, out of reach of this code. It exchanges
 * codes, refreshes tokens and makes API requests with them, only to the
 * integration's own API hosts.
 */
export interface TokenVault {
	/** Exchanges the code; the tokens stay pending until `commit`. */
	exchangeCode(input: {
		integrationId: string;
		code: string;
		/** null when the provider doesn't use PKCE. */
		codeVerifier: string | null;
		request: OAuthTokenRequest;
	}): Promise<ExchangedConnection>;
	/**
	 * Keeps a token the user pasted (integrations with `tokenAuth`) as the
	 * pending connection, like `exchangeCode` does.
	 */
	stageToken(input: {
		integrationId: string;
		token: string;
	}): Promise<ExchangedConnection>;
	/**
	 * Signs in with email and password at the integration's fixed login
	 * endpoint (`tokenAuth.signIn: "password"`) and keeps the token it
	 * returns as the pending connection. The password is never stored.
	 */
	stageLogin(input: {
		integrationId: string;
		username: string;
		password: string;
	}): Promise<ExchangedConnection>;
	/** Makes the pending tokens the integration's tokens. */
	commit(integrationId: string): Promise<void>;
	/** Drops pending tokens (connecting failed half-way). */
	discard(integrationId: string): Promise<void>;
	/** Forgets the integration's tokens (disconnect). */
	remove(integrationId: string): Promise<void>;
	importTokens(input: {
		integrationId: string;
		tokens: LegacyTokens;
		credentials: OAuthClientCredentials;
	}): Promise<void>;
	/** A GET to the integration's API; the vault adds the bearer token. */
	fetch(
		connection: string,
		input: string | URL,
		init?: { headers?: HeadersInit },
	): Promise<Response>;
}

export type TokenVaultErrorKind =
	| "not_connected"
	| "unauthorized"
	| "forbidden"
	| "network"
	| "storage"
	| "invalid";

export class TokenVaultError extends Error {
	readonly kind: TokenVaultErrorKind;

	constructor(kind: TokenVaultErrorKind, message: string) {
		super(message);
		this.name = "TokenVaultError";
		this.kind = kind;
	}
}

/** Failure kinds of `Host.authorizeInBrowser`. */
export type BrowserAuthErrorKind =
	| "cancelled"
	| "timeout"
	| "port_unavailable"
	| "browser"
	| "io";

export class BrowserAuthError extends Error {
	readonly kind: BrowserAuthErrorKind;

	constructor(kind: BrowserAuthErrorKind, message: string) {
		super(message);
		this.name = "BrowserAuthError";
		this.kind = kind;
	}
}

let current: Host | undefined;

/** Called once by the app entry point, before anything touches the platform. */
export function setHost(host: Host): void {
	current = host;
}

export function getHost(): Host {
	if (!current) {
		throw new Error("No host configured. Call setHost() at startup.");
	}
	return current;
}

/** fetch that goes through the host. Resolved lazily so tests can inject their own. */
export const hostFetch: FetchFn = (input, init) => getHost().fetch(input, init);

import type {
	AccountInfo,
	IntegrationBackend,
} from "@dashboard/core/integration";
import type { OAuthProvider } from "@dashboard/core/oauth";
import { randomToken } from "../encoding";
import {
	BrowserAuthError,
	type ExchangedConnection,
	type TokenVault,
} from "../host";
import type { ConnectionRepository } from "../repositories/connection-repository";

/**
 * OAuth for a desktop app (RFC 8252): the system browser does the login and
 * the provider redirects to a loopback listener on 127.0.0.1. State and the
 * PKCE verifier never leave this function, so no cookies are needed. The
 * token vault exchanges the code, so the tokens never reach this code.
 */

export type ConnectErrorCode =
	| "not_configured"
	| "access_denied"
	| "invalid_state"
	| "exchange_failed"
	| "cancelled"
	| "timeout"
	| "port_unavailable"
	| "browser"
	| "unknown";

export class ConnectError extends Error {
	readonly code: ConnectErrorCode;

	constructor(code: ConnectErrorCode, message: string = code) {
		super(message);
		this.name = "ConnectError";
		this.code = code;
	}
}

/** Opens the URL in the browser and resolves with the redirect it receives. */
export type BrowserAuthorizer = (authorizationUrl: URL) => Promise<URL>;

export async function connectIntegration(input: {
	integration: IntegrationBackend;
	provider: OAuthProvider;
	authorize: BrowserAuthorizer;
	connections: ConnectionRepository;
	vault: TokenVault;
}): Promise<AccountInfo> {
	const { integration, provider, vault } = input;
	if (!integration.oauthClient) {
		throw new ConnectError(
			"not_configured",
			"This integration signs in with a pasted token, not OAuth.",
		);
	}
	// Without this, the provider rejects the code exchange with an obscure
	// error (Vercel: "Unsupported client authentication method").
	if (
		!integration.oauthClient.publicClient &&
		!provider.tokenRequest.credentials.clientSecret.trim()
	) {
		throw new ConnectError(
			"not_configured",
			`The ${integration.oauthClient.label} has no client secret. Add it on the Integrations page, or in .env for the built-in app.`,
		);
	}
	const state = randomToken();
	const codeVerifier = randomToken();
	const url = await provider.createAuthorizationUrl({ state, codeVerifier });

	let redirect: URL;
	try {
		redirect = await input.authorize(url);
	} catch (cause) {
		if (cause instanceof BrowserAuthError) {
			throw new ConnectError(
				cause.kind === "io" ? "unknown" : cause.kind,
				cause.message,
			);
		}
		throw cause;
	}

	// State first: a redirect we didn't start (forged, or a stale tab) is
	// rejected before anything in it, error messages included, is used.
	if (redirect.searchParams.get("state") !== state) {
		throw new ConnectError("invalid_state");
	}

	const providerError = redirect.searchParams.get("error");
	if (providerError) {
		throw new ConnectError(
			providerError === "access_denied" ? "access_denied" : "unknown",
			redirect.searchParams.get("error_description") ?? providerError,
		);
	}

	const code = redirect.searchParams.get("code");
	if (!code) {
		throw new ConnectError("invalid_state");
	}

	let exchanged: Awaited<ReturnType<TokenVault["exchangeCode"]>>;
	try {
		exchanged = await vault.exchangeCode({
			integrationId: integration.id,
			code,
			codeVerifier: provider.tokenRequest.pkce ? codeVerifier : null,
			request: provider.tokenRequest,
		});
	} catch (cause) {
		console.error(`[oauth] ${integration.id} code exchange failed`, cause);
		throw new ConnectError("exchange_failed", (cause as Error).message);
	}

	return adoptConnection({ ...input, pending: exchanged });
}

/**
 * Reads the account through the pending tokens, then makes them the
 * integration's tokens. They replace the current ones only once the
 * account is read, so a failed reconnect keeps the old connection working.
 */
async function adoptConnection(input: {
	integration: IntegrationBackend;
	pending: ExchangedConnection;
	connections: ConnectionRepository;
	vault: TokenVault;
}): Promise<AccountInfo> {
	const { integration, pending, vault } = input;
	try {
		const account = await integration.describeAccount({
			connection: pending.connection,
			meta: {},
		});
		await vault.commit(integration.id);
		await input.connections.save({
			integrationId: integration.id,
			scopes: pending.scopes,
			accountLabel: account.label,
			meta: account.meta ?? {},
		});
		return account;
	} catch (cause) {
		await vault.discard(integration.id).catch(() => {});
		console.error(`[connect] ${integration.id} account lookup failed`, cause);
		throw new ConnectError("exchange_failed", (cause as Error).message);
	}
}

/**
 * Connects an integration with a token the user pasted (`tokenAuth`). The
 * vault keeps it; this code only hands it over once and never reads it back.
 */
export async function connectWithToken(input: {
	integration: IntegrationBackend;
	token: string;
	connections: ConnectionRepository;
	vault: TokenVault;
}): Promise<AccountInfo> {
	const { integration, vault } = input;
	if (!integration.tokenAuth) {
		throw new ConnectError("unknown", "This integration signs in with OAuth.");
	}
	if (integration.tokenAuth.signIn === "password") {
		throw new ConnectError(
			"unknown",
			"This integration signs in with email and password.",
		);
	}
	if (!input.token.trim()) {
		throw new ConnectError("not_configured", "Paste a token first.");
	}
	let pending: ExchangedConnection;
	try {
		pending = await vault.stageToken({
			integrationId: integration.id,
			token: input.token,
		});
	} catch (cause) {
		throw new ConnectError("exchange_failed", (cause as Error).message);
	}
	return adoptConnection({ ...input, pending });
}

/**
 * Connects an integration that signs in with email and password
 * (`tokenAuth.signIn: "password"`). The vault signs in and keeps only the
 * token; the password is handed over once and never stored.
 */
export async function connectWithLogin(input: {
	integration: IntegrationBackend;
	username: string;
	password: string;
	connections: ConnectionRepository;
	vault: TokenVault;
}): Promise<AccountInfo> {
	const { integration, vault } = input;
	if (integration.tokenAuth?.signIn !== "password") {
		throw new ConnectError(
			"unknown",
			"This integration doesn't sign in with email and password.",
		);
	}
	if (!input.username.trim() || !input.password) {
		throw new ConnectError("not_configured", "Enter your email and password.");
	}
	let pending: ExchangedConnection;
	try {
		pending = await vault.stageLogin({
			integrationId: integration.id,
			username: input.username.trim(),
			password: input.password,
		});
	} catch (cause) {
		throw new ConnectError("exchange_failed", (cause as Error).message);
	}
	return adoptConnection({ ...input, pending });
}

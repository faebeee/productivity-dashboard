/**
 * Provider-agnostic OAuth contract. Concrete providers are adapted to this
 * shape inside each integration, so the OAuth flow never depends on a
 * specific provider or library. Tokens themselves never reach this code:
 * the native token vault exchanges, stores and refreshes them.
 */

/** The OAuth app the user registered with the provider. */
export interface OAuthClientCredentials {
	clientId: string;
	/**
	 * Desktop apps are "public" clients, but GitHub, Atlassian and Google still
	 * require the secret at the token endpoint. It stays on this machine.
	 */
	clientSecret: string;
}

/**
 * A provider's OAuth app, shared by every integration that names it
 * (Gmail and Google Calendar both use "google").
 */
export interface OAuthClientRef {
	/** Storage key, e.g. "google". */
	id: string;
	/** Shown in the credentials form, e.g. "Google OAuth client". */
	label: string;
	/**
	 * Public client: the provider forbids a secret for desktop apps (Microsoft
	 * "Mobile and desktop" registrations). Only the client id is asked for.
	 */
	publicClient?: boolean;
	/**
	 * Host of the loopback redirect URI. Defaults to "127.0.0.1"; Microsoft
	 * only lets you register `http://localhost` in its portal (the listener
	 * still binds 127.0.0.1, which browsers fall back to).
	 */
	redirectHost?: "127.0.0.1" | "localhost";
	/**
	 * Every integration on this client uses one redirect URI
	 * (`/oauth/<client id>/callback`), for providers that match redirect URIs
	 * exactly, so the user registers only one.
	 */
	sharedRedirectUri?: boolean;
}

/**
 * What the token vault needs to exchange a code and later refresh it. The
 * token endpoint is not part of it: the native side fixes it per
 * integration (`apps/desktop/src-tauri/src/vault.rs`).
 */
export interface OAuthTokenRequest {
	credentials: OAuthClientCredentials;
	redirectUri: string;
	/** Send the PKCE verifier with the code. */
	pkce: boolean;
	/** Reported when the provider's token response names none. */
	scopes: string[];
}

export interface OAuthProvider {
	createAuthorizationUrl(input: {
		state: string;
		codeVerifier: string;
	}): Promise<URL>;
	tokenRequest: OAuthTokenRequest;
}

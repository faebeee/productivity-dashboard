import type {
	OAuthClientCredentials,
	OAuthProvider,
} from "@dashboard/core/oauth";
import { pkceChallenge } from "../encoding";

/**
 * Generic OAuth 2.0 authorization-code client (RFC 6749) with optional PKCE
 * (RFC 7636). Each integration's `oauth.ts` configures one of these.
 *
 * It only builds the authorization URL and describes the token request. The
 * exchange and every refresh happen in the native token vault, which fixes
 * each integration's token endpoint (`apps/desktop/src-tauri/src/vault.rs`),
 * so the tokens never reach this code.
 */
export interface OAuth2Config {
	authorizationEndpoint: string;
	credentials: OAuthClientCredentials;
	redirectUri: string;
	scopes: string[];
	/** Send an S256 code challenge. Only enable for providers that support it. */
	pkce: boolean;
	/** Extra authorization URL parameters (access_type, audience, prompt…). */
	authorizationParams?: Record<string, string>;
}

export function createOAuth2Provider(config: OAuth2Config): OAuthProvider {
	return {
		async createAuthorizationUrl({ state, codeVerifier }) {
			const url = new URL(config.authorizationEndpoint);
			const params = url.searchParams;
			params.set("response_type", "code");
			params.set("client_id", config.credentials.clientId);
			params.set("redirect_uri", config.redirectUri);
			params.set("state", state);
			if (config.scopes.length > 0) {
				params.set("scope", config.scopes.join(" "));
			}
			if (config.pkce) {
				params.set("code_challenge", await pkceChallenge(codeVerifier));
				params.set("code_challenge_method", "S256");
			}
			for (const [key, value] of Object.entries(
				config.authorizationParams ?? {},
			)) {
				params.set(key, value);
			}
			return url;
		},

		tokenRequest: {
			credentials: config.credentials,
			redirectUri: config.redirectUri,
			pkce: config.pkce,
			scopes: config.scopes,
		},
	};
}

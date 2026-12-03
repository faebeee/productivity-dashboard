import { describe, expect, it } from "vitest";
import { pkceChallenge } from "../encoding";
import { createOAuth2Provider, type OAuth2Config } from "./oauth2-client";

function provider(overrides: Partial<OAuth2Config> = {}) {
	return createOAuth2Provider({
		authorizationEndpoint: "https://auth.example.com/authorize",
		credentials: { clientId: "client-1", clientSecret: "secret-1" },
		redirectUri: "http://127.0.0.1:47390/oauth/test/callback",
		scopes: ["read", "write"],
		pkce: true,
		...overrides,
	});
}

describe("createOAuth2Provider", () => {
	it("builds an authorization URL with PKCE and extra params", async () => {
		const url = await provider({
			authorizationParams: { prompt: "consent" },
		}).createAuthorizationUrl({ state: "st", codeVerifier: "verifier" });

		expect(url.origin + url.pathname).toBe(
			"https://auth.example.com/authorize",
		);
		expect(Object.fromEntries(url.searchParams)).toEqual({
			response_type: "code",
			client_id: "client-1",
			redirect_uri: "http://127.0.0.1:47390/oauth/test/callback",
			state: "st",
			scope: "read write",
			code_challenge: await pkceChallenge("verifier"),
			code_challenge_method: "S256",
			prompt: "consent",
		});
	});

	it("omits PKCE when disabled", async () => {
		const url = await provider({ pkce: false }).createAuthorizationUrl({
			state: "st",
			codeVerifier: "verifier",
		});
		expect(url.searchParams.has("code_challenge")).toBe(false);
	});

	it("describes the token request for the vault, without the verifier", () => {
		expect(provider().tokenRequest).toEqual({
			credentials: { clientId: "client-1", clientSecret: "secret-1" },
			redirectUri: "http://127.0.0.1:47390/oauth/test/callback",
			pkce: true,
			scopes: ["read", "write"],
		});
	});
});

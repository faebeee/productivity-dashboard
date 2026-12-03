import { describe, expect, it } from "vitest";
import { createMicrosoftOAuth } from "./microsoft";

const REDIRECT = "http://localhost:47390/oauth/microsoft/callback";

describe("Microsoft OAuth", () => {
	it("asks for refresh tokens and the profile on top of the integration's scopes", async () => {
		const url = await createMicrosoftOAuth(
			{ clientId: "app-1", clientSecret: "" },
			REDIRECT,
			["Mail.Read", "User.Read"],
		).createAuthorizationUrl({ state: "st", codeVerifier: "v" });
		expect(url.origin + url.pathname).toBe(
			"https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
		);
		expect(url.searchParams.get("scope")).toBe(
			"offline_access User.Read Mail.Read",
		);
		expect(url.searchParams.get("redirect_uri")).toBe(REDIRECT);
		expect(url.searchParams.get("code_challenge_method")).toBe("S256");
	});
});

describe("public clients", () => {
	it("never hand a client secret to the vault, even if one was stored", () => {
		const { tokenRequest } = createMicrosoftOAuth(
			{ clientId: "app-1", clientSecret: "left-over" },
			REDIRECT,
			[],
		);
		expect(tokenRequest.credentials).toEqual({
			clientId: "app-1",
			clientSecret: "",
		});
		expect(tokenRequest.pkce).toBe(true);
	});
});

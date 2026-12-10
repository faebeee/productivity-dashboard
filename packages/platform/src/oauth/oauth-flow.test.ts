import type { IntegrationBackend } from "@dashboard/core/integration";
import type { OAuthProvider } from "@dashboard/core/oauth";
import { describe, expect, it, vi } from "vitest";
import { BrowserAuthError, type TokenVault } from "../host";
import type { ConnectionRepository } from "../repositories/connection-repository";
import {
	type BrowserAuthorizer,
	connectIntegration,
	connectWithLogin,
	connectWithToken,
} from "./oauth-flow";

function setup(
	respond: (authorizationUrl: URL) => string,
	clientSecret = "secret",
) {
	const provider: OAuthProvider = {
		createAuthorizationUrl: vi.fn(async ({ state }) => {
			const url = new URL("https://auth.example.com/authorize");
			url.searchParams.set("state", state);
			return url;
		}),
		tokenRequest: {
			credentials: { clientId: "id", clientSecret },
			redirectUri: "http://127.0.0.1:47390/oauth/test/callback",
			pkce: true,
			scopes: ["read"],
		},
	};
	const vault = {
		exchangeCode: vi.fn(async () => ({
			connection: "test#pending",
			scopes: ["read"],
			expiresAt: null,
		})),
		commit: vi.fn(async () => {}),
		discard: vi.fn(async () => {}),
	} as unknown as TokenVault;
	const integration = {
		id: "test",
		oauthClient: { id: "test", label: "Test app" },
		describeAccount: vi.fn(async () => ({ label: "me", meta: { x: 1 } })),
	} as unknown as IntegrationBackend;
	const connections = { save: vi.fn() } as unknown as ConnectionRepository;
	const authorize: BrowserAuthorizer = async (url) => new URL(respond(url));
	const run = () =>
		connectIntegration({
			integration,
			provider,
			authorize,
			connections,
			vault,
		});
	return { run, provider, connections, integration, vault };
}

const callback = "http://127.0.0.1:47390/oauth/test/callback";
const stateOf = (url: URL) => url.searchParams.get("state");

describe("connectIntegration", () => {
	it("refuses to start without the client secret the provider needs", async () => {
		const authorize = vi.fn(() => callback);
		const { run, vault } = setup(authorize, " ");
		await expect(run()).rejects.toMatchObject({
			code: "not_configured",
			message: expect.stringMatching(/Test app has no client secret/),
		});
		expect(authorize).not.toHaveBeenCalled();
		expect(vault.exchangeCode).not.toHaveBeenCalled();
	});

	it("has the vault exchange the code with the matching verifier, then saves the account", async () => {
		const { run, provider, connections, integration, vault } = setup(
			(url) => `${callback}?code=abc&state=${stateOf(url)}`,
		);
		await expect(run()).resolves.toEqual({ label: "me", meta: { x: 1 } });

		const { codeVerifier } = vi.mocked(provider.createAuthorizationUrl).mock
			.calls[0]?.[0] ?? { codeVerifier: "" };
		expect(vault.exchangeCode).toHaveBeenCalledWith({
			integrationId: "test",
			code: "abc",
			codeVerifier,
			request: provider.tokenRequest,
		});
		// The account is read with the pending tokens before they replace
		// the current ones.
		expect(integration.describeAccount).toHaveBeenCalledWith({
			connection: "test#pending",
			meta: {},
		});
		expect(vault.commit).toHaveBeenCalledWith("test");
		expect(connections.save).toHaveBeenCalledWith({
			integrationId: "test",
			scopes: ["read"],
			accountLabel: "me",
			meta: { x: 1 },
		});
	});

	it("sends no verifier when the provider doesn't use PKCE", async () => {
		const { run, provider, vault } = setup(
			(url) => `${callback}?code=abc&state=${stateOf(url)}`,
		);
		provider.tokenRequest.pkce = false;
		await run();
		expect(vault.exchangeCode).toHaveBeenCalledWith(
			expect.objectContaining({ codeVerifier: null }),
		);
	});

	it("rejects a mismatched state without exchanging the code", async () => {
		const { run, vault } = setup(() => `${callback}?code=abc&state=forged`);
		await expect(run()).rejects.toMatchObject({ code: "invalid_state" });
		expect(vault.exchangeCode).not.toHaveBeenCalled();
	});

	it("maps a denied consent screen", async () => {
		const { run } = setup(
			(url) => `${callback}?error=access_denied&state=${stateOf(url)}`,
		);
		await expect(run()).rejects.toMatchObject({ code: "access_denied" });
	});

	it("maps browser-side failures (cancel, timeout…)", async () => {
		const { run } = setup(() => {
			throw new BrowserAuthError("cancelled", "cancelled");
		});
		await expect(run()).rejects.toMatchObject({ code: "cancelled" });
	});

	it("reports exchange failures", async () => {
		const { run, vault } = setup(
			(url) => `${callback}?code=abc&state=${stateOf(url)}`,
		);
		vi.mocked(vault.exchangeCode).mockRejectedValue(new Error("boom"));
		vi.spyOn(console, "error").mockImplementation(() => {});
		await expect(run()).rejects.toMatchObject({ code: "exchange_failed" });
	});

	it("rejects a redirect without state, even with a code", async () => {
		const { run, vault } = setup(() => `${callback}?code=abc`);
		await expect(run()).rejects.toMatchObject({ code: "invalid_state" });
		expect(vault.exchangeCode).not.toHaveBeenCalled();
	});

	it("checks the state before trusting a provider error", async () => {
		const { run } = setup(
			() =>
				`${callback}?error=access_denied&error_description=evil&state=forged`,
		);
		await expect(run()).rejects.toMatchObject({ code: "invalid_state" });
	});

	it("passes other provider errors on with their description", async () => {
		const { run } = setup(
			(url) =>
				`${callback}?error=server_error&error_description=Try+later&state=${stateOf(url)}`,
		);
		await expect(run()).rejects.toMatchObject({
			code: "unknown",
			message: "Try later",
		});
	});

	it("rejects a matching state without a code", async () => {
		const { run } = setup((url) => `${callback}?state=${stateOf(url)}`);
		await expect(run()).rejects.toMatchObject({ code: "invalid_state" });
	});

	it("maps a listener I/O failure to unknown", async () => {
		const { run } = setup(() => {
			throw new BrowserAuthError("io", "port busy");
		});
		await expect(run()).rejects.toMatchObject({ code: "unknown" });
	});

	it("keeps the old connection when the account can't be read", async () => {
		const { run, connections, integration, vault } = setup(
			(url) => `${callback}?code=abc&state=${stateOf(url)}`,
		);
		vi.mocked(integration.describeAccount).mockRejectedValue(new Error("401"));
		vi.spyOn(console, "error").mockImplementation(() => {});
		await expect(run()).rejects.toMatchObject({ code: "exchange_failed" });
		expect(vault.commit).not.toHaveBeenCalled();
		expect(vault.discard).toHaveBeenCalledWith("test");
		expect(connections.save).not.toHaveBeenCalled();
	});

	it("uses a fresh, unguessable state and verifier per attempt", async () => {
		const states: string[] = [];
		const verifiers: string[] = [];
		const { run, provider } = setup(
			(url) => `${callback}?code=abc&state=${stateOf(url)}`,
		);
		await run();
		await run();
		for (const call of vi.mocked(provider.createAuthorizationUrl).mock.calls) {
			states.push(call[0].state);
			verifiers.push(call[0].codeVerifier);
		}
		expect(new Set(states).size).toBe(2);
		expect(new Set(verifiers).size).toBe(2);
		expect(states[0]).not.toBe(verifiers[0]);
		for (const value of [...states, ...verifiers])
			expect(value.length).toBeGreaterThanOrEqual(32);
	});
});

describe("connectWithToken", () => {
	function tokenSetup(describe = async () => ({ label: "ada" })) {
		const vault = {
			stageToken: vi.fn(async () => ({
				connection: "vercel#pending",
				scopes: [],
				expiresAt: null,
			})),
			commit: vi.fn(async () => {}),
			discard: vi.fn(async () => {}),
		} as unknown as TokenVault;
		const integration = {
			id: "vercel",
			tokenAuth: { label: "Token", createUrl: "https://x", hint: "h" },
			describeAccount: vi.fn(describe),
		} as unknown as IntegrationBackend;
		const connections = { save: vi.fn() } as unknown as ConnectionRepository;
		return { vault, integration, connections };
	}

	it("stages the token, reads the account through it, then commits", async () => {
		const { vault, integration, connections } = tokenSetup();
		await expect(
			connectWithToken({ integration, token: "vcp_1", connections, vault }),
		).resolves.toEqual({ label: "ada" });
		expect(vault.stageToken).toHaveBeenCalledWith({
			integrationId: "vercel",
			token: "vcp_1",
		});
		expect(integration.describeAccount).toHaveBeenCalledWith({
			connection: "vercel#pending",
			meta: {},
		});
		expect(vault.commit).toHaveBeenCalledWith("vercel");
		expect(connections.save).toHaveBeenCalledWith({
			integrationId: "vercel",
			scopes: [],
			accountLabel: "ada",
			meta: {},
		});
	});

	it("keeps the old connection when the new token can't read the account", async () => {
		const { vault, integration, connections } = tokenSetup(async () => {
			throw new Error("403");
		});
		await expect(
			connectWithToken({ integration, token: "bad", connections, vault }),
		).rejects.toMatchObject({ code: "exchange_failed", message: "403" });
		expect(vault.commit).not.toHaveBeenCalled();
		expect(vault.discard).toHaveBeenCalledWith("vercel");
		expect(connections.save).not.toHaveBeenCalled();
	});

	it("refuses an empty token and OAuth integrations", async () => {
		const { vault, integration, connections } = tokenSetup();
		await expect(
			connectWithToken({ integration, token: "  ", connections, vault }),
		).rejects.toMatchObject({ code: "not_configured" });
		const oauth = {
			id: "github",
			oauthClient: { id: "github", label: "GitHub OAuth app" },
		} as unknown as IntegrationBackend;
		await expect(
			connectWithToken({ integration: oauth, token: "t", connections, vault }),
		).rejects.toThrow(/signs in with OAuth/);
		expect(vault.stageToken).not.toHaveBeenCalled();
	});
});

describe("connectWithLogin", () => {
	function loginSetup(
		describe = async () => ({ label: "ada", meta: { userId: 1 } }),
	) {
		const vault = {
			stageToken: vi.fn(),
			stageLogin: vi.fn(async () => ({
				connection: "crewmeister#pending",
				scopes: [],
				expiresAt: null,
			})),
			commit: vi.fn(async () => {}),
			discard: vi.fn(async () => {}),
		} as unknown as TokenVault;
		const integration = {
			id: "crewmeister",
			tokenAuth: {
				signIn: "password",
				label: "Account",
				createUrl: "https://x",
				hint: "h",
			},
			describeAccount: vi.fn(describe),
		} as unknown as IntegrationBackend;
		const connections = { save: vi.fn() } as unknown as ConnectionRepository;
		return { vault, integration, connections };
	}

	it("signs in through the vault, reads the account, then commits", async () => {
		const { vault, integration, connections } = loginSetup();
		await expect(
			connectWithLogin({
				integration,
				username: " ada@example.com ",
				password: "secret",
				connections,
				vault,
			}),
		).resolves.toMatchObject({ label: "ada" });
		expect(vault.stageLogin).toHaveBeenCalledWith({
			integrationId: "crewmeister",
			username: "ada@example.com",
			password: "secret",
		});
		expect(vault.commit).toHaveBeenCalledWith("crewmeister");
		expect(connections.save).toHaveBeenCalledWith(
			expect.objectContaining({
				integrationId: "crewmeister",
				meta: { userId: 1 },
			}),
		);
		// The password goes nowhere but the vault.
		expect(
			JSON.stringify(vi.mocked(connections.save).mock.calls),
		).not.toContain("secret");
	});

	it("reports a refused sign-in and keeps nothing", async () => {
		const { vault, integration, connections } = loginSetup();
		vi.mocked(vault.stageLogin).mockRejectedValueOnce(
			new Error("The email or password was not accepted."),
		);
		await expect(
			connectWithLogin({
				integration,
				username: "a",
				password: "b",
				connections,
				vault,
			}),
		).rejects.toMatchObject({ code: "exchange_failed" });
		expect(vault.commit).not.toHaveBeenCalled();
		expect(connections.save).not.toHaveBeenCalled();
	});

	it("needs both fields, and only for password integrations", async () => {
		const { vault, integration, connections } = loginSetup();
		await expect(
			connectWithLogin({
				integration,
				username: "a",
				password: "",
				connections,
				vault,
			}),
		).rejects.toMatchObject({ code: "not_configured" });
		await expect(
			connectWithToken({ integration, token: "t", connections, vault }),
		).rejects.toThrow(/email and password/);
		const token = {
			id: "vercel",
			tokenAuth: { label: "Token", createUrl: "https://x", hint: "h" },
		} as unknown as IntegrationBackend;
		await expect(
			connectWithLogin({
				integration: token,
				username: "a",
				password: "b",
				connections,
				vault,
			}),
		).rejects.toThrow(/doesn't sign in with email/);
		expect(vault.stageLogin).not.toHaveBeenCalled();
	});
});

import type { IntegrationBackend } from "@dashboard/core/integration";
import type { OAuthProvider } from "@dashboard/core/oauth";
import { describe, expect, it, vi } from "vitest";
import { BrowserAuthError, type TokenVault } from "../host";
import type { ConnectionRepository } from "../repositories/connection-repository";
import { type BrowserAuthorizer, connectIntegration } from "./oauth-flow";

function setup(respond: (authorizationUrl: URL) => string) {
	const provider: OAuthProvider = {
		createAuthorizationUrl: vi.fn(async ({ state }) => {
			const url = new URL("https://auth.example.com/authorize");
			url.searchParams.set("state", state);
			return url;
		}),
		tokenRequest: {
			credentials: { clientId: "id", clientSecret: "secret" },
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

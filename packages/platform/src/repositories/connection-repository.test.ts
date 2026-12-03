import { createMemorySqlDriver } from "@dashboard/platform/testing/memory-sql-driver";
import { beforeEach, describe, expect, it } from "vitest";
import { createAesGcmCipher } from "../crypto";
import { createDatabase } from "../db/client";
import {
	type ConnectionRepository,
	createDrizzleConnectionRepository,
} from "./connection-repository";
import {
	createDrizzleOAuthClientRepository,
	type OAuthClientRepository,
	withBuiltInOAuthClients,
} from "./oauth-client-repository";

let driver: ReturnType<typeof createMemorySqlDriver>;
let repo: ConnectionRepository;
let clients: OAuthClientRepository;
let key: Uint8Array;

beforeEach(async () => {
	driver = createMemorySqlDriver();
	const db = await createDatabase(driver);
	key = crypto.getRandomValues(new Uint8Array(32));
	const cipher = await createAesGcmCipher(key);
	repo = createDrizzleConnectionRepository(db, cipher);
	clients = createDrizzleOAuthClientRepository(db, cipher);
});

const account = {
	scopes: ["read"],
	accountLabel: "@me",
	meta: { login: "me" },
};

/** A row as versions before the token vault wrote it. */
async function insertLegacyRow(integrationId: string) {
	const cipher = await createAesGcmCipher(key);
	driver.db
		.prepare(
			`INSERT INTO connections (integration_id, access_token, refresh_token, expires_at, scopes, account_label, meta, created_at, updated_at)
			 VALUES (?, ?, ?, ?, '["read"]', '@me', '{}', 0, 0)`,
		)
		.run(
			integrationId,
			await cipher.encrypt("access-1"),
			await cipher.encrypt("refresh-1"),
			Date.parse("2026-01-01T00:00:00Z"),
		);
}

describe("drizzle connection repository", () => {
	it("saves and reads back a connection, without any token", async () => {
		await repo.save({ integrationId: "github", ...account });
		const connection = await repo.get("github");
		expect(connection).toMatchObject(account);
		expect(connection).not.toHaveProperty("accessToken");
		await expect(repo.legacyTokens("github")).resolves.toBeNull();
	});

	it("hands out tokens of older versions once, until cleared", async () => {
		await insertLegacyRow("gmail");
		await expect(repo.legacyTokens("gmail")).resolves.toEqual({
			accessToken: "access-1",
			refreshToken: "refresh-1",
			expiresAt: new Date("2026-01-01T00:00:00Z"),
			scopes: ["read"],
		});

		await repo.clearLegacyTokens("gmail");
		await expect(repo.legacyTokens("gmail")).resolves.toBeNull();
		const raw = driver.db
			.prepare("SELECT access_token, refresh_token FROM connections")
			.get();
		expect(raw).toEqual({ access_token: "", refresh_token: null });
		// The account itself stays.
		await expect(repo.get("gmail")).resolves.toMatchObject({
			accountLabel: "@me",
		});
	});

	it("drops legacy tokens when the account is connected again", async () => {
		await insertLegacyRow("jira");
		await repo.save({ integrationId: "jira", ...account });
		await expect(repo.legacyTokens("jira")).resolves.toBeNull();
	});

	it("lists summaries and deletes", async () => {
		await repo.save({
			integrationId: "jira",
			...account,
			accountLabel: "Acme",
		});
		const list = await repo.list();
		expect(list).toEqual([
			expect.objectContaining({ integrationId: "jira", accountLabel: "Acme" }),
		]);

		await repo.delete("jira");
		await expect(repo.get("jira")).resolves.toBeNull();
	});
});

describe("drizzle oauth client repository", () => {
	it("round-trips credentials, encrypting the secret, and lists ids only", async () => {
		await clients.save("google", {
			clientId: " id-1 ",
			clientSecret: "secret-1",
		});
		await expect(clients.get("google")).resolves.toEqual({
			clientId: "id-1",
			clientSecret: "secret-1",
		});
		await expect(clients.list()).resolves.toEqual([
			{ id: "google", clientId: "id-1", builtIn: false, hasBuiltIn: false },
		]);
		const raw = driver.db
			.prepare("SELECT client_secret FROM oauth_clients")
			.get();
		expect(raw?.client_secret).not.toContain("secret-1");
	});

	it("returns null for unknown clients and deletes", async () => {
		await expect(clients.get("github")).resolves.toBeNull();
		await clients.save("github", { clientId: "a", clientSecret: "b" });
		await clients.delete("github");
		await expect(clients.get("github")).resolves.toBeNull();
	});
});

describe("built-in oauth clients", () => {
	it("are used until the user saves an override, and again after deleting it", async () => {
		const withBuiltIns = withBuiltInOAuthClients(clients, {
			github: { clientId: "built-in-id", clientSecret: "built-in-secret" },
		});
		await expect(withBuiltIns.get("github")).resolves.toEqual({
			clientId: "built-in-id",
			clientSecret: "built-in-secret",
		});
		await expect(withBuiltIns.list()).resolves.toEqual([
			{
				id: "github",
				clientId: "built-in-id",
				builtIn: true,
				hasBuiltIn: true,
			},
		]);

		await withBuiltIns.save("github", { clientId: "own", clientSecret: "s" });
		await expect(withBuiltIns.get("github")).resolves.toEqual({
			clientId: "own",
			clientSecret: "s",
		});
		await expect(withBuiltIns.list()).resolves.toEqual([
			{ id: "github", clientId: "own", builtIn: false, hasBuiltIn: true },
		]);

		await withBuiltIns.delete("github");
		await expect(withBuiltIns.get("github")).resolves.toMatchObject({
			clientId: "built-in-id",
		});
		await expect(withBuiltIns.get("google")).resolves.toBeNull();
	});
});

describe("migrations", () => {
	it("are idempotent", async () => {
		await expect(createDatabase(driver)).resolves.toBeDefined();
	});
});

import { and, eq, ne } from "drizzle-orm";
import type { SecretCipher } from "../crypto";
import type { AppDatabase } from "../db/client";
import { connections } from "../db/schema";
import type { LegacyTokens } from "../host";

/**
 * A connected account. Its tokens are in the token vault (Host.tokenVault),
 * not here: this is everything about the account the app may know.
 */
export interface Connection {
	integrationId: string;
	scopes: string[];
	accountLabel: string | null;
	meta: Record<string, unknown>;
	createdAt: Date;
	updatedAt: Date;
}

/** What the UI shows about a connection. */
export type ConnectionSummary = Pick<
	Connection,
	"integrationId" | "accountLabel" | "scopes" | "createdAt"
>;

export interface ConnectionRepository {
	get(integrationId: string): Promise<Connection | null>;
	list(): Promise<ConnectionSummary[]>;
	save(input: {
		integrationId: string;
		scopes: string[];
		accountLabel: string | null;
		meta: Record<string, unknown>;
	}): Promise<void>;
	delete(integrationId: string): Promise<void>;
	/**
	 * Tokens stored here by versions before the token vault, decrypted, or
	 * null once they were moved (see `clearLegacyTokens`).
	 */
	legacyTokens(integrationId: string): Promise<LegacyTokens | null>;
	clearLegacyTokens(integrationId: string): Promise<void>;
}

/**
 * The token columns stay until every install has moved its tokens; an empty
 * access token means "in the vault".
 */
const MOVED_TO_VAULT = { accessToken: "", refreshToken: null, expiresAt: null };

export function createDrizzleConnectionRepository(
	db: AppDatabase,
	cipher: SecretCipher,
): ConnectionRepository {
	return {
		async get(integrationId) {
			const row = await db
				.select({
					integrationId: connections.integrationId,
					scopes: connections.scopes,
					accountLabel: connections.accountLabel,
					meta: connections.meta,
					createdAt: connections.createdAt,
					updatedAt: connections.updatedAt,
				})
				.from(connections)
				.where(eq(connections.integrationId, integrationId))
				.get();
			return row ?? null;
		},

		list() {
			return db
				.select({
					integrationId: connections.integrationId,
					accountLabel: connections.accountLabel,
					scopes: connections.scopes,
					createdAt: connections.createdAt,
				})
				.from(connections)
				.all();
		},

		async save({ integrationId, scopes, accountLabel, meta }) {
			const now = new Date();
			const values = {
				...MOVED_TO_VAULT,
				scopes,
				accountLabel,
				meta,
				updatedAt: now,
			};
			await db
				.insert(connections)
				.values({ integrationId, createdAt: now, ...values })
				.onConflictDoUpdate({ target: connections.integrationId, set: values })
				.run();
		},

		async delete(integrationId) {
			await db
				.delete(connections)
				.where(eq(connections.integrationId, integrationId))
				.run();
		},

		async legacyTokens(integrationId) {
			const row = await db
				.select()
				.from(connections)
				.where(
					and(
						eq(connections.integrationId, integrationId),
						ne(connections.accessToken, ""),
					),
				)
				.get();
			if (!row) return null;
			return {
				accessToken: await cipher.decrypt(row.accessToken),
				refreshToken: row.refreshToken
					? await cipher.decrypt(row.refreshToken)
					: null,
				expiresAt: row.expiresAt,
				scopes: row.scopes,
			};
		},

		async clearLegacyTokens(integrationId) {
			await db
				.update(connections)
				.set(MOVED_TO_VAULT)
				.where(eq(connections.integrationId, integrationId))
				.run();
		},
	};
}

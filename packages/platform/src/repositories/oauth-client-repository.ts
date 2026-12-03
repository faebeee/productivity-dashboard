import type { OAuthClientCredentials } from "@dashboard/core/oauth";
import { eq } from "drizzle-orm";
import type { SecretCipher } from "../crypto";
import type { AppDatabase } from "../db/client";
import { oauthClients } from "../db/schema";

/** Secret-free view of a stored OAuth client, safe to hand to UI code. */
export interface OAuthClientSummary {
	id: string;
	clientId: string;
	/** The app's built-in OAuth app is in use (no override saved). */
	builtIn: boolean;
	/** The build has a built-in OAuth app for this id. */
	hasBuiltIn: boolean;
}

/** The user's own OAuth apps (client id + secret), keyed by OAuthClientRef.id. */
export interface OAuthClientRepository {
	get(id: string): Promise<OAuthClientCredentials | null>;
	list(): Promise<OAuthClientSummary[]>;
	save(id: string, credentials: OAuthClientCredentials): Promise<void>;
	delete(id: string): Promise<void>;
}

export function createDrizzleOAuthClientRepository(
	db: AppDatabase,
	cipher: SecretCipher,
): OAuthClientRepository {
	return {
		async get(id) {
			const row = await db
				.select()
				.from(oauthClients)
				.where(eq(oauthClients.id, id))
				.get();
			if (!row) return null;
			return {
				clientId: row.clientId,
				clientSecret: await cipher.decrypt(row.clientSecret),
			};
		},

		async list() {
			const rows = await db
				.select({ id: oauthClients.id, clientId: oauthClients.clientId })
				.from(oauthClients)
				.all();
			return rows.map((row) => ({ ...row, builtIn: false, hasBuiltIn: false }));
		},

		async save(id, { clientId, clientSecret }) {
			const values = {
				clientId: clientId.trim(),
				clientSecret: await cipher.encrypt(clientSecret.trim()),
				updatedAt: new Date(),
			};
			await db
				.insert(oauthClients)
				.values({ id, ...values })
				.onConflictDoUpdate({ target: oauthClients.id, set: values })
				.run();
		},

		async delete(id) {
			await db.delete(oauthClients).where(eq(oauthClients.id, id)).run();
		},
	};
}

/**
 * OAuth apps baked into the build, keyed by OAuthClientRef.id. A client the
 * user saved overrides the built-in one; deleting it falls back again.
 */
export type BuiltInOAuthClients = Readonly<
	Record<string, OAuthClientCredentials>
>;

export function withBuiltInOAuthClients(
	stored: OAuthClientRepository,
	builtIns: BuiltInOAuthClients,
): OAuthClientRepository {
	const builtIn = (id: string) =>
		Object.hasOwn(builtIns, id) && builtIns[id]?.clientId ? builtIns[id] : null;
	return {
		async get(id) {
			return (await stored.get(id)) ?? builtIn(id);
		},
		async list() {
			const saved = (await stored.list()).map((s) => ({
				...s,
				hasBuiltIn: Boolean(builtIn(s.id)),
			}));
			const fallbacks = Object.keys(builtIns)
				.filter((id) => builtIn(id) && !saved.some((s) => s.id === id))
				.map((id) => ({
					id,
					clientId: builtIn(id)?.clientId ?? "",
					builtIn: true,
					hasBuiltIn: true,
				}));
			return [...saved, ...fallbacks];
		},
		save: stored.save,
		delete: stored.delete,
	};
}

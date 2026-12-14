import { asc, eq } from "drizzle-orm";
import type { SecretCipher } from "../crypto";
import type { AppDatabase } from "../db/client";
import { aiUsageAccounts } from "../db/schema";

/** A connected usage account, without its credentials (safe for UI code). */
export interface AiUsageAccount {
	id: string;
	providerId: string;
	name: string;
	createdAt: Date;
}

/** Credential fields of a usage provider ("apiKey" → "sk-ant-admin…"). */
export type AiUsageSecret = Record<string, string>;

/** Accounts on the AI usage page; their credentials are encrypted at rest. */
export interface AiUsageAccountRepository {
	/** Oldest first. */
	list(): Promise<AiUsageAccount[]>;
	getSecret(id: string): Promise<AiUsageSecret | null>;
	add(input: {
		providerId: string;
		name: string;
		secret: AiUsageSecret;
	}): Promise<AiUsageAccount>;
	update(
		id: string,
		changes: { name?: string; secret?: AiUsageSecret },
	): Promise<void>;
	remove(id: string): Promise<void>;
}

export function createDrizzleAiUsageAccountRepository(
	db: AppDatabase,
	cipher: SecretCipher,
	newId: () => string = () => crypto.randomUUID(),
): AiUsageAccountRepository {
	const encrypt = (secret: AiUsageSecret) =>
		cipher.encrypt(
			JSON.stringify(
				Object.fromEntries(
					Object.entries(secret).map(([key, value]) => [key, value.trim()]),
				),
			),
		);
	return {
		async list() {
			return db
				.select({
					id: aiUsageAccounts.id,
					providerId: aiUsageAccounts.providerId,
					name: aiUsageAccounts.name,
					createdAt: aiUsageAccounts.createdAt,
				})
				.from(aiUsageAccounts)
				.orderBy(asc(aiUsageAccounts.createdAt), asc(aiUsageAccounts.id))
				.all();
		},

		async getSecret(id) {
			const row = await db
				.select({ secret: aiUsageAccounts.secret })
				.from(aiUsageAccounts)
				.where(eq(aiUsageAccounts.id, id))
				.get();
			if (!row) return null;
			const parsed: unknown = JSON.parse(await cipher.decrypt(row.secret));
			return parsed && typeof parsed === "object"
				? Object.fromEntries(
						Object.entries(parsed).filter(
							(entry): entry is [string, string] =>
								typeof entry[1] === "string",
						),
					)
				: {};
		},

		async add({ providerId, name, secret }) {
			const account = {
				id: newId(),
				providerId,
				name: name.trim(),
				createdAt: new Date(),
			};
			await db
				.insert(aiUsageAccounts)
				.values({ ...account, secret: await encrypt(secret) })
				.run();
			return account;
		},

		async update(id, changes) {
			const set: { name?: string; secret?: string } = {};
			if (changes.name !== undefined) set.name = changes.name.trim();
			if (changes.secret) set.secret = await encrypt(changes.secret);
			if (Object.keys(set).length === 0) return;
			await db
				.update(aiUsageAccounts)
				.set(set)
				.where(eq(aiUsageAccounts.id, id))
				.run();
		},

		async remove(id) {
			await db.delete(aiUsageAccounts).where(eq(aiUsageAccounts.id, id)).run();
		},
	};
}

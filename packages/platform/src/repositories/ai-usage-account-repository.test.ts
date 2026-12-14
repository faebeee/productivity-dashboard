import { describe, expect, it } from "vitest";
import { createAesGcmCipher } from "../crypto";
import { createDatabase } from "../db/client";
import { aiUsageAccounts } from "../db/schema";
import { createMemorySqlDriver } from "../testing/memory-sql-driver";
import { createDrizzleAiUsageAccountRepository } from "./ai-usage-account-repository";

async function setup() {
	const db = await createDatabase(createMemorySqlDriver());
	const cipher = await createAesGcmCipher(new Uint8Array(32).fill(7));
	let n = 0;
	const repo = createDrizzleAiUsageAccountRepository(
		db,
		cipher,
		() => `a${++n}`,
	);
	return { db, repo };
}

describe("AI usage account repository", () => {
	it("keeps several accounts, also of one provider, with encrypted secrets", async () => {
		const { db, repo } = await setup();
		const work = await repo.add({
			providerId: "anthropic",
			name: " Work org ",
			secret: { apiKey: " sk-ant-admin-1 " },
		});
		await repo.add({
			providerId: "anthropic",
			name: "Side project",
			secret: { apiKey: "sk-ant-admin-2" },
		});
		await repo.add({
			providerId: "ollama-cloud",
			name: "Ollama",
			secret: { apiKey: "ok" },
		});

		expect(work).toMatchObject({ id: "a1", name: "Work org" });
		expect((await repo.list()).map((a) => [a.id, a.providerId])).toEqual([
			["a1", "anthropic"],
			["a2", "anthropic"],
			["a3", "ollama-cloud"],
		]);
		expect(await repo.getSecret("a1")).toEqual({ apiKey: "sk-ant-admin-1" });

		const stored = await db.select().from(aiUsageAccounts).all();
		expect(stored.map((r) => r.secret).join()).not.toContain("sk-ant");
	});

	it("renames, replaces the key and removes", async () => {
		const { repo } = await setup();
		await repo.add({ providerId: "x", name: "Old", secret: { apiKey: "1" } });
		await repo.update("a1", { name: "New" });
		expect((await repo.list())[0]?.name).toBe("New");
		expect(await repo.getSecret("a1")).toEqual({ apiKey: "1" });
		await repo.update("a1", { secret: { apiKey: "2" } });
		expect(await repo.getSecret("a1")).toEqual({ apiKey: "2" });
		await repo.remove("a1");
		expect(await repo.list()).toEqual([]);
		expect(await repo.getSecret("a1")).toBeNull();
	});
});

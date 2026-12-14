import { createMemorySqlDriver } from "@dashboard/platform/testing/memory-sql-driver";
import { describe, expect, it } from "vitest";
import { createDatabase } from "../db/client";
import { createDrizzleMarkRepository } from "./mark-repository";

describe("mark repository", () => {
	it("stores, replaces and lists marks", async () => {
		const repo = createDrizzleMarkRepository(
			await createDatabase(createMemorySqlDriver()),
		);
		expect(await repo.list()).toEqual({});
		await repo.set("wrapup.lastDay", "2026-01-06");
		await repo.set("digest.readAt@work", "1700000000000");
		await repo.set("wrapup.lastDay", "2026-01-07");
		expect(await repo.list()).toEqual({
			"wrapup.lastDay": "2026-01-07",
			"digest.readAt@work": "1700000000000",
		});
	});
});

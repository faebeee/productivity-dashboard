import { createMemorySqlDriver } from "@dashboard/platform/testing/memory-sql-driver";
import { describe, expect, it } from "vitest";
import { createAesGcmCipher } from "../crypto";
import { createDatabase } from "../db/client";
import { weeklyReports } from "../db/schema";
import { createDrizzleWeeklyReportRepository } from "./weekly-report-repository";

async function setup() {
	const driver = createMemorySqlDriver();
	const db = await createDatabase(driver);
	const cipher = await createAesGcmCipher(new Uint8Array(32).fill(5));
	return { driver, db, repo: createDrizzleWeeklyReportRepository(db, cipher) };
}

const report = (contextId: string, weekKey: string, content: string) => ({
	contextId,
	weekKey,
	weekFrom: new Date(`${weekKey}T00:00:00Z`),
	weekTo: new Date(Date.parse(`${weekKey}T00:00:00Z`) + 7 * 86_400_000),
	content,
});

describe("weekly report repository", () => {
	it("stores encrypted, lists newest week first, per context", async () => {
		const { db, repo } = await setup();
		const first = await repo.create(report("work", "2026-12-07", "Week 1"));
		await repo.create(report("work", "2026-12-14", "Week 2"));
		await repo.create(report("home", "2026-12-14", "Home"));

		expect((await repo.get(first.id))?.content).toBe("Week 1");
		expect((await repo.find("home", "2026-12-14"))?.content).toBe("Home");
		expect(await repo.get("missing")).toBeNull();
		expect((await repo.list("work")).map((r) => r.content)).toEqual([
			"Week 2",
			"Week 1",
		]);

		const rows = await db.select().from(weeklyReports).all();
		expect(rows.some((r) => r.content.includes("Week"))).toBe(false);
	});

	it("keeps the first report of a week: a second one changes nothing", async () => {
		const { repo } = await setup();
		const first = await repo.create(report("work", "2026-12-14", "Original"));
		const again = await repo.create(report("work", "2026-12-14", "Rewritten"));
		expect(again.id).toBe(first.id);
		expect(again.content).toBe("Original");
		expect(await repo.list("work")).toHaveLength(1);
	});

	it("refuses changes and deletes in the database", async () => {
		const { driver, repo } = await setup();
		await repo.create(report("work", "2026-12-14", "Original"));
		await expect(
			driver.execute("UPDATE weekly_reports SET content = ?", ["x"]),
		).rejects.toThrow(/cannot be changed/);
		await expect(
			driver.execute("DELETE FROM weekly_reports", []),
		).rejects.toThrow(/cannot be deleted/);
		expect((await repo.find("work", "2026-12-14"))?.content).toBe("Original");
	});
});

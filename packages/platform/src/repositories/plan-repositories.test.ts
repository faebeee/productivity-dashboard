import { createMemorySqlDriver } from "@dashboard/platform/testing/memory-sql-driver";
import { beforeEach, describe, expect, it } from "vitest";
import { type AppDatabase, createDatabase } from "../db/client";
import { createDrizzleDismissalRepository } from "./dismissal-repository";
import { createDrizzleTodayRepository } from "./today-repository";

let db: AppDatabase;
beforeEach(async () => {
	db = await createDatabase(createMemorySqlDriver());
});

const NOW = new Date(2026, 0, 7, 10, 0);

describe("dismissal repository", () => {
	it("saves, lists, replaces and deletes", async () => {
		const repo = createDrizzleDismissalRepository(db);
		await repo.save({
			itemId: "a",
			mode: "done",
			until: null,
			fingerprint: "f1",
		});
		await repo.save({
			itemId: "a",
			mode: "done",
			until: null,
			fingerprint: "f2",
		});
		expect(await repo.list(NOW)).toEqual([
			{ itemId: "a", mode: "done", until: null, fingerprint: "f2" },
		]);
		await repo.delete("a");
		expect(await repo.list(NOW)).toEqual([]);
	});

	it("drops expired snoozes and keeps running ones", async () => {
		const repo = createDrizzleDismissalRepository(db);
		const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
		await repo.save({
			itemId: "old",
			mode: "snoozed",
			until: at(-1),
			fingerprint: "",
		});
		await repo.save({
			itemId: "new",
			mode: "snoozed",
			until: at(60),
			fingerprint: "",
		});
		expect((await repo.list(NOW)).map((d) => d.itemId)).toEqual(["new"]);
	});
});

describe("today repository", () => {
	const CTX = "default";
	const startOfToday = new Date(2026, 0, 7);
	const ref = {
		source: "jira",
		itemKind: "issue",
		itemId: "jira:1",
		url: "https://x/browse/WEB-1",
		detailRef: "WEB-1",
	};

	it("adds notes and pinned items, and pinning twice keeps one entry", async () => {
		const repo = createDrizzleTodayRepository(db);
		await repo.add(CTX, { kind: "note", title: "  Write release notes " });
		const first = await repo.add(CTX, {
			kind: "item",
			title: "Fix checkout",
			ref,
		});
		await repo.setDone(first.id, true);
		const again = await repo.add(CTX, {
			kind: "item",
			title: "Fix checkout",
			ref,
		});

		expect(again.id).toBe(first.id);
		const items = await repo.list([CTX], startOfToday);
		expect(
			items.map((i) => [i.kind, i.title, i.done, i.ref?.detailRef]),
		).toEqual([
			["note", "Write release notes", false, undefined],
			["item", "Fix checkout", false, "WEB-1"],
		]);
	});

	it("lists items finished since a moment, newest first", async () => {
		const repo = createDrizzleTodayRepository(db);
		const a = await repo.add(CTX, { kind: "note", title: "first" });
		const b = await repo.add(CTX, { kind: "note", title: "second" });
		await repo.add(CTX, { kind: "note", title: "open" });
		await repo.setDone(a.id, true);
		await new Promise((r) => setTimeout(r, 5));
		await repo.setDone(b.id, true);
		const since = new Date(Date.now() - 60_000);
		expect(
			(await repo.completedSince([CTX], since)).map((i) => i.title),
		).toEqual(["second", "first"]);
		expect(
			await repo.completedSince([CTX], new Date(Date.now() + 60_000)),
		).toEqual([]);
	});

	it("shows open items and today's finished ones, hides older finished ones", async () => {
		const repo = createDrizzleTodayRepository(db);
		const done = await repo.add(CTX, { kind: "note", title: "done today" });
		await repo.setDone(done.id, true);
		await repo.add(CTX, { kind: "note", title: "still open" });

		expect((await repo.list([CTX], startOfToday)).map((i) => i.title)).toEqual([
			"done today",
			"still open",
		]);
		const tomorrow = new Date(Date.now() + 24 * 60 * 60_000);
		expect((await repo.list([CTX], tomorrow)).map((i) => i.title)).toEqual([
			"still open",
		]);
	});

	it("sets and clears a time box", async () => {
		const repo = createDrizzleTodayRepository(db);
		const item = await repo.add(CTX, { kind: "note", title: "Write docs" });
		expect(item.scheduledAt).toBeNull();
		const at = new Date(2026, 0, 7, 14, 0);
		await repo.schedule(item.id, { at, minutes: 45 });
		const [scheduled] = await repo.list([CTX], startOfToday);
		expect(scheduled?.scheduledAt?.getTime()).toBe(at.getTime());
		expect(scheduled?.scheduledMinutes).toBe(45);

		await repo.schedule(item.id, null);
		const [cleared] = await repo.list([CTX], startOfToday);
		expect(cleared?.scheduledAt).toBeNull();
		expect(cleared?.scheduledMinutes).toBeNull();
	});

	it("keeps a separate list per context", async () => {
		const repo = createDrizzleTodayRepository(db);
		await repo.add(CTX, { kind: "note", title: "private" });
		await repo.add("work", { kind: "note", title: "work" });
		await repo.add(CTX, { kind: "item", title: "Fix checkout", ref });
		const pinned = await repo.add("work", {
			kind: "item",
			title: "Fix checkout",
			ref,
		});

		expect((await repo.list([CTX], startOfToday)).map((i) => i.title)).toEqual([
			"private",
			"Fix checkout",
		]);
		expect(
			(await repo.list(["work"], startOfToday)).map((i) => i.title),
		).toEqual(["work", "Fix checkout"]);
		expect(
			(await repo.list([CTX, "work"], startOfToday)).map((i) => i.title),
		).toEqual(["private", "work", "Fix checkout", "Fix checkout"]);
		await repo.setDone(pinned.id, true);
		const since = new Date(Date.now() - 60_000);
		expect((await repo.completedSince([CTX], since)).length).toBe(0);
		expect((await repo.completedSince(["work"], since)).length).toBe(1);
	});
});

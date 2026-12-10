import type { ActivityItem } from "@dashboard/core/insights";
import { describe, expect, it } from "vitest";
import { buildDoneToday } from "./done-today";

const item = (
	id: string,
	kind: ActivityItem["kind"],
	at: string,
	extra: Partial<ActivityItem> = {},
): ActivityItem => ({
	id,
	source: "github",
	kind,
	title: `Title ${id}`,
	url: `https://example.com/${id}`,
	at,
	...extra,
});

describe("buildDoneToday", () => {
	it("lists activity newest first, without meetings", () => {
		const { rows } = buildDoneToday([
			item("merged", "pr_merged", "2026-12-10T09:00:00Z"),
			item("standup", "meeting", "2026-12-10T09:30:00Z"),
			item("review", "pr_reviewed", "2026-12-10T11:00:00Z"),
		]);
		expect(rows.map((r) => [r.id, r.label])).toEqual([
			["review", "Reviewed"],
			["merged", "Merged"],
		]);
	});

	it("counts sent mail instead of listing it", () => {
		const done = buildDoneToday([
			item("a", "email_sent", "2026-12-10T08:00:00Z", { source: "gmail" }),
			item("b", "email_sent", "2026-12-10T10:00:00Z", { source: "gmail" }),
		]);
		expect(done).toEqual({ rows: [], emailsSent: 2 });
	});

	it("bundles commits per repo and branch, titled by the latest", () => {
		const web = { context: "acme/web (main)" };
		const { rows } = buildDoneToday([
			item("c1", "commit", "2026-12-10T08:00:00Z", web),
			item("c2", "commit", "2026-12-10T12:00:00Z", web),
			item("c3", "commit", "2026-12-10T10:00:00Z", {
				context: "acme/api (fix)",
			}),
		]);
		expect(rows.map((r) => [r.title, r.count, r.at])).toEqual([
			["Title c2", 2, "2026-12-10T12:00:00Z"],
			["Title c3", 1, "2026-12-10T10:00:00Z"],
		]);
	});
});

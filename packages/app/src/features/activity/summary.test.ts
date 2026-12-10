import type { ActivityItem } from "@dashboard/core/insights";
import { describe, expect, it } from "vitest";
import { groupActivity, summarizeCommits } from "./summary";

const activity = (
	kind: ActivityItem["kind"],
	title: string,
	context?: string,
): ActivityItem => ({
	id: `${kind}:${title}`,
	source: "x",
	kind,
	title,
	url: "#",
	at: "2026-01-13T10:00:00Z",
	context,
});

describe("summary", () => {
	const groups = groupActivity([
		activity("meeting", "Standup"),
		activity("pr_reviewed", "Add cache", "acme/api #7"),
		activity("pr_merged", "Fix checkout", "acme/web #12"),
		activity("meeting", "Planning"),
		activity("issue_resolved", "Broken login", "WEB-1 · Done"),
	]);

	it("groups activity in a fixed order", () => {
		expect(groups.map((g) => [g.label, g.items.length])).toEqual([
			["Merged", 1],
			["Resolved", 1],
			["Reviewed", 1],
			["Meetings", 2],
		]);
	});
});

describe("summarizeCommits", () => {
	const commit = (
		title: string,
		context: string,
		at: string,
	): ActivityItem => ({
		id: `c:${title}`,
		source: "github",
		kind: "commit",
		title,
		url: "#",
		at,
		context,
	});

	it("condenses commits per repo and branch, busiest first, with the latest message", () => {
		expect(
			summarizeCommits([
				commit("Add cart", "acme/web (feature/cart)", "2026-01-13T09:00:00Z"),
				commit(
					"Fix rounding",
					"acme/web (feature/cart)",
					"2026-01-13T15:00:00Z",
				),
				commit("Bump deps", "acme/api (main)", "2026-01-13T10:00:00Z"),
			]),
		).toEqual([
			"2 commits to acme/web (feature/cart): Fix rounding",
			"1 commit to acme/api (main): Bump deps",
		]);
	});
});

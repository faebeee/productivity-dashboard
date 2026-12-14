import type { AttentionItem } from "@dashboard/core/attention";
import type { CalendarEvent } from "@dashboard/core/calendar-event";
import type { TodayItem } from "@dashboard/core/today";
import type { WorkItem } from "@dashboard/core/work-item";
import { describe, expect, it } from "vitest";
import { nextUpPrompt, suggestNext } from "./next-up";

const at = (h: number, m = 0) => new Date(2026, 0, 7, h, m);
const urgent = (
	id: string,
	reason: AttentionItem["reason"],
	urgency: AttentionItem["urgency"],
): AttentionItem => ({
	id,
	source: "github",
	reason,
	urgency,
	title: id,
	url: `https://x/${id}`,
	at: at(8).toISOString(),
	label: reason,
});
const note = (
	id: string,
	scheduledAt: Date | null = null,
	minutes: number | null = null,
): TodayItem => ({
	id,
	kind: "note",
	title: id,
	scheduledAt,
	scheduledMinutes: minutes,
	done: false,
	doneAt: null,
	createdAt: at(8),
});
const meeting = (start: Date, end: Date): CalendarEvent => ({
	id: "m",
	source: "google-calendar",
	title: "Planning",
	url: "#",
	start: start.toISOString(),
	end: end.toISOString(),
	allDay: false,
	isOrganizer: false,
});
const wip: WorkItem = {
	id: "jira:1",
	source: "jira",
	kind: "issue",
	title: "WEB-1 Checkout",
	url: "https://x/WEB-1",
	updatedAt: at(8).toISOString(),
};

const ids = (input: Parameters<typeof suggestNext>[0], limit?: number) =>
	suggestNext(input, limit).map((s) => s.id);

describe("suggestNext", () => {
	const empty = {
		now: at(10),
		urgent: [],
		list: [],
		inProgress: [],
		agenda: [],
	};

	it("puts a meeting on now first, then the time box planned for now", () => {
		expect(
			ids({
				...empty,
				urgent: [
					urgent("standup", "meeting", "now"),
					urgent("pr", "review_requested", "today"),
				],
				list: [note("write docs", at(9, 30), 60)],
			}),
		).toEqual(["standup", "today:write docs", "pr"]);
	});

	it("prefers quick things right before a meeting", () => {
		const input = {
			...empty,
			urgent: [
				urgent("bug", "overdue", "today"),
				urgent("review", "review_requested", "today"),
			],
			agenda: [meeting(at(10, 20), at(11))],
		};
		expect(ids(input)).toEqual(["review", "bug"]);
		// With a long free block, the order stays as ranked.
		expect(ids({ ...input, agenda: [meeting(at(14), at(15))] })).toEqual([
			"bug",
			"review",
		]);
	});

	it("falls back to work in progress, then the list, then 'when you can'", () => {
		expect(
			ids(
				{
					...empty,
					urgent: [urgent("later", "security_alert", "soon")],
					inProgress: [wip],
					list: [note("call bank"), note("later today", at(15), 30)],
				},
				5,
			),
		).toEqual(["jira:1", "today:later today", "today:call bank", "later"]);
	});

	it("lists an item once, even when pinned and urgent", () => {
		const pinned: TodayItem = {
			...note("pinned"),
			kind: "item",
			ref: {
				source: "github",
				itemKind: "pull_request",
				itemId: "pr",
				url: "https://x/pr",
			},
		};
		expect(
			ids({
				...empty,
				urgent: [urgent("pr", "checks_failing", "today")],
				list: [pinned],
			}),
		).toEqual(["pr"]);
	});

	it("has nothing to suggest on an empty day", () => {
		expect(ids(empty)).toEqual([]);
	});
});

describe("nextUpPrompt", () => {
	it("rounds the time to the half hour and lists the day", () => {
		const prompt = (now: Date) =>
			nextUpPrompt({
				now,
				urgent: [urgent("Fix login", "overdue", "today")],
				list: [note("Write docs")],
				inProgress: [wip],
				agenda: [meeting(at(14), at(15))],
				sourceName: () => "GitHub",
			});
		expect(prompt(at(10, 5))).toBe(prompt(at(10, 25)));
		expect(prompt(at(10, 5))).toContain("[today] Fix login (GitHub, overdue)");
		expect(prompt(at(10, 5))).toContain("- Write docs");
		expect(prompt(at(10, 5))).toContain("Planning");
	});
});

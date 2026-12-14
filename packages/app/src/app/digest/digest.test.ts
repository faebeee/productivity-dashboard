import type { AttentionItem } from "@dashboard/core/attention";
import type { WorkItem } from "@dashboard/core/work-item";
import { describe, expect, it } from "vitest";
import {
	digestBreakdown,
	digestItems,
	digestNotification,
	dueDigestSlot,
} from "./digest";

const at = (h: number, m = 0) => new Date(2026, 0, 7, h, m);
const work = (id: string, kind: WorkItem["kind"], updated: Date): WorkItem => ({
	id,
	source: "x",
	kind,
	title: id,
	url: `https://x/${id}`,
	updatedAt: updated.toISOString(),
});

describe("digestItems", () => {
	it("keeps what changed since the last digest and isn't urgent", () => {
		const urgent = [{ id: "other", url: "https://x/pr" } as AttentionItem];
		const items = digestItems(
			[
				work("old", "email", at(9)),
				work("mail", "email", at(11)),
				work("pr", "pull_request", at(11, 30)),
				work("ticket", "issue", at(11, 45)),
			],
			urgent,
			at(10).getTime(),
			at(12).getTime(),
		);
		expect(items.map((i) => i.id)).toEqual(["ticket", "mail"]);
	});
});

describe("dueDigestSlot", () => {
	const times = ["12:00", "16:00"];
	it("fires once per slot, and not long after it", () => {
		expect(dueDigestSlot(times, at(11, 59), null)).toBeNull();
		expect(dueDigestSlot(times, at(12, 1), null)).toEqual(at(12));
		expect(dueDigestSlot(times, at(12, 30), at(12, 1).getTime())).toBeNull();
		expect(dueDigestSlot(times, at(16, 5), at(12, 1).getTime())).toEqual(
			at(16),
		);
		expect(dueDigestSlot(times, at(14, 30), null)).toBeNull();
	});
});

describe("digest text", () => {
	it("counts by kind, biggest first", () => {
		const items = [
			work("a", "email", at(11)),
			work("b", "email", at(11)),
			work("c", "issue", at(11)),
			work("d", "pull_request", at(11)),
			work("e", "assigned_pull_request", at(11)),
		];
		expect(digestBreakdown(items)).toBe(
			"2 emails · 2 PR updates · 1 ticket update",
		);
		expect(digestNotification(items)?.title).toBe(
			"Digest: 5 updates that can wait",
		);
		expect(digestNotification([])).toBeNull();
	});
});

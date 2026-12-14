import type { AttentionItem } from "@dashboard/core/attention";
import { describe, expect, it, vi } from "vitest";
import {
	type ActionDeps,
	handleNotificationAction,
} from "./notification-actions";

const item = { id: "github:1" } as AttentionItem;
const now = new Date(2026, 0, 7, 10, 0);

function deps(): ActionDeps {
	return {
		findUrgent: (id) => (id === item.id ? item : undefined),
		dismiss: vi.fn(),
		setTodayDone: vi.fn(),
		markDigestRead: vi.fn(),
		now,
		workdayStart: 9 * 60,
	};
}

describe("handleNotificationAction", () => {
	it("snoozes an urgent item for an hour, or clears it", () => {
		const d = deps();
		handleNotificationAction(
			{ actionId: "snooze-1h", data: { itemId: "github:1" } },
			d,
		);
		expect(d.dismiss).toHaveBeenCalledWith(item, new Date(2026, 0, 7, 11, 0));
		handleNotificationAction(
			{ actionId: "done", data: { itemId: "github:1" } },
			d,
		);
		expect(d.dismiss).toHaveBeenLastCalledWith(item, null);
	});

	it("ignores items that are no longer urgent and unknown buttons", () => {
		const d = deps();
		handleNotificationAction({ actionId: "done", data: { itemId: "gone" } }, d);
		handleNotificationAction({ actionId: "nope", data: {} }, d);
		expect(d.dismiss).not.toHaveBeenCalled();
	});

	it("ticks off a time box and marks the digest read up to when it was sent", () => {
		const d = deps();
		handleNotificationAction(
			{ actionId: "timebox-done", data: { todayId: "t1" } },
			d,
		);
		expect(d.setTodayDone).toHaveBeenCalledWith("t1");
		handleNotificationAction(
			{ actionId: "digest-read", data: { until: "1700000000000" } },
			d,
		);
		expect(d.markDigestRead).toHaveBeenCalledWith(1_700_000_000_000);
		handleNotificationAction(
			{ actionId: "digest-read", data: { until: "x" } },
			d,
		);
		expect(d.markDigestRead).toHaveBeenCalledTimes(1);
	});
});

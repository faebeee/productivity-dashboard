import type { AttentionItem } from "@dashboard/core/attention";
import { snoozeUntil } from "@dashboard/core/dismissal";
import type {
	DesktopNotification,
	NotificationAction,
} from "@dashboard/platform/host";

/** Buttons on an urgent item's notification. */
export const URGENT_BUTTONS: DesktopNotification["actions"] = [
	{ id: "snooze-1h", title: "Snooze 1 hour" },
	{ id: "done", title: "Done" },
];

/** Button on a time box's notification. */
export const TIME_BOX_BUTTONS: DesktopNotification["actions"] = [
	{ id: "timebox-done", title: "Mark done" },
];

/** Button on the digest notification. */
export const DIGEST_BUTTONS: DesktopNotification["actions"] = [
	{ id: "digest-read", title: "Mark as read" },
];

export interface ActionDeps {
	/** The urgent item with this id, if it's still urgent. */
	findUrgent: (id: string) => AttentionItem | undefined;
	dismiss: (item: AttentionItem, until: Date | null) => void;
	setTodayDone: (id: string) => void;
	markDigestRead: (until: number) => void;
	now: Date;
	/** Minutes after midnight, for snoozes. */
	workdayStart: number;
}

/**
 * Pure apart from `deps`: carries out a notification button. Unknown or
 * stale buttons (the item is no longer urgent) do nothing.
 */
export function handleNotificationAction(
	{ actionId, data }: NotificationAction,
	deps: ActionDeps,
): void {
	switch (actionId) {
		case "snooze-1h":
		case "done": {
			const item = data.itemId ? deps.findUrgent(data.itemId) : undefined;
			if (!item) return;
			deps.dismiss(
				item,
				actionId === "done"
					? null
					: snoozeUntil("1h", deps.now, deps.workdayStart),
			);
			return;
		}
		case "timebox-done":
			if (data.todayId) deps.setTodayDone(data.todayId);
			return;
		case "digest-read": {
			const until = Number(data.until);
			if (Number.isFinite(until) && until > 0) deps.markDigestRead(until);
			return;
		}
	}
}

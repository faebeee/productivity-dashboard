import type {
	DesktopNotification,
	NotificationAction,
} from "@dashboard/platform/host";

/** What travels in a notification's `extra` and comes back with an action. */
export interface NotificationExtra {
	open?: string;
	data?: Record<string, string>;
}

/** The plugin's id for a click on the notification itself. */
export const TAP = "tap";

/**
 * Pure: one action type per set of buttons ("snooze-1h|done"), so equal
 * button sets share a registration.
 */
export function actionTypeId(
	actions: DesktopNotification["actions"],
): string | undefined {
	return actions && actions.length > 0
		? `buttons:${actions.map((a) => a.id).join("|")}`
		: undefined;
}

/** Pure: the payload stored with a notification. */
export function notificationExtra(n: DesktopNotification): NotificationExtra {
	return { open: n.open, data: n.data };
}

/** Only in-app paths may be opened from a notification. */
const isAppPath = (path: unknown): path is string =>
	typeof path === "string" && path.startsWith("/") && !path.startsWith("//");

/**
 * Pure: what to do with an action the plugin reports. A click opens the
 * notification's page (Today when it has none); a button goes to the app.
 */
export function routeAction(event: {
	actionId: string;
	notification: { extra?: Record<string, unknown> } | null;
}):
	| { type: "open"; path: string }
	| { type: "action"; action: NotificationAction } {
	const extra = (event.notification?.extra ?? {}) as NotificationExtra;
	if (event.actionId === TAP) {
		return {
			type: "open",
			path: isAppPath(extra.open) ? extra.open : "/today",
		};
	}
	const data: Record<string, string> = {};
	if (extra.data && typeof extra.data === "object") {
		for (const [key, value] of Object.entries(extra.data))
			if (typeof value === "string") data[key] = value;
	}
	return { type: "action", action: { actionId: event.actionId, data } };
}

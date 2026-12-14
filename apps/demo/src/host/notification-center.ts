import type {
	DesktopNotification,
	NotificationAction,
} from "@dashboard/platform/host";

/** A notification the demo "sent", shown in the page's notification panel. */
export interface ShownNotification extends DesktopNotification {
	id: number;
	at: Date;
}

/**
 * Stands in for the OS notification centre: keeps what the app sent and
 * lets the panel click it or its buttons, like the desktop shell would.
 */
export function createNotificationCenter(navigate: (path: string) => void) {
	let shown: ShownNotification[] = [];
	let next = 1;
	const listeners = new Set<() => void>();
	const actionHandlers = new Set<(action: NotificationAction) => void>();
	const emit = () => {
		for (const listener of listeners) listener();
	};
	return {
		add(notification: DesktopNotification) {
			shown = [{ ...notification, id: next++, at: new Date() }, ...shown].slice(
				0,
				30,
			);
			emit();
		},
		list: () => shown,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		onAction(handler: (action: NotificationAction) => void) {
			actionHandlers.add(handler);
			return () => actionHandlers.delete(handler);
		},
		/** A click on the notification: opens its page (in-app paths only, like the desktop). */
		open(id: number) {
			const notification = shown.find((n) => n.id === id);
			const path = notification?.open;
			navigate(
				path?.startsWith("/") && !path.startsWith("//") ? path : "/today",
			);
			this.dismiss(id);
		},
		/** A click on one of its buttons: handled by the app without opening a page. */
		act(id: number, actionId: string) {
			const notification = shown.find((n) => n.id === id);
			if (!notification) return;
			for (const handler of actionHandlers)
				handler({ actionId, data: notification.data ?? {} });
			this.dismiss(id);
		},
		dismiss(id: number) {
			shown = shown.filter((n) => n.id !== id);
			emit();
		},
	};
}

export type NotificationCenter = ReturnType<typeof createNotificationCenter>;

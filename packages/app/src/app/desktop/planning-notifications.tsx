import type { DesktopNotification } from "@dashboard/platform/host";
import { getHost } from "@dashboard/platform/host";
import { minutesOfDay, preferences } from "@dashboard/platform/preferences";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useAttention } from "#/features/attention/queries";
import { feedQueries } from "#/features/feed/queries";
import { workdayOn } from "#/features/today/briefing";
import { todayQueries } from "#/features/today/queries";
import { dueTimeBoxes, timeBoxReminderKey } from "#/features/today/time-box";
import {
	shouldRemindWrapUp,
	WRAP_UP_MARK,
	WRAP_UP_REMINDED_MARK,
	wrapUpSummary,
} from "#/features/today/wrap-up";
import { readMark, useMarksReady, writeMark } from "#/lib/day-marks";
import { localDayKey } from "#/lib/time";
import {
	DIGEST_DEFAULT_LOOKBACK_MS,
	DIGEST_SENT_MARK,
	digestItems,
	digestNotification,
	dueDigestSlot,
} from "../digest/digest";
import { DIGEST_BUTTONS, TIME_BOX_BUTTONS } from "./notification-actions";

/** Time-box reminders already sent (see timeBoxReminderKey). */
const TIME_BOX_MARK = "timebox.reminded";

function readKeys(mark: string): Set<string> {
	try {
		const parsed: unknown = JSON.parse(readMark(mark) ?? "[]");
		return new Set(
			Array.isArray(parsed)
				? parsed.filter((k): k is string => typeof k === "string")
				: [],
		);
	} catch {
		return new Set();
	}
}

/** Re-render every `ms`, so time-based rules run without new data. */
function useTick(ms: number): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const id = setInterval(() => setNow(Date.now()), ms);
		return () => clearInterval(id);
	}, [ms]);
	return now;
}

const notify = (notification: DesktopNotification) =>
	getHost()
		.desktop.notify(notification)
		.catch((cause) => console.error("Notification failed", cause));

const time = new Intl.DateTimeFormat(undefined, {
	hour: "2-digit",
	minute: "2-digit",
});

/**
 * Headless: notifications that follow the clock rather than urgency: a
 * time box starting, the end-of-day wrap-up, and the digest. Mounted by
 * DesktopSync, so they work while the window is hidden.
 */
export function PlanningNotifications() {
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const tick = useTick(30_000);
	// What was already sent is in the marks: nothing goes out before they load.
	const ready = useMarksReady();
	const list = useQuery({
		...todayQueries.list(),
		refetchIntervalInBackground: true,
	});
	const clock = useQuery(todayQueries.clock());
	const urgent = useAttention();
	const feed = useQuery({
		...feedQueries.all(),
		enabled: prefs.notifications && prefs.digest.enabled,
		refetchInterval: 5 * 60_000,
		refetchIntervalInBackground: true,
	});

	// A time box starts.
	useEffect(() => {
		if (!ready || !list.data || !prefs.notifications) return;
		const now = new Date(tick);
		const reminded = readKeys(TIME_BOX_MARK);
		const due = dueTimeBoxes(list.data, now, reminded);
		if (due.length === 0) return;
		for (const entry of due) {
			reminded.add(timeBoxReminderKey(entry));
			notify({
				title: `Time for: ${entry.item.title}`,
				body: `Planned ${time.format(entry.box.start)}–${time.format(entry.box.end)}`,
				open: "/today",
				actions: TIME_BOX_BUTTONS,
				data: { todayId: entry.item.id },
			});
		}
		// Only today's keys: the list never grows past a day.
		const today = localDayKey(tick);
		writeMark(
			TIME_BOX_MARK,
			JSON.stringify(
				[...reminded].filter(
					(key) => localDayKey(Number(key.split("@")[1])) === today,
				),
			),
		);
	}, [list.data, tick, prefs.notifications, ready]);

	// The workday ends: wrap it up.
	useEffect(() => {
		if (!ready || !list.data || !prefs.notifications || !prefs.eveningWrapUp)
			return;
		const now = new Date(tick);
		const workday = workdayOn(
			now,
			minutesOfDay(prefs.workdayStart),
			minutesOfDay(prefs.workdayEnd),
		);
		const marks = {
			wrapped: readMark(WRAP_UP_MARK),
			reminded: readMark(WRAP_UP_REMINDED_MARK),
		};
		if (!shouldRemindWrapUp(now, workday, marks)) return;
		writeMark(WRAP_UP_REMINDED_MARK, localDayKey(tick));
		notify({
			title: "Time to wrap up your day",
			body: wrapUpSummary({
				list: list.data,
				clock: clock.data?.items ?? [],
			}),
			open: "/wrap-up",
		});
	}, [list.data, clock.data, tick, prefs, ready]);

	// The digest: what can wait, a few times a day.
	useEffect(() => {
		if (!ready || !feed.data || !urgent.data) return;
		if (!prefs.notifications || !prefs.digest.enabled) return;
		const now = new Date(tick);
		const sentMark = readMark(DIGEST_SENT_MARK);
		const lastSent = sentMark ? Number(sentMark) : null;
		const slot = dueDigestSlot(prefs.digest.times, now, lastSent);
		if (!slot) return;
		writeMark(DIGEST_SENT_MARK, String(tick));
		const since = lastSent ?? tick - DIGEST_DEFAULT_LOOKBACK_MS;
		const notification = digestNotification(
			digestItems(feed.data.items, urgent.data.items, since, tick),
		);
		if (notification)
			notify({
				...notification,
				open: "/digest",
				actions: DIGEST_BUTTONS,
				data: { until: String(tick) },
			});
	}, [feed.data, urgent.data, tick, prefs, ready]);

	return null;
}

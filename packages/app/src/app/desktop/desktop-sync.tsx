import type { AttentionItem } from "@dashboard/core/attention";
import { getHost } from "@dashboard/platform/host";
import { minutesOfDay, preferences } from "@dashboard/platform/preferences";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useSources } from "#/components/source-kit/source-context";
import { selectAlerts } from "#/features/attention/alerts";
import { useAttention, useDismissItem } from "#/features/attention/queries";
import {
	briefingSummary,
	buildBriefing,
	workdayOn,
} from "#/features/today/briefing";
import { todayQueries, useSetTodayDone } from "#/features/today/queries";
import { readMark, useMarksReady, writeMark } from "#/lib/day-marks";
import { localDayKey } from "#/lib/time";
import { DIGEST_READ_MARK } from "../digest/digest";
import { WeeklyReportGenerator } from "../weekly-reports/weekly-report-generator";
import {
	handleNotificationAction,
	URGENT_BUTTONS,
} from "./notification-actions";
import { PlanningNotifications } from "./planning-notifications";

/** Persisted so restarting the app doesn't repeat notifications. */
const SEEN_KEY = "attention.notified";
/** Day (YYYY-MM-DD) the morning briefing was last sent. */
const BRIEFING_KEY = "briefing.lastDay";
/** More than this at once collapses into one summary notification. */
const MAX_INDIVIDUAL_ALERTS = 3;

/**
 * Headless: mirrors the urgent items into the menu bar, Dock badge and
 * desktop notifications. Mounted once at the root, so it keeps working while
 * the window is hidden.
 */
export function DesktopSync() {
	const { data } = useAttention();
	const sources = useSources();
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const { notifications } = prefs;
	const agenda = useQuery(todayQueries.agenda());
	// Which alerts and briefings were sent is in the marks: wait for them.
	const ready = useMarksReady();
	const dismiss = useDismissItem();
	const setTodayDone = useSetTodayDone();

	// Buttons on notifications (Snooze, Done, Mark as read). The latest
	// urgent items and mutations are read through a ref, so one listener lasts.
	const latest = useRef({ items: data?.items ?? [], dismiss, setTodayDone });
	latest.current = { items: data?.items ?? [], dismiss, setTodayDone };
	useEffect(
		() =>
			getHost().desktop.onNotificationAction((action) => {
				const { items, dismiss, setTodayDone } = latest.current;
				handleNotificationAction(action, {
					findUrgent: (id) => items.find((item) => item.id === id),
					dismiss: (item, until) => dismiss.mutate({ item, until }),
					setTodayDone: (id) => setTodayDone.mutate({ id, done: true }),
					markDigestRead: (until) => writeMark(DIGEST_READ_MARK, String(until)),
					now: new Date(),
					workdayStart: minutesOfDay(preferences.get().workdayStart),
				});
			}),
		[],
	);

	// Morning briefing: once a day, the first time we have data during work hours.
	useEffect(() => {
		if (!data || !agenda.data || !ready) return;
		if (!notifications || !prefs.morningBriefing) return;
		const now = new Date();
		const workday = workdayOn(
			now,
			minutesOfDay(prefs.workdayStart),
			minutesOfDay(prefs.workdayEnd),
		);
		if (now < workday.start || now >= workday.end) return;
		const today = localDayKey(now.getTime());
		if (readMark(BRIEFING_KEY, { global: true }) === today) return;
		writeMark(BRIEFING_KEY, today, { global: true });

		const summary = briefingSummary(
			buildBriefing(agenda.data.items, data.items, workday, now),
		);
		getHost()
			.desktop.notify({ title: "Your day", body: summary, open: "/today" })
			.catch((cause) => console.error("Notification failed", cause));
	}, [data, agenda.data, notifications, prefs, ready]);

	useEffect(() => {
		if (!data) return;
		const { items } = data;
		const nameOf = (item: AttentionItem) =>
			sources[item.source]?.name ?? item.source;

		const { desktop } = getHost();
		desktop
			.setUrgentSummary({
				count: items.length,
				items: items.map((item) => ({
					id: item.id,
					title: item.title,
					detail: `${nameOf(item)} · ${item.label}`,
					url: item.url,
				})),
			})
			.catch((cause) => console.error("Could not update the tray", cause));

		if (!ready) return;
		const { alerts, seen } = selectAlerts(items, loadSeen());
		saveSeen(seen);
		if (!notifications || alerts.length === 0) return;

		const toSend =
			alerts.length > MAX_INDIVIDUAL_ALERTS
				? [
						{
							title: `${alerts.length} things need your attention`,
							body: alerts.map((a) => a.title).join(" · "),
							open: "/urgent",
						},
					]
				: alerts.map((item) => ({
						title: item.title,
						body: [nameOf(item), item.label, item.context]
							.filter(Boolean)
							.join(" · "),
						open: "/urgent",
						actions: URGENT_BUTTONS,
						data: { itemId: item.id },
					}));
		for (const notification of toSend) {
			desktop
				.notify(notification)
				.catch((cause) => console.error("Notification failed", cause));
		}
	}, [data, sources, notifications, ready]);

	return (
		<>
			<PlanningNotifications />
			<WeeklyReportGenerator />
		</>
	);
}

function loadSeen(): Set<string> | null {
	const raw = readMark(SEEN_KEY);
	if (raw === null) return null;
	try {
		const parsed: unknown = JSON.parse(raw);
		return Array.isArray(parsed)
			? new Set(parsed.filter((k): k is string => typeof k === "string"))
			: null;
	} catch {
		return null;
	}
}

function saveSeen(seen: Set<string>) {
	const value = JSON.stringify([...seen]);
	// Runs every minute: only write what changed.
	if (readMark(SEEN_KEY) !== value) writeMark(SEEN_KEY, value);
}

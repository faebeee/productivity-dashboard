import { getHost } from "@dashboard/platform/host";
import { preferences, viewedContext } from "@dashboard/platform/preferences";
import { useQuery } from "@tanstack/react-query";
import {
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { useAiSummary } from "#/features/ai-summary/use-ai-summary";
import type { Week } from "#/lib/weeks";
import { summaryUserPrompt } from "../daily-review/summary-prompt";
import {
	statLines,
	weeklySystemPrompt,
	weekRange,
} from "../weekly-review/build-week";
import { useWeekData } from "../weekly-review/use-week-data";
import { useSaveWeeklyReport, weeklyReportQueries } from "./queries";
import {
	dueReportWeek,
	reportTitle,
	snapshotSummary,
	type WeeklyReportSnapshot,
} from "./snapshot";

/** How often the clock is checked. */
const TICK_MS = 60_000;
/**
 * When a source fails, retry for this long so the report is complete;
 * after that it's saved anyway, listing what's missing.
 */
const COMPLETE_DATA_GRACE_MS = 2 * 60 * 60_000;
const RETRY_MS = 5 * 60_000;

/**
 * Headless: saves the weekly report of the viewed context every Friday at
 * the time in Preferences (or as soon as the app runs after it), once per
 * week. Saved reports are never changed. Mounted by DesktopSync, so it
 * works while the window is hidden.
 */
export function WeeklyReportGenerator() {
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const { enabled, time } = prefs.weeklyReport;
	const contextId = viewedContext(prefs).id;
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const id = setInterval(() => setNow(Date.now()), TICK_MS);
		return () => clearInterval(id);
	}, []);

	const dueKey = dueReportWeek(new Date(now), time).key;
	// Stable while the due week stays the same, so queries keep their keys.
	// biome-ignore lint/correctness/useExhaustiveDependencies: keyed by week
	const week = useMemo(() => dueReportWeek(new Date(now), time), [dueKey]);
	const existing = useQuery({
		...weeklyReportQueries.exists(contextId, week.key),
		enabled,
	});

	if (!enabled || existing.isPending || existing.isError || existing.data)
		return null;
	return (
		<SaveWeeklyReport
			key={`${contextId}|${week.key}`}
			contextId={contextId}
			week={week}
		/>
	);
}

function SaveWeeklyReport({
	contextId,
	week,
}: {
	contextId: string;
	week: Week;
}) {
	const started = useMemo(() => Date.now(), []);
	const running = started < week.to.getTime();
	const now = useMemo(
		() => new Date(Math.min(started, week.to.getTime())),
		[started, week],
	);
	const data = useWeekData({ week, now, running });
	// The AI weekly summary of this week, if you made one (never requested
	// here). Same scope and prompt as the Weekly review page in Markdown.
	const pageTitle = weekRange(running ? "this_week" : "last_week", now).title;
	const ai = useAiSummary({
		scope: `week|${week.key}|markdown`,
		system: weeklySystemPrompt("markdown"),
		prompt: summaryUserPrompt({
			periodTitle: pageTitle,
			review: data.review,
			notes: [],
			plannedTitle: "Still open",
			facts: statLines(data.stats),
		}),
		enabled: data.settled,
	});
	const save = useSaveWeeklyReport();
	const saving = useRef(false);

	const incomplete = data.errors.length > 0;
	const { refetch } = data;
	// A source failed: try again now and then while the grace period lasts.
	useEffect(() => {
		if (!incomplete) return;
		const id = setInterval(() => void refetch(), RETRY_MS);
		return () => clearInterval(id);
	}, [incomplete, refetch]);
	const [, setTick] = useState(0);
	useEffect(() => {
		if (!incomplete) return;
		const id = setTimeout(
			() => setTick((t) => t + 1),
			Math.max(0, started + COMPLETE_DATA_GRACE_MS - Date.now()),
		);
		return () => clearTimeout(id);
	}, [incomplete, started]);

	useEffect(() => {
		if (saving.current || !data.settled || data.failed || ai.loading) return;
		if (incomplete && Date.now() - started < COMPLETE_DATA_GRACE_MS) return;
		saving.current = true;
		const shown = ai.shown;
		const snapshot: WeeklyReportSnapshot = {
			version: 1,
			title: reportTitle(week),
			from: week.from.toISOString(),
			to: week.to.toISOString(),
			coveredUntil: now.toISOString(),
			stats: data.stats,
			highlights: data.review.done.lines,
			open: data.review.today.lines,
			blockers: data.review.blockers.lines,
			days: data.days,
			projects: data.projects,
			ai: shown
				? {
						text: shown.text,
						providerId: shown.providerId,
						model: shown.model,
						createdAt: shown.createdAt.toISOString(),
						outdated: ai.outdated,
					}
				: null,
			missingSources: [
				...new Set(
					data.errors.flatMap((e) =>
						e.integrationId ? [e.integrationId] : [],
					),
				),
			],
		};
		save.mutate(
			{ contextId, week, snapshot },
			{
				onSuccess: (report) => {
					if (!report || !preferences.get().notifications) return;
					void getHost()
						.desktop.notify({
							title: "Weekly report saved",
							body: `${report.snapshot.title}: ${snapshotSummary(report.snapshot)}`,
							open: `/reports/${report.id}`,
						})
						.catch((cause) => console.error("Notification failed", cause));
				},
				onError: (cause) => {
					console.error("Could not save the weekly report", cause);
					saving.current = false;
				},
			},
		);
	});

	return null;
}

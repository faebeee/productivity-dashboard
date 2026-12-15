import { minutesOfDay, preferences } from "@dashboard/platform/preferences";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { activityQueries } from "#/features/activity/queries";
import { todayQueries } from "#/features/today/queries";
import { waitingQueries } from "#/features/waiting/queries";
import type { Week } from "#/lib/weeks";
import {
	buildDailyReview,
	collectProjects,
} from "../daily-review/build-review";
import { periodStats } from "../trends/period-stats";
import { dayBars } from "./build-week";

/**
 * Everything the Weekly review shows about one week: the review (done,
 * open, blockers), numbers, output per day and projects. Shared by the
 * Weekly review page and the saved weekly report.
 *
 * `now` is the moment the week is looked at (at most its end); `running`
 * weeks also get what's still open and your blockers, which are about now.
 */
export function useWeekData({
	week,
	now,
	running,
}: {
	week: Week;
	now: Date;
	running: boolean;
}) {
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const activity = useQuery(activityQueries.between(week.from, week.to));
	const agenda = useQuery(todayQueries.agendaBetween(week.from, week.to));
	const completed = useQuery(todayQueries.completedSince(week.from));
	const todayList = useQuery({ ...todayQueries.list(), enabled: running });
	const waiting = useQuery({ ...waitingQueries.all(), enabled: running });

	const finished = useMemo(
		() =>
			(completed.data ?? []).filter(
				(t) => t.doneAt && t.doneAt.getTime() < week.to.getTime(),
			),
		[completed.data, week],
	);
	const input = useMemo(
		() => ({
			activity: activity.data?.items ?? [],
			completed: finished,
			// Open items and blockers are about now: only for the running week.
			openToday: running ? (todayList.data ?? []).filter((t) => !t.done) : [],
			agenda: [],
			waiting: running ? (waiting.data?.items ?? []) : [],
			now,
		}),
		[activity.data, finished, todayList.data, waiting.data, running, now],
	);
	const review = useMemo(() => buildDailyReview(input), [input]);
	const projects = useMemo(() => collectProjects(input), [input]);
	const stats = useMemo(
		() =>
			periodStats({
				activity: input.activity,
				events: agenda.data?.items ?? [],
				completed: finished,
				from: week.from,
				to: week.to,
				now,
				workday: {
					start: minutesOfDay(prefs.workdayStart),
					end: minutesOfDay(prefs.workdayEnd),
				},
			}),
		[input.activity, agenda.data, finished, week, now, prefs],
	);
	const days = useMemo(
		() => dayBars(input.activity, week, now),
		[input.activity, week, now],
	);

	const queries = [activity, agenda, completed];
	const runningQueries = running ? [todayList, waiting] : [];
	const { refetch: refetchActivity } = activity;
	const { refetch: refetchAgenda } = agenda;
	const refetch = useCallback(
		() => Promise.all([refetchActivity(), refetchAgenda()]),
		[refetchActivity, refetchAgenda],
	);
	return {
		activity,
		review,
		projects,
		stats,
		days,
		/** The week's own data is still loading (the page shows "…"). */
		loading: queries.some((q) => q.isPending),
		/** Everything, open items and blockers included, has loaded. */
		settled: [...queries, ...runningQueries].every((q) => !q.isPending),
		/** A query failed as a whole (not one source). */
		failed: [...queries, ...runningQueries].some((q) => q.isError),
		/** Sources whose activity or meetings failed while the others loaded. */
		errors: [...(activity.data?.errors ?? []), ...(agenda.data?.errors ?? [])],
		refetch,
	};
}

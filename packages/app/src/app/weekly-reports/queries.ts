import type { StoredWeeklyReport } from "@dashboard/platform/repositories/weekly-report-repository";
import { getServices } from "@dashboard/platform/services";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import type { Week } from "#/lib/weeks";
import {
	parseSnapshot,
	type WeeklyReport,
	type WeeklyReportSnapshot,
} from "./snapshot";

const KEY = ["local", "weekly-reports"] as const;

/** Stored row → report; null when its content can't be read. */
function toReport(row: StoredWeeklyReport): WeeklyReport | null {
	const snapshot = parseSnapshot(row.content);
	return snapshot
		? { id: row.id, weekKey: row.weekKey, createdAt: row.createdAt, snapshot }
		: null;
}

const repo = async () => (await getServices()).weeklyReports;

/** Saved weekly reports (local database only, never refetched on a timer). */
export const weeklyReportQueries = {
	/** A context's reports, newest week first. */
	list: (contextId: string) =>
		queryOptions({
			queryKey: [...KEY, "list", contextId],
			queryFn: async () =>
				(await (await repo()).list(contextId))
					.map(toReport)
					.filter((r): r is WeeklyReport => r !== null),
			staleTime: Number.POSITIVE_INFINITY,
		}),

	detail: (id: string) =>
		queryOptions({
			queryKey: [...KEY, "detail", id],
			queryFn: async () => {
				const row = await (await repo()).get(id);
				return row ? toReport(row) : null;
			},
			staleTime: Number.POSITIVE_INFINITY,
		}),

	/** Whether a week already has its report (its id, or null). */
	exists: (contextId: string, weekKey: string) =>
		queryOptions({
			queryKey: [...KEY, "exists", contextId, weekKey],
			queryFn: async () =>
				(await (await repo()).find(contextId, weekKey))?.id ?? null,
			staleTime: Number.POSITIVE_INFINITY,
		}),
};

/**
 * Saves a week's report. A week that already has one keeps it: the stored
 * report is returned unchanged.
 */
export function useSaveWeeklyReport() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (input: {
			contextId: string;
			week: Week;
			snapshot: WeeklyReportSnapshot;
		}) => {
			const row = await (await repo()).create({
				contextId: input.contextId,
				weekKey: input.week.key,
				weekFrom: input.week.from,
				weekTo: input.week.to,
				content: JSON.stringify(input.snapshot),
			});
			return toReport(row);
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
	});
}

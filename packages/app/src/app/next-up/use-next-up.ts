import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useAttention } from "#/features/attention/queries";
import { todayQueries } from "#/features/today/queries";
import { type NextUpInput, suggestNext } from "./next-up";

/**
 * Today's inputs for "what next" and the rule-based suggestions. Usually
 * all cached already (Today, the badge and the tray use the same queries).
 */
export function useNextUp(limit = 3) {
	const urgent = useAttention();
	const list = useQuery(todayQueries.list());
	const inProgress = useQuery(todayQueries.inProgress());
	const agenda = useQuery(todayQueries.agenda());
	const loading = urgent.isPending || list.isPending || agenda.isPending;

	const input = useMemo<NextUpInput>(
		() => ({
			now: new Date(),
			urgent: urgent.data?.items ?? [],
			list: list.data ?? [],
			inProgress: inProgress.data?.items ?? [],
			agenda: agenda.data?.items ?? [],
		}),
		[urgent.data, list.data, inProgress.data, agenda.data],
	);
	const suggestions = useMemo(() => suggestNext(input, limit), [input, limit]);
	return { input, suggestions, loading };
}

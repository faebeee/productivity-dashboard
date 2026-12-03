import type { DashboardLayout } from "@dashboard/core/layout";
import type { WidgetDefinition } from "@dashboard/core/widget";
import { viewedContext } from "@dashboard/platform/preferences";
import {
	useMutation,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { queryKeys } from "#/lib/query-keys";
import { saveDashboardLayout } from "./fetchers";
import { defaultLayout, type WidgetPlacement } from "./model";
import { layoutQueries } from "./queries";

const SAVE_DEBOUNCE_MS = 600;

interface PendingLayout {
	layout: DashboardLayout;
	contextId: string;
}

/**
 * Layout state with optimistic updates and debounced persistence.
 * Falls back to the default layout when nothing has been saved yet.
 */
export function useDashboardLayout(
	catalog: readonly WidgetDefinition[],
	placements?: readonly WidgetPlacement[],
) {
	const queryClient = useQueryClient();
	const { data: saved } = useSuspenseQuery(layoutQueries.current());
	const fallback = useMemo(
		() => defaultLayout(catalog, placements),
		[catalog, placements],
	);
	const layout = saved ?? fallback;

	const save = useMutation({
		mutationFn: (next: PendingLayout) =>
			saveDashboardLayout(next.layout, next.contextId),
	});

	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const pending = useRef<PendingLayout | undefined>(undefined);

	const flush = useCallback(() => {
		clearTimeout(timer.current);
		if (pending.current) {
			save.mutate(pending.current);
			pending.current = undefined;
		}
	}, [save.mutate]);

	const setLayout = useCallback(
		(next: DashboardLayout) => {
			queryClient.setQueryData(queryKeys.layout, next);
			// Remember the context now: the debounced save may run after a switch.
			pending.current = { layout: next, contextId: viewedContext().id };
			clearTimeout(timer.current);
			timer.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
		},
		[queryClient, flush],
	);

	// Don't lose the last change when navigating away mid-debounce.
	useEffect(() => flush, [flush]);

	/** Back to the default layout (saved, so it sticks). */
	const resetLayout = useCallback(
		() => setLayout(fallback),
		[setLayout, fallback],
	);

	return {
		layout,
		defaultLayout: fallback,
		setLayout,
		resetLayout,
		isSaving: save.isPending,
		saveError: save.error,
	};
}

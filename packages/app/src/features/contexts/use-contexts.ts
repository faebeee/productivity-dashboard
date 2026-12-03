import { type Context, isIntegrationEnabled } from "@dashboard/core/context";
import {
	activeContext,
	isShowingAllContexts,
	preferences,
	setActiveContext,
	viewedContext,
} from "@dashboard/platform/preferences";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { queryKeys } from "#/lib/query-keys";

export interface ContextsState {
	contexts: Context[];
	/** The context you work in (what settings edit). */
	active: Context;
	/** What the app shows: `active`, or every context combined. */
	viewed: Context;
	showingAll: boolean;
}

/** Every context, the active and the viewed one; re-renders on change. */
export function useContexts(): ContextsState {
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	return useMemo(
		() => ({
			contexts: prefs.contexts,
			active: activeContext(prefs),
			viewed: viewedContext(prefs),
			showingAll: isShowingAllContexts(prefs),
		}),
		[prefs],
	);
}

/** The context you work in (settings, rules, new Today items). */
export function useActiveContext(): Context {
	return useContexts().active;
}

/** What the app shows (a context, or all of them combined). */
export function useViewedContext(): Context {
	return useContexts().viewed;
}

/** Whether an integration is turned on in what the app shows. */
export function useIsIntegrationEnabled(): (integrationId: string) => boolean {
	const viewed = useViewedContext();
	return useCallback(
		(integrationId: string) => isIntegrationEnabled(viewed, integrationId),
		[viewed],
	);
}

/**
 * Everything read through the active context: provider data, the layout and
 * the Today list. Dismissals, connections and OAuth clients are shared.
 */
const CONTEXT_SCOPED_KEYS = [
	queryKeys.combined,
	queryKeys.integrations,
	queryKeys.layout,
	queryKeys.today,
] as const;

/**
 * Drops the cached data of the previous context, so nothing of it shows
 * after a switch (reset, not invalidate). The SQLite HTTP cache is shared,
 * so refetching is mostly cheap.
 */
export function useResetContextData() {
	const queryClient = useQueryClient();
	return useCallback(
		() =>
			Promise.all(
				CONTEXT_SCOPED_KEYS.map((queryKey) =>
					queryClient.resetQueries({ queryKey }),
				),
			),
		[queryClient],
	);
}

/** Switches to a context, or to every context combined (ALL_CONTEXTS_ID). */
export function useSwitchContext() {
	const reset = useResetContextData();
	return useCallback(
		(id: string) => {
			if (id === viewedContext().id) return;
			setActiveContext(id);
			void reset();
		},
		[reset],
	);
}

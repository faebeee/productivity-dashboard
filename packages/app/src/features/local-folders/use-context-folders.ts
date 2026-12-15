import {
	foldersInNoContext,
	setLocalFolderShown,
} from "@dashboard/core/context";
import type { LocalFolder } from "@dashboard/platform/host";
import {
	activeContext,
	preferences,
	updateContext,
	viewedContext,
} from "@dashboard/platform/preferences";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { localFoldersHost } from "./fetchers";
import { localQueries } from "./queries";

/**
 * The local folders of the viewed context (every context's in "All
 * contexts"). Other contexts' folders stay hidden.
 *
 * Folders no context shows (added before folders were per context) go to
 * the context you work in, so nothing disappears.
 */
export function useContextFolders() {
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const query = useQuery({
		...localQueries.folders(),
		enabled: Boolean(localFoldersHost()),
	});

	const orphans = useMemo(
		() =>
			foldersInNoContext(
				prefs.contexts,
				(query.data ?? []).map((f) => f.path),
			),
		[prefs.contexts, query.data],
	);
	useEffect(() => {
		if (orphans.length === 0) return;
		updateContext((context) =>
			orphans.reduce(
				(next, folder) => setLocalFolderShown(next, folder, true),
				context,
			),
		);
	}, [orphans]);

	const shown = new Set(viewedContext(prefs).localFolders);
	const all = query.data ?? [];
	return {
		query,
		/** In the order they were added to the context. */
		folders: [...shown].flatMap((path) => {
			const folder = all.find((f) => f.path === path);
			return folder ? [folder] : [];
		}),
		/** Where "Add folder" puts a folder (the context you came from in All). */
		target: activeContext(prefs),
	};
}

export type ContextFolders = ReturnType<typeof useContextFolders>;
export type { LocalFolder };

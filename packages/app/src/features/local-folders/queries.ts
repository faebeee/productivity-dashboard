import { setLocalFolderShown } from "@dashboard/core/context";
import {
	preferences,
	updateContext,
	viewedContextIds,
} from "@dashboard/platform/preferences";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import {
	addLocalFolder,
	listLocalFolders,
	loadFileDiff,
	loadRecentBranches,
	loadRepoState,
	removeLocalFolder,
} from "./fetchers";
import type { ChangedFile } from "./git";

const keys = {
	all: ["local", "folders"] as const,
	folders: ["local", "folders", "list"] as const,
	repo: (repo: string) => ["local", "folders", "repo", repo] as const,
};

/** git status is cheap: refresh every 30 seconds and when the window gets focus. */
const REPO_REFRESH_MS = 30_000;

export const localQueries = {
	/** The added folders and their repositories (found again on refresh). */
	folders: () =>
		queryOptions({
			queryKey: keys.folders,
			queryFn: listLocalFolders,
			staleTime: 5 * 60_000,
		}),

	repo: (repo: string) =>
		queryOptions({
			queryKey: keys.repo(repo),
			queryFn: () => loadRepoState(repo),
			staleTime: 10_000,
			refetchInterval: REPO_REFRESH_MS,
			refetchOnWindowFocus: true,
		}),

	branches: (repo: string) =>
		queryOptions({
			queryKey: [...keys.repo(repo), "branches"],
			queryFn: () => loadRecentBranches(repo),
			staleTime: 30_000,
		}),

	fileDiff: (repo: string, file: ChangedFile) =>
		queryOptions({
			// The line counts change with the content: a new diff then.
			queryKey: [
				...keys.repo(repo),
				"diff",
				file.path,
				file.untracked,
				file.added,
				file.removed,
			],
			queryFn: () => loadFileDiff(repo, file),
			staleTime: 10_000,
		}),
};

/**
 * Picks a folder and shows it in the context you work in (the one you came
 * from while "All contexts" shows). A folder you already have elsewhere is
 * just added to this context.
 */
export function useAddLocalFolder() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: addLocalFolder,
		onSuccess: async (folder) => {
			if (!folder) return;
			showLocalFolder(folder);
			await queryClient.invalidateQueries({ queryKey: keys.folders });
		},
	});
}

/** Adds a folder to the context you work in. */
function showLocalFolder(folder: string) {
	updateContext((context) => setLocalFolderShown(context, folder, true));
}

/**
 * Removes a folder from the viewed context (from every context while "All
 * contexts" shows). Once no context shows it, the app forgets it, so git
 * can't read it anymore.
 */
export function useRemoveLocalFolder() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (folder: string) => {
			const prefs = preferences.get();
			const from = viewedContextIds(prefs);
			const keptElsewhere = prefs.contexts.some(
				(c) => !from.includes(c.id) && c.localFolders.includes(folder),
			);
			// Forget it first: a folder in no context would be adopted again.
			if (!keptElsewhere) await removeLocalFolder(folder);
			for (const id of from)
				updateContext((c) => setLocalFolderShown(c, folder, false), id);
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
	});
}

/** Refreshes the folders (finds new repositories) and every repository. */
export function useRefreshLocal() {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries({ queryKey: keys.all });
}

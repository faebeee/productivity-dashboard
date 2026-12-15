import type { LocalFolder } from "@dashboard/platform/host";
import {
	isShowingAllContexts,
	preferences,
} from "@dashboard/platform/preferences";
import { Button } from "@dashboard/ui/components/button";
import { useQueries } from "@tanstack/react-query";
import { FolderPlus, FolderX, RefreshCw, TriangleAlert } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Segmented } from "#/components/segmented/segmented";
import { QueryState } from "#/components/widget-kit/query-state";
import { localFoldersHost } from "../fetchers";
import { summarizeChanges } from "../git";
import {
	localQueries,
	useAddLocalFolder,
	useRefreshLocal,
	useRemoveLocalFolder,
} from "../queries";
import { useContextFolders } from "../use-context-folders";
import { RepoCard } from "./repo-card";

type Filter = "all" | "attention";

const FILTERS: { value: Filter; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "attention", label: "Uncommitted or unpushed" },
];

/** Local: your folders, their repositories, branches and open changes. */
export function LocalPage() {
	if (!localFoldersHost())
		return (
			<p className="text-sm text-muted-foreground">
				Local folders need the desktop app: a browser can't read your disk.
			</p>
		);
	return <LocalFolders />;
}

function LocalFolders() {
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const all = isShowingAllContexts(prefs);
	const { query, folders, target } = useContextFolders();
	const add = useAddLocalFolder();
	const refresh = useRefreshLocal();
	const [filter, setFilter] = useState<Filter>("all");
	const repos = folders.flatMap((f) => f.repos);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				<Button
					size="sm"
					onClick={() => add.mutate()}
					disabled={add.isPending}
					title={`Adds it to ${target.name}`}
				>
					<FolderPlus />
					Add folder
				</Button>
				<Button size="sm" variant="outline" onClick={() => void refresh()}>
					<RefreshCw />
					Refresh
				</Button>
				{repos.length > 0 && (
					<Segmented
						label="Show"
						options={FILTERS}
						value={filter}
						onChange={setFilter}
					/>
				)}
				<span className="text-xs text-muted-foreground">
					{all
						? `Every context's folders. New ones go to ${target.name}.`
						: `Folders of ${target.name}.`}
				</span>
				{add.error && (
					<span className="text-xs text-destructive">{add.error.message}</span>
				)}
			</div>

			<QueryState
				query={query}
				isEmpty={() => folders.length === 0}
				emptyMessage={`No folders in ${all ? "any context" : target.name} yet. Add a repository, or a folder with repositories in it (like ~/Work): repositories up to two levels down are found.`}
			>
				{() => (
					<>
						<Totals repos={repos} />
						{folders.map((folder) => (
							<FolderSection
								key={folder.path}
								folder={folder}
								filter={filter}
								removeLabel={
									all
										? "Remove from every context"
										: `Remove from ${target.name}`
								}
							/>
						))}
					</>
				)}
			</QueryState>
			<p className="text-xs text-muted-foreground">
				Read with git on this computer every 30 seconds while shown. Nothing is
				changed in your repositories and nothing leaves your machine.
			</p>
		</div>
	);
}

/** Headline numbers over every repository. */
function Totals({ repos }: { repos: LocalFolder["repos"] }) {
	const states = useQueries({
		queries: repos.map((r) => localQueries.repo(r.path)),
	});
	const loaded = states.flatMap((s) => (s.data ? [s.data] : []));
	const tiles = [
		{ label: "Repositories", value: repos.length },
		{
			label: "With changes",
			value: loaded.filter((s) => s.files.length > 0).length,
		},
		{
			label: "Files changed",
			value: loaded.reduce((n, s) => n + s.files.length, 0),
		},
		{
			label: "Commits to push",
			value: loaded.reduce((n, s) => n + s.ahead, 0),
		},
		{
			label: "Commits to pull",
			value: loaded.reduce((n, s) => n + s.behind, 0),
		},
	];
	return (
		<div className="grid grid-cols-2 gap-3 md:grid-cols-5">
			{tiles.map((tile) => (
				<div
					key={tile.label}
					className="min-w-0 rounded-xl border bg-card p-4 shadow-xs"
				>
					<p className="text-xs font-medium text-muted-foreground">
						{tile.label}
					</p>
					<p className="mt-2 font-display text-2xl font-semibold tracking-tight tabular-nums">
						{loaded.length < repos.length && tile.label !== "Repositories"
							? "…"
							: tile.value}
					</p>
				</div>
			))}
		</div>
	);
}

function FolderSection({
	folder,
	filter,
	removeLabel,
}: {
	folder: LocalFolder;
	filter: Filter;
	removeLabel: string;
}) {
	const remove = useRemoveLocalFolder();
	const states = useQueries({
		queries: folder.repos.map((r) => localQueries.repo(r.path)),
	});
	const shown = folder.repos.filter((_, i) => {
		if (filter === "all") return true;
		const state = states[i]?.data;
		// Until it's read, keep it: it may need you.
		if (!state) return true;
		return summarizeChanges(state.files).total > 0 || state.ahead > 0;
	});

	return (
		<section aria-label={folder.path} className="space-y-2">
			<header className="flex items-center gap-2">
				<h2 className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
					{folder.path}
					<span className="ml-2 font-sans">
						{folder.repos.length} repositor
						{folder.repos.length === 1 ? "y" : "ies"}
					</span>
				</h2>
				<Button
					size="sm"
					variant="ghost"
					className="h-7 text-xs"
					onClick={() => remove.mutate(folder.path)}
					disabled={remove.isPending}
					title={`${removeLabel}. Nothing on disk is touched.`}
				>
					<FolderX />
					{removeLabel}
				</Button>
			</header>
			{!folder.exists ? (
				<p className="flex items-center gap-1.5 text-sm text-muted-foreground">
					<TriangleAlert className="size-4 text-amber-600" />
					This folder no longer exists. It may have been moved or renamed.
				</p>
			) : folder.repos.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					No git repositories in this folder (up to two levels down).
				</p>
			) : shown.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					Everything here is committed and pushed.
				</p>
			) : (
				<div className="grid gap-2">
					{shown.map((repo) => (
						<RepoCard key={repo.path} path={repo.path} name={repo.name} />
					))}
				</div>
			)}
		</section>
	);
}

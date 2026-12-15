import { useQueries } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { QueryState } from "#/components/widget-kit/query-state";
import { localFoldersHost } from "../fetchers";
import { summarizeChanges } from "../git";
import { localQueries } from "../queries";
import { useContextFolders } from "../use-context-folders";
import {
	BranchLabel,
	ChangeCounts,
	FileLetter,
	SyncBadges,
} from "./repo-parts";

/** The repositories of the viewed context's folders, with their state. */
function useRepos() {
	const { query: folders, folders: shown } = useContextFolders();
	const repos = shown.flatMap((f) => f.repos);
	const states = useQueries({
		queries: repos.map((r) => localQueries.repo(r.path)),
	});
	return {
		folders,
		rows: repos.map((repo, i) => ({ ...repo, state: states[i]?.data })),
	};
}

function Unavailable() {
	return (
		<p className="p-2 text-sm text-muted-foreground">
			Local folders need the desktop app.
		</p>
	);
}

const EMPTY = "No folders in this context. Add them on the Local page.";

/** Every repository: branch, push/pull state and whether it has changes. */
export function LocalReposWidget() {
	const { folders, rows } = useRepos();
	if (!localFoldersHost()) return <Unavailable />;
	return (
		<QueryState
			query={folders}
			isEmpty={() => rows.length === 0}
			emptyMessage={EMPTY}
		>
			{() => (
				<ul className="divide-y">
					{rows.map(({ path, name, state }) => (
						<li key={path} className="flex items-center gap-2 py-1.5 text-sm">
							<Link
								to="/local"
								className="min-w-0 flex-1 truncate text-foreground no-underline hover:underline"
							>
								{name}
							</Link>
							{state ? (
								<>
									<BranchLabel state={state} className="max-w-[45%]" />
									<SyncBadges state={state} />
									{state.files.length > 0 && (
										<span
											className="size-2 shrink-0 rounded-full bg-amber-500"
											title={`${state.files.length} uncommitted file${state.files.length === 1 ? "" : "s"}`}
										/>
									)}
								</>
							) : (
								<span className="text-xs text-muted-foreground">…</span>
							)}
						</li>
					))}
				</ul>
			)}
		</QueryState>
	);
}

/** Only repositories with uncommitted changes, and their files. */
export function LocalChangesWidget() {
	const { folders, rows } = useRepos();
	if (!localFoldersHost()) return <Unavailable />;
	const dirty = rows.filter((r) => r.state && r.state.files.length > 0);
	return (
		<QueryState
			query={folders}
			isEmpty={() => rows.length === 0 || dirty.length === 0}
			emptyMessage={rows.length === 0 ? EMPTY : "Everything is committed."}
		>
			{() => (
				<ul className="space-y-3">
					{dirty.map(({ path, name, state }) =>
						state ? (
							<li key={path}>
								<div className="flex items-center gap-2 text-sm">
									<Link
										to="/local"
										className="min-w-0 truncate font-medium text-foreground no-underline hover:underline"
									>
										{name}
									</Link>
									<BranchLabel
										state={state}
										className="min-w-0 flex-1 text-muted-foreground"
									/>
									<ChangeCounts summary={summarizeChanges(state.files)} />
								</div>
								<ul className="mt-1 space-y-0.5 pl-1">
									{state.files.slice(0, 4).map((file) => (
										<li
											key={file.path}
											className="flex items-center gap-2 font-mono text-xs"
										>
											<FileLetter file={file} />
											<span className="truncate">{file.path}</span>
										</li>
									))}
									{state.files.length > 4 && (
										<li className="pl-5 text-xs text-muted-foreground">
											and {state.files.length - 4} more
										</li>
									)}
								</ul>
							</li>
						) : null,
					)}
				</ul>
			)}
		</QueryState>
	);
}

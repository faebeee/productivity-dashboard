import { Button } from "@dashboard/ui/components/button";
import { cn } from "@dashboard/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
	ChevronDown,
	ChevronRight,
	FolderOpen,
	GitCommitHorizontal,
	SquareTerminal,
} from "lucide-react";
import { useState } from "react";
import { formatRelative } from "#/lib/time";
import { openLocalRepo } from "../fetchers";
import { type ChangedFile, summarizeChanges } from "../git";
import { localQueries } from "../queries";
import { DiffView } from "./diff-view";
import {
	BranchLabel,
	ChangeCounts,
	FileLetter,
	SyncBadges,
} from "./repo-parts";

const isMac = /Mac/.test(navigator.userAgent);

/** One repository: branch, sync state, changes; opens to files and diffs. */
export function RepoCard({ path, name }: { path: string; name: string }) {
	const state = useQuery(localQueries.repo(path));
	const [open, setOpen] = useState(false);
	const summary = state.data ? summarizeChanges(state.data.files) : null;

	return (
		<section
			aria-label={name}
			className="overflow-hidden rounded-xl border bg-card shadow-xs"
		>
			<header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
				<button
					type="button"
					className="flex min-w-0 flex-1 items-center gap-2 text-left"
					aria-expanded={open}
					onClick={() => setOpen((o) => !o)}
				>
					{open ? (
						<ChevronDown className="size-4 shrink-0 text-muted-foreground" />
					) : (
						<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
					)}
					<span className="truncate text-sm font-semibold">{name}</span>
					{state.data && (
						<BranchLabel state={state.data} className="max-w-56" />
					)}
				</button>
				{state.data && <SyncBadges state={state.data} />}
				{summary && <ChangeCounts summary={summary} />}
				{state.isPending && (
					<span className="text-xs text-muted-foreground">Reading…</span>
				)}
				{state.isError && (
					<span
						className="text-xs text-destructive"
						title={state.error.message}
					>
						Couldn't read it
					</span>
				)}
				<div className="flex items-center gap-1">
					<Button
						size="icon"
						variant="ghost"
						className="size-7"
						title={isMac ? "Show in Finder" : "Show in file manager"}
						aria-label={`Show ${name} in ${isMac ? "Finder" : "file manager"}`}
						onClick={() => void openLocalRepo(path, "finder")}
					>
						<FolderOpen />
					</Button>
					{isMac && (
						<Button
							size="icon"
							variant="ghost"
							className="size-7"
							title="Open in Terminal"
							aria-label={`Open ${name} in Terminal`}
							onClick={() => void openLocalRepo(path, "terminal")}
						>
							<SquareTerminal />
						</Button>
					)}
				</div>
			</header>
			{state.data?.lastCommit && (
				<p className="-mt-1.5 flex items-center gap-1.5 truncate px-4 pb-2.5 pl-10 text-xs text-muted-foreground">
					<GitCommitHorizontal className="size-3.5 shrink-0" />
					<span className="truncate">{state.data.lastCommit.subject}</span>
					<span className="shrink-0">
						· {formatRelative(state.data.lastCommit.at.toISOString())}
					</span>
				</p>
			)}
			{open && state.data && (
				<div className="space-y-3 border-t px-4 py-3">
					<FileGroups repo={path} files={state.data.files} />
					{state.data.unpushed.length > 0 && (
						<div>
							<h3 className="mb-1 text-xs font-medium text-muted-foreground">
								Not pushed to {state.data.upstream}
							</h3>
							<ul className="space-y-0.5 text-sm">
								{state.data.unpushed.map((c) => (
									<li key={c.hash} className="flex gap-2">
										<span className="font-mono text-xs text-muted-foreground">
											{c.hash}
										</span>
										<span className="truncate">{c.subject}</span>
									</li>
								))}
							</ul>
						</div>
					)}
					<RecentBranches repo={path} current={state.data.branch} />
				</div>
			)}
		</section>
	);
}

const GROUPS: {
	title: string;
	pick: (f: ChangedFile) => boolean;
}[] = [
	{ title: "Conflicts", pick: (f) => f.conflict },
	{ title: "Staged", pick: (f) => Boolean(f.staged) && !f.unstaged },
	{ title: "Changes", pick: (f) => Boolean(f.unstaged) },
	{ title: "Untracked", pick: (f) => f.untracked },
];

function FileGroups({
	repo,
	files,
}: {
	repo: string;
	files: readonly ChangedFile[];
}) {
	if (files.length === 0)
		return (
			<p className="text-sm text-muted-foreground">
				Nothing uncommitted: the working tree is clean.
			</p>
		);
	return (
		<>
			{GROUPS.map(({ title, pick }) => {
				const shown = files.filter(pick);
				if (shown.length === 0) return null;
				return (
					<div key={title}>
						<h3 className="mb-1 text-xs font-medium text-muted-foreground">
							{title} ({shown.length})
						</h3>
						<ul className="divide-y overflow-hidden rounded-md border">
							{shown.map((file) => (
								<FileRow key={file.path} repo={repo} file={file} />
							))}
						</ul>
					</div>
				);
			})}
		</>
	);
}

function FileRow({ repo, file }: { repo: string; file: ChangedFile }) {
	const [open, setOpen] = useState(false);
	const slash = file.path.lastIndexOf("/");
	return (
		<li>
			<button
				type="button"
				aria-expanded={open}
				onClick={() => setOpen((o) => !o)}
				className={cn(
					"flex w-full items-center gap-2 px-2 py-1 text-left text-sm hover:bg-muted/50",
					open && "bg-muted/50",
				)}
			>
				<FileLetter file={file} />
				<span className="min-w-0 flex-1 truncate font-mono text-xs">
					{slash >= 0 && (
						<span className="text-muted-foreground">
							{file.path.slice(0, slash + 1)}
						</span>
					)}
					{file.path.slice(slash + 1)}
					{file.origPath && (
						<span className="text-muted-foreground"> ← {file.origPath}</span>
					)}
				</span>
				{file.added !== undefined && (
					<span className="shrink-0 text-xs tabular-nums">
						<span className="text-emerald-700 dark:text-emerald-400">
							+{file.added}
						</span>{" "}
						<span className="text-red-700 dark:text-red-400">
							−{file.removed}
						</span>
					</span>
				)}
			</button>
			{open && <DiffView repo={repo} file={file} />}
		</li>
	);
}

function RecentBranches({
	repo,
	current,
}: {
	repo: string;
	current: string | null;
}) {
	const branches = useQuery(localQueries.branches(repo));
	const others = (branches.data ?? []).filter((b) => b.name !== current);
	if (others.length === 0) return null;
	return (
		<div>
			<h3 className="mb-1 text-xs font-medium text-muted-foreground">
				Recent branches
			</h3>
			<ul className="space-y-0.5">
				{others.map((b) => (
					<li key={b.name} className="flex items-center gap-2 text-xs">
						<span className="min-w-0 flex-1 truncate font-mono">{b.name}</span>
						{b.gone && (
							<span
								className="text-muted-foreground"
								title="Its upstream branch was deleted: probably merged"
							>
								upstream gone
							</span>
						)}
						{b.ahead > 0 && <span className="tabular-nums">↑{b.ahead}</span>}
						{b.behind > 0 && <span className="tabular-nums">↓{b.behind}</span>}
						<span className="text-muted-foreground">
							{formatRelative(b.committedAt.toISOString())}
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}

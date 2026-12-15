import { cn } from "@dashboard/ui/lib/utils";
import { ArrowDown, ArrowUp, CloudOff, GitBranch, Package } from "lucide-react";
import type { RepoState } from "../fetchers";
import type { ChangedFile, ChangeSummary } from "../git";

/** The branch, or the commit for a detached HEAD. */
export function BranchLabel({
	state,
	className,
}: {
	state: Pick<RepoState, "branch" | "head">;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex min-w-0 items-center gap-1 font-mono text-xs",
				className,
			)}
			title={state.branch ?? `Detached at ${state.head ?? "?"}`}
		>
			<GitBranch className="size-3.5 shrink-0 text-muted-foreground" />
			<span className="truncate">
				{state.branch ?? `detached @ ${state.head ?? "?"}`}
			</span>
		</span>
	);
}

/** ↑ unpushed, ↓ to pull, no upstream, stashes. */
export function SyncBadges({
	state,
}: {
	state: Pick<
		RepoState,
		"ahead" | "behind" | "upstream" | "branch" | "stashes"
	>;
}) {
	return (
		<span className="inline-flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
			{state.ahead > 0 && (
				<span
					className="inline-flex items-center gap-0.5 text-foreground"
					title={`${state.ahead} commit${state.ahead === 1 ? "" : "s"} not pushed`}
				>
					<ArrowUp className="size-3" />
					{state.ahead}
				</span>
			)}
			{state.behind > 0 && (
				<span
					className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-400"
					title={`${state.behind} commit${state.behind === 1 ? "" : "s"} to pull`}
				>
					<ArrowDown className="size-3" />
					{state.behind}
				</span>
			)}
			{state.branch && !state.upstream && (
				<span
					className="inline-flex items-center gap-0.5"
					title="Not pushed: no upstream branch"
				>
					<CloudOff className="size-3" />
					local
				</span>
			)}
			{state.stashes > 0 && (
				<span
					className="inline-flex items-center gap-0.5"
					title={`${state.stashes} stash${state.stashes === 1 ? "" : "es"}`}
				>
					<Package className="size-3" />
					{state.stashes}
				</span>
			)}
		</span>
	);
}

/** "3 files · +40 −12", or "Clean". */
export function ChangeCounts({ summary }: { summary: ChangeSummary }) {
	if (summary.total === 0)
		return <span className="text-xs text-muted-foreground">Clean</span>;
	return (
		<span className="inline-flex items-center gap-1.5 text-xs tabular-nums">
			{summary.conflicts > 0 && (
				<span className="font-medium text-destructive">
					{summary.conflicts} conflict{summary.conflicts === 1 ? "" : "s"} ·
				</span>
			)}
			<span>
				{summary.total} file{summary.total === 1 ? "" : "s"}
			</span>
			{(summary.added > 0 || summary.removed > 0) && (
				<>
					<span className="text-emerald-700 dark:text-emerald-400">
						+{summary.added}
					</span>
					<span className="text-red-700 dark:text-red-400">
						−{summary.removed}
					</span>
				</>
			)}
		</span>
	);
}

const LETTER: Record<string, string> = {
	added: "A",
	modified: "M",
	deleted: "D",
	renamed: "R",
	copied: "C",
	"type-changed": "T",
};

/** Pure: the one-letter status of a file ("M", "A", "?", "U"…). */
export function fileLetter(file: ChangedFile): string {
	if (file.conflict) return "U";
	if (file.untracked) return "?";
	const kind = file.unstaged ?? file.staged;
	return kind ? (LETTER[kind] ?? "M") : "M";
}

const LETTER_CLASS: Record<string, string> = {
	A: "text-emerald-700 dark:text-emerald-400",
	"?": "text-emerald-700 dark:text-emerald-400",
	D: "text-red-700 dark:text-red-400",
	U: "text-destructive",
};

export function FileLetter({ file }: { file: ChangedFile }) {
	const letter = fileLetter(file);
	return (
		<span
			className={cn(
				"w-3 shrink-0 text-center font-mono text-xs font-semibold",
				LETTER_CLASS[letter] ?? "text-amber-700 dark:text-amber-400",
			)}
			aria-hidden
		>
			{letter}
		</span>
	);
}

import {
	type GitQuery,
	getHost,
	type LocalFolder,
	type LocalFolders,
} from "@dashboard/platform/host";
import {
	type Branch,
	type ChangedFile,
	type Commit,
	parseBranches,
	parseCommits,
	parseLastCommit,
	parseNumstat,
	parseStatus,
	type RepoStatus,
	withLineStats,
} from "./git";

/** The shell's local folders; null where it can't read the disk. */
export const localFoldersHost = (): LocalFolders | null =>
	getHost().localFolders ?? null;

function host(): LocalFolders {
	const folders = localFoldersHost();
	if (!folders) throw new Error("Local folders aren't available here.");
	return folders;
}

async function git(repo: string, query: GitQuery): Promise<string> {
	const output = await host().git(repo, query);
	if (!output.ok) throw new Error(output.stderr.trim() || "git failed.");
	return output.stdout;
}

/** git output, or null when the command fails (no upstream, no commits). */
async function gitOrNull(
	repo: string,
	query: GitQuery,
): Promise<string | null> {
	const output = await host().git(repo, query);
	return output.ok ? output.stdout : null;
}

export const listLocalFolders = (): Promise<LocalFolder[]> => host().list();
export const addLocalFolder = (): Promise<string | null> => host().add();
export const removeLocalFolder = (folder: string) => host().remove(folder);
export const openLocalRepo = (repo: string, target: "finder" | "terminal") =>
	host().open(repo, target);

/** Everything a repository's card shows, read in one go. */
export interface RepoState extends RepoStatus {
	files: ChangedFile[];
	lastCommit: Commit | null;
	/** Commits on this branch not pushed to its upstream yet. */
	unpushed: Commit[];
}

export async function loadRepoState(repo: string): Promise<RepoState> {
	const [statusText, numstatText, lastText] = await Promise.all([
		git(repo, { kind: "status" }),
		// Fails before the first commit: then there are no line counts.
		gitOrNull(repo, { kind: "diff-stat" }),
		gitOrNull(repo, { kind: "last-commit" }),
	]);
	const status = parseStatus(statusText);
	const unpushed =
		status.upstream && status.ahead > 0
			? parseCommits((await gitOrNull(repo, { kind: "unpushed" })) ?? "")
			: [];
	return {
		...status,
		files: withLineStats(status.files, parseNumstat(numstatText ?? "")),
		lastCommit: lastText ? parseLastCommit(lastText) : null,
		unpushed,
	};
}

export async function loadRecentBranches(repo: string): Promise<Branch[]> {
	return parseBranches(await git(repo, { kind: "recent-branches" }));
}

export interface FileDiff {
	text: string;
	truncated: boolean;
}

export async function loadFileDiff(
	repo: string,
	file: Pick<ChangedFile, "path" | "untracked">,
): Promise<FileDiff> {
	const output = await host().git(repo, {
		kind: "file-diff",
		file: file.path,
		untracked: file.untracked,
	});
	if (!output.ok) throw new Error(output.stderr.trim() || "git failed.");
	return { text: output.stdout, truncated: output.truncated };
}

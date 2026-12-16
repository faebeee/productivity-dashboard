/**
 * Pure: reading git's machine output (`status --porcelain=v2 -z`,
 * `diff --numstat -z`, `log`, `for-each-ref`) into what the Local pages
 * show. The commands themselves are fixed in the shell (local_folders.rs).
 */

export type ChangeKind =
	| "added"
	| "modified"
	| "deleted"
	| "renamed"
	| "copied"
	| "type-changed";

export interface ChangedFile {
	path: string;
	/** Where a renamed or copied file came from. */
	origPath?: string;
	/** What's staged (index vs HEAD); null when nothing is. */
	staged: ChangeKind | null;
	/** What's not staged yet (work tree vs index); null when nothing is. */
	unstaged: ChangeKind | null;
	untracked: boolean;
	/** Unmerged: a merge, rebase or cherry-pick left a conflict here. */
	conflict: boolean;
	/** Lines added and removed against HEAD (undefined: unknown, binary). */
	added?: number;
	removed?: number;
	binary?: boolean;
}

export interface RepoStatus {
	/** null: detached HEAD. */
	branch: string | null;
	/** Short commit id; null before the first commit. */
	head: string | null;
	upstream: string | null;
	ahead: number;
	behind: number;
	stashes: number;
	files: ChangedFile[];
}

const KINDS: Record<string, ChangeKind> = {
	A: "added",
	M: "modified",
	D: "deleted",
	R: "renamed",
	C: "copied",
	T: "type-changed",
};

const kindOf = (code: string | undefined): ChangeKind | null =>
	(code && KINDS[code]) || null;

/** The rest of a record after `count` space-separated fields (paths may hold spaces). */
const after = (record: string, count: number) =>
	record.split(" ").slice(count).join(" ");

export function parseStatus(stdout: string): RepoStatus {
	const status: RepoStatus = {
		branch: null,
		head: null,
		upstream: null,
		ahead: 0,
		behind: 0,
		stashes: 0,
		files: [],
	};
	const records = stdout.split("\0");
	for (let i = 0; i < records.length; i++) {
		const record = records[i] ?? "";
		if (record.startsWith("# ")) {
			const [, key = "", ...rest] = record.split(" ");
			const value = rest.join(" ");
			if (key === "branch.oid")
				status.head = value === "(initial)" ? null : value.slice(0, 7);
			else if (key === "branch.head")
				status.branch = value === "(detached)" ? null : value;
			else if (key === "branch.upstream") status.upstream = value;
			else if (key === "branch.ab") {
				const match = /^\+(\d+) -(\d+)$/.exec(value);
				status.ahead = Number(match?.[1] ?? 0);
				status.behind = Number(match?.[2] ?? 0);
			} else if (key === "stash") status.stashes = Number(value) || 0;
			continue;
		}
		const type = record[0];
		const xy = record.slice(2, 4);
		if (type === "1" || type === "2") {
			const renamed = type === "2";
			const file: ChangedFile = {
				path: after(record, renamed ? 9 : 8),
				staged: kindOf(xy[0]),
				unstaged: kindOf(xy[1]),
				untracked: false,
				conflict: false,
			};
			// A rename's original path is the next record.
			if (renamed) file.origPath = records[++i];
			status.files.push(file);
		} else if (type === "u") {
			status.files.push({
				path: after(record, 10),
				staged: null,
				unstaged: null,
				untracked: false,
				conflict: true,
			});
		} else if (type === "?") {
			status.files.push({
				path: record.slice(2),
				staged: null,
				unstaged: null,
				untracked: true,
				conflict: false,
			});
		}
	}
	return status;
}

export interface LineStat {
	added?: number;
	removed?: number;
	binary: boolean;
}

/** `git diff HEAD --numstat -z`: lines per file, keyed by its (new) path. */
export function parseNumstat(stdout: string): Map<string, LineStat> {
	const stats = new Map<string, LineStat>();
	const records = stdout.split("\0");
	for (let i = 0; i < records.length; i++) {
		const record = records[i];
		if (!record) continue;
		const [a = "", r = "", path = ""] = record.split("\t");
		const binary = a === "-" && r === "-";
		const stat: LineStat = binary
			? { binary }
			: { added: Number(a), removed: Number(r), binary };
		// Renames: an empty path, then the old and the new path.
		if (path === "") {
			i += 2;
			stats.set(records[i] ?? "", stat);
		} else stats.set(path, stat);
	}
	return stats;
}

/** Pure: the changed files with their line counts. */
export function withLineStats(
	files: readonly ChangedFile[],
	stats: ReadonlyMap<string, LineStat>,
): ChangedFile[] {
	return files.map((file) => {
		const stat = stats.get(file.path);
		return stat ? { ...file, ...stat } : file;
	});
}

export interface Commit {
	hash: string;
	subject: string;
	at: Date;
	author?: string;
}

/** `log -1 --format=%H%x00%s%x00%an%x00%aI`. */
export function parseLastCommit(stdout: string): Commit | null {
	const [hash, subject, author, at] = stdout.trim().split("\0");
	if (!hash || !at) return null;
	return {
		hash: hash.slice(0, 7),
		subject: subject ?? "",
		author,
		at: new Date(at),
	};
}

/** Records of `n` NUL-separated fields, each record ending in NUL + newline. */
function nulRecords(stdout: string, n: number): string[][] {
	const fields = stdout.split("\0").map((f) => f.replace(/^\n/, ""));
	const records: string[][] = [];
	for (let i = 0; i + n <= fields.length; i += n) {
		const record = fields.slice(i, i + n);
		if (record[0]) records.push(record);
	}
	return records;
}

/** `log @{upstream}..HEAD --format=%h%x00%s%x00%aI%x00`. */
export function parseCommits(stdout: string): Commit[] {
	return nulRecords(stdout, 3).map(([hash = "", subject = "", at = ""]) => ({
		hash,
		subject,
		at: new Date(at),
	}));
}

export interface AuthoredCommit {
	hash: string;
	at: Date;
	email: string;
	subject?: string;
}

/** `log --format=%H%x00%aI%x00%ae%x00` (recent commits). */
export function parseAuthoredCommits(stdout: string): AuthoredCommit[] {
	return nulRecords(stdout, 3).map(([hash = "", at = "", email = ""]) => ({
		hash,
		at: new Date(at),
		email: email.toLowerCase(),
	}));
}

/** `log --format=%H%x00%aI%x00%ae%x00%s%x00` (local-only commits). */
export function parseLocalOnlyCommits(stdout: string): AuthoredCommit[] {
	return nulRecords(stdout, 4).map(
		([hash = "", at = "", email = "", subject = ""]) => ({
			hash,
			at: new Date(at),
			email: email.toLowerCase(),
			subject,
		}),
	);
}

export interface Branch {
	name: string;
	committedAt: Date;
	ahead: number;
	behind: number;
	/** Its upstream branch was deleted (merged and cleaned up, usually). */
	gone: boolean;
}

/** `for-each-ref refs/heads --format=%(refname:short)%00%(committerdate:iso-strict)%00%(upstream:track)%00`. */
export function parseBranches(stdout: string): Branch[] {
	return nulRecords(stdout, 3).map(([name = "", date = "", track = ""]) => ({
		name,
		committedAt: new Date(date),
		ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0),
		behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0),
		gone: track.includes("gone"),
	}));
}

export interface ChangeSummary {
	staged: number;
	unstaged: number;
	untracked: number;
	conflicts: number;
	/** Files with any change. */
	total: number;
	added: number;
	removed: number;
}

/** Pure: counts for a repository's headline. */
export function summarizeChanges(files: readonly ChangedFile[]): ChangeSummary {
	return {
		staged: files.filter((f) => f.staged).length,
		unstaged: files.filter((f) => f.unstaged).length,
		untracked: files.filter((f) => f.untracked).length,
		conflicts: files.filter((f) => f.conflict).length,
		total: files.length,
		added: files.reduce((sum, f) => sum + (f.added ?? 0), 0),
		removed: files.reduce((sum, f) => sum + (f.removed ?? 0), 0),
	};
}

export type DiffLineKind = "add" | "remove" | "context" | "hunk" | "meta";

export interface DiffLine {
	kind: DiffLineKind;
	text: string;
}

/** Pure: a unified diff, line by line, for colouring. */
export function parseDiff(text: string): DiffLine[] {
	const lines = text.replace(/\n$/, "").split("\n");
	let inHunk = false;
	return lines.map((line) => {
		if (line.startsWith("@@")) {
			inHunk = true;
			return { kind: "hunk", text: line };
		}
		if (line.startsWith("diff --git")) inHunk = false;
		if (!inHunk) return { kind: "meta", text: line };
		if (line.startsWith("+")) return { kind: "add", text: line };
		if (line.startsWith("-")) return { kind: "remove", text: line };
		return { kind: "context", text: line };
	});
}

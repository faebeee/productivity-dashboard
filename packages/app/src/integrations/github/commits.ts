import { settleLeniently } from "#/lib/collect-sources";
import type { GitHubApi } from "./api/client";
import {
	type GitHubCommit,
	type GitHubEventList,
	type GitHubRepoActivityList,
	type GitHubRepoList,
	githubPushPayloadSchema,
} from "./api/schemas";

/** A commit you pushed, on any repo and branch. */
export interface CommitInfo {
	sha: string;
	shortSha: string;
	/** First line of the message. */
	message: string;
	/** The rest of the message, without trailers (Co-authored-by…). */
	body?: string;
	repo: string;
	branch: string;
	/** ISO: when it was authored (or pushed, when unknown). */
	at: string;
	/** ISO: when you pushed it. Ranges filter on this (rebases keep old dates). */
	pushedAt: string;
	url: string;
}

export interface PushInfo {
	repo: string;
	branch: string;
	before: string;
	head: string;
	at: string;
	/** Only present in payloads from before Oct 2025. */
	commits?: { sha: string; message: string }[];
}

/**
 * Pushes expanded per refresh, newest first: each needs a compare call
 * (cached for a day, since a SHA range never changes).
 */
export const PUSH_LIMIT = 100;
/** Compare calls in flight at once (GitHub frowns on bursts). */
const CONCURRENCY = 6;
/** Events pages read (100 each); GitHub keeps 90 days / 300 events. */
const EVENT_PAGES = 3;
/** Repositories whose push log is read per refresh, most recently pushed first. */
export const REPO_LIMIT = 30;

/** Starts `fn` for each item, at most `limit` at a time; one promise per item. */
function mapWithLimit<T, R>(
	items: readonly T[],
	limit: number,
	fn: (item: T) => Promise<R>,
): Promise<R>[] {
	let running = 0;
	const queue: (() => void)[] = [];
	const next = () => {
		running--;
		queue.shift()?.();
	};
	return items.map(
		(item) =>
			new Promise<R>((resolve, reject) => {
				const start = () => {
					running++;
					fn(item).then(resolve, reject).finally(next);
				};
				if (running < limit) start();
				else queue.push(start);
			}),
	);
}

const firstLine = (message: string) => message.split("\n")[0]?.trim() ?? "";

/**
 * Git trailers that are only metadata (who signed, reviewed, co-authored).
 * Others ("Refs: ABC-123", "Fixes: #12") say what the work was about: kept.
 */
const METADATA_TRAILER = /^\s*(?:[\w-]+-by|Change-Id|Cc):\s/i;

/** Pure: a commit message's description, without its subject line and metadata trailers. */
export function messageBody(message: string): string | undefined {
	const body = message
		.replace(/\r\n/g, "\n")
		.split("\n")
		.slice(1)
		.filter((line) => !METADATA_TRAILER.test(line))
		.join("\n")
		.trim();
	return body || undefined;
}

const isZeroSha = (sha: string) => /^0+$/.test(sha);

/** Pure: branch pushes since `since`, newest first (tags are skipped). */
export function pushesSince(events: GitHubEventList, since: Date): PushInfo[] {
	return events.flatMap((event): PushInfo[] => {
		if (event.type !== "PushEvent") return [];
		if (Date.parse(event.created_at) < since.getTime()) return [];
		const payload = githubPushPayloadSchema.safeParse(event.payload);
		if (!payload.success || !payload.data.ref.startsWith("refs/heads/"))
			return [];
		const { ref, head, before, commits } = payload.data;
		return [
			{
				repo: event.repo.name,
				branch: ref.slice("refs/heads/".length),
				before,
				head,
				at: event.created_at,
				commits: commits
					?.filter((c) => c.distinct !== false)
					.map((c) => ({ sha: c.sha, message: c.message })),
			},
		];
	});
}

/** Repository activity that moves a branch to commits someone pushed. */
const PUSH_ACTIVITY = new Set([
	"push",
	"force_push",
	"branch_creation",
	"pr_merge",
	"merge_queue_merge",
]);

/** Pure: one repository's branch pushes since `since` (from its push log). */
export function pushesFromActivity(
	repo: string,
	activity: GitHubRepoActivityList,
	since: Date,
): PushInfo[] {
	return activity.flatMap((a): PushInfo[] => {
		if (!PUSH_ACTIVITY.has(a.activity_type)) return [];
		if (!a.ref.startsWith("refs/heads/")) return [];
		if (Date.parse(a.timestamp) < since.getTime()) return [];
		return [
			{
				repo,
				branch: a.ref.slice("refs/heads/".length),
				before: a.before,
				head: a.after,
				at: a.timestamp,
			},
		];
	});
}

/** Pure: repositories pushed to since `since`, most recent first. */
export function reposPushedSince(repos: GitHubRepoList, since: Date): string[] {
	return repos
		.filter(
			(r) =>
				!r.archived &&
				r.pushed_at &&
				Date.parse(r.pushed_at) >= since.getTime(),
		)
		.sort(
			(a, b) => Date.parse(b.pushed_at ?? "") - Date.parse(a.pushed_at ?? ""),
		)
		.map((r) => r.full_name);
}

/** Pure: the smallest activity window that still reaches back to `since`. */
export function activityPeriod(
	since: Date,
	now: Date,
): "day" | "week" | "month" | "quarter" | "year" {
	const days = (now.getTime() - since.getTime()) / 86_400_000;
	if (days <= 1) return "day";
	if (days <= 7) return "week";
	if (days <= 31) return "month";
	if (days <= 92) return "quarter";
	return "year";
}

/**
 * Pure: each push once, newest first. The same push can come from the
 * events feed and from the repository's push log; the feed's copy wins
 * (old payloads list their commits).
 */
export function mergePushes(lists: readonly PushInfo[][]): PushInfo[] {
	const byKey = new Map<string, PushInfo>();
	for (const push of lists.flat()) {
		const key = `${push.repo}\u0000${push.branch}\u0000${push.head}`;
		if (!byKey.has(key)) byKey.set(key, push);
	}
	return [...byKey.values()].sort(
		(a, b) => Date.parse(b.at) - Date.parse(a.at),
	);
}

const toCommit = (
	push: PushInfo,
	sha: string,
	message: string,
	at: string,
	url?: string,
): CommitInfo => ({
	sha,
	shortSha: sha.slice(0, 7),
	message: firstLine(message),
	body: messageBody(message),
	repo: push.repo,
	branch: push.branch,
	at: new Date(at).toISOString(),
	pushedAt: new Date(push.at).toISOString(),
	url: url ?? `https://github.com/${push.repo}/commit/${sha}`,
});

/**
 * Pure: the commits a push added that are *yours*. Pushes can carry other
 * people's commits (merging main into your branch); those are dropped.
 * Commits whose email isn't linked to any account are kept.
 */
export function commitsOfPush(
	push: PushInfo,
	fetched: readonly GitHubCommit[],
	login: string,
): CommitInfo[] {
	return fetched
		.filter(
			(c) => !c.author || c.author.login.toLowerCase() === login.toLowerCase(),
		)
		.map((c) =>
			toCommit(
				push,
				c.sha,
				c.commit.message,
				c.commit.author?.date ?? push.at,
				c.html_url,
			),
		);
}

/**
 * Pure: newest first, each commit once. A commit that reached several
 * branches (a feature branch merged into test or main) is shown on the
 * branch it was pushed to first: where the work was done.
 */
export function mergeCommits(lists: readonly CommitInfo[][]): CommitInfo[] {
	const bySha = new Map<string, CommitInfo>();
	for (const commit of lists.flat()) {
		const seen = bySha.get(commit.sha);
		if (!seen || Date.parse(commit.pushedAt) < Date.parse(seen.pushedAt)) {
			bySha.set(commit.sha, commit);
		}
	}
	return [...bySha.values()].sort(
		(a, b) => Date.parse(b.at) - Date.parse(a.at),
	);
}

/**
 * Your commits since `since`, across all repos and branches you pushed to.
 *
 * Pushes come from two places: your events feed, which GitHub thins out
 * (pushes to whole branches go missing), and the push log, filtered to
 * you, of the repositories pushed to in the period (by anyone; at most
 * `REPO_LIMIT`, most recently pushed first, plus the feed's repos).
 */
export function createGitHubCommitService(api: GitHubApi) {
	async function pushes(login: string, since: Date): Promise<PushInfo[]> {
		const fromEvents = await eventPushes(login, since);
		const repos = new Set([
			// The repo list is a bonus: without it, the feed's repos still count.
			...reposPushedSince(await api.userRepos().catch(() => []), since),
			...fromEvents.map((p) => p.repo),
		]);
		const period = activityPeriod(since, new Date());
		const fromLogs = await settleLeniently(
			mapWithLimit([...repos].slice(0, REPO_LIMIT), CONCURRENCY, async (repo) =>
				pushesFromActivity(
					repo,
					await api.repoActivity(repo, login, period),
					since,
				),
			),
		).catch(() => []);
		return mergePushes([fromEvents, ...fromLogs]);
	}

	async function eventPushes(login: string, since: Date): Promise<PushInfo[]> {
		const found: PushInfo[] = [];
		for (let page = 1; page <= EVENT_PAGES; page++) {
			const events = await api.userEvents(login, page);
			found.push(...pushesSince(events, since));
			// The feed isn't strictly ordered: look at the page's oldest event.
			const oldest = Math.min(...events.map((e) => Date.parse(e.created_at)));
			if (events.length < 100 || !(oldest >= since.getTime())) break;
		}
		return found;
	}

	async function expand(push: PushInfo, login: string): Promise<CommitInfo[]> {
		// Old payloads still list their commits (pushed by you).
		if (push.commits && push.commits.length > 0) {
			return push.commits.map((c) => toCommit(push, c.sha, c.message, push.at));
		}
		if (isZeroSha(push.head)) return []; // branch deleted
		const fetched = isZeroSha(push.before)
			? await newBranchCommits(push)
			: (await api.compare(push.repo, push.before, push.head)).commits;
		return commitsOfPush(push, fetched, login);
	}

	/**
	 * A new branch has no "before": its commits are the ones not on the
	 * default branch. Falls back to the head commit (e.g. a new repo).
	 */
	async function newBranchCommits(push: PushInfo): Promise<GitHubCommit[]> {
		try {
			const { default_branch } = await api.repo(push.repo);
			if (default_branch !== push.branch) {
				const { commits } = await api.compare(
					push.repo,
					default_branch,
					push.head,
				);
				if (commits.length > 0) return commits;
			}
		} catch {
			// Unrelated histories, no access to the repo: use the head commit.
		}
		return [await api.commit(push.repo, push.head)];
	}

	return {
		/** Commits you pushed in [since, until). */
		async recent(
			login: string,
			since: Date,
			until: Date = new Date(),
		): Promise<CommitInfo[]> {
			// Every branch counts; the newest pushes first when there are many.
			const recentPushes = (await pushes(login, since))
				.filter((p) => Date.parse(p.at) < until.getTime())
				.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
				.slice(0, PUSH_LIMIT);
			// A deleted repo or force-pushed history fails alone.
			const lists = await settleLeniently(
				mapWithLimit(recentPushes, CONCURRENCY, (p) => expand(p, login)),
			).catch(() => []);
			return mergeCommits(lists).filter(
				(c) => Date.parse(c.pushedAt) < until.getTime(),
			);
		},
	};
}

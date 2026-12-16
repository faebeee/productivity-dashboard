import { queryOptions } from "@tanstack/react-query";
import { mapLimit } from "#/lib/map-limit";
import { localFoldersHost } from "./fetchers";
import {
	type AuthoredCommit,
	parseAuthoredCommits,
	parseLocalOnlyCommits,
} from "./git";

/**
 * Your own commits in local repositories, for Trends: when you commit,
 * and work only this computer has. "Yours" means authored with the
 * repository's `user.email`.
 */

const CONCURRENCY = 4;

async function gitText(
	repo: string,
	query: Parameters<NonNullable<ReturnType<typeof localFoldersHost>>["git"]>[1],
): Promise<string | null> {
	const host = localFoldersHost();
	if (!host) return null;
	const output = await host.git(repo, query);
	return output.ok ? output.stdout : null;
}

async function userEmail(repo: string): Promise<string | null> {
	return (
		(await gitText(repo, { kind: "user-email" }))?.trim().toLowerCase() || null
	);
}

export interface RepoCommits {
	repo: string;
	name: string;
	commits: AuthoredCommit[];
}

/** Your commits of the last `days` days, per repository (deduplicated across them). */
export async function loadMyLocalCommits(
	repos: readonly { path: string; name: string }[],
	days: number,
): Promise<RepoCommits[]> {
	const seen = new Set<string>();
	const perRepo = await mapLimit(repos, CONCURRENCY, async (repo) => {
		const [email, text] = await Promise.all([
			userEmail(repo.path),
			gitText(repo.path, { kind: "recent-commits", days }),
		]);
		const commits =
			email && text
				? parseAuthoredCommits(text).filter((c) => c.email === email)
				: [];
		return { repo: repo.path, name: repo.name, commits };
	});
	// The same commit in two clones (or worktrees) counts once.
	return perRepo.map((r) => ({
		...r,
		commits: r.commits.filter((c) => !seen.has(c.hash) && seen.add(c.hash)),
	}));
}

export interface LocalOnlyWork {
	repo: string;
	name: string;
	commits: AuthoredCommit[];
	/** The oldest of them: how long this work has been only here. */
	oldest: Date;
}

/** Repositories with commits of yours that are on no remote branch, oldest work first. */
export async function loadLocalOnlyWork(
	repos: readonly { path: string; name: string }[],
): Promise<LocalOnlyWork[]> {
	const perRepo = await mapLimit(repos, CONCURRENCY, async (repo) => {
		const [email, text] = await Promise.all([
			userEmail(repo.path),
			gitText(repo.path, { kind: "local-only-commits" }),
		]);
		const commits = text
			? parseLocalOnlyCommits(text).filter((c) => !email || c.email === email)
			: [];
		if (commits.length === 0) return null;
		const oldest = new Date(Math.min(...commits.map((c) => c.at.getTime())));
		return { repo: repo.path, name: repo.name, commits, oldest };
	});
	return perRepo
		.filter((r): r is LocalOnlyWork => r !== null)
		.sort((a, b) => a.oldest.getTime() - b.oldest.getTime());
}

const key = (repos: readonly { path: string }[]) => repos.map((r) => r.path);

export const localHistoryQueries = {
	myCommits: (repos: readonly { path: string; name: string }[], days: number) =>
		queryOptions({
			queryKey: ["local", "folders", "history", "commits", key(repos), days],
			queryFn: () => loadMyLocalCommits(repos, days),
			staleTime: 5 * 60_000,
		}),
	localOnly: (repos: readonly { path: string; name: string }[]) =>
		queryOptions({
			queryKey: ["local", "folders", "history", "local-only", key(repos)],
			queryFn: () => loadLocalOnlyWork(repos),
			staleTime: 60_000,
		}),
};

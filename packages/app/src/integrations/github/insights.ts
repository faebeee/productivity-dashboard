import type { ActivityItem } from "@dashboard/core/insights";
import type { GitHubSearchItem } from "./api/schemas";
import type { CommitInfo } from "./commits";
import { GITHUB_ID } from "./constants";
import { commitDetailRef, prDetailRef } from "./detail";
import { repoFullName } from "./mapper";

/** Results per activity search (GitHub's maximum). */
export const INSIGHTS_PAGE_SIZE = 100;

/** "2026-01-05", widened by a day: search qualifiers use UTC days. */
const utcDay = (date: Date, shiftDays = 0) =>
	new Date(date.getTime() + shiftDays * 86_400_000).toISOString().slice(0, 10);

export const insightQueries = {
	merged: (from: Date, to: Date) =>
		`is:pr author:@me is:merged merged:${utcDay(from, -1)}..${utcDay(to, 1)}`,
	opened: (from: Date, to: Date) =>
		`is:pr author:@me created:${utcDay(from, -1)}..${utcDay(to, 1)}`,
	reviewed: (from: Date, to: Date) =>
		`is:pr reviewed-by:@me -author:@me updated:${utcDay(from, -1)}..${utcDay(to, 1)}`,
};

const within = (iso: string | null | undefined, from: Date, to: Date) => {
	if (!iso) return false;
	const t = Date.parse(iso);
	return t >= from.getTime() && t < to.getTime();
};

const context = (pr: GitHubSearchItem) =>
	`${repoFullName(pr.repository_url)} #${pr.number}`;

/** Pure: PR searches → activity in [from, to). Reviews use the PR's last activity. */
export function prActivity(
	found: {
		merged: readonly GitHubSearchItem[];
		opened: readonly GitHubSearchItem[];
		reviewed: readonly GitHubSearchItem[];
	},
	from: Date,
	to: Date,
): ActivityItem[] {
	const item = (
		pr: GitHubSearchItem,
		kind: ActivityItem["kind"],
		at: string,
	): ActivityItem => ({
		id: `${GITHUB_ID}:${kind}:${pr.id}`,
		source: GITHUB_ID,
		kind,
		title: pr.title,
		url: pr.html_url,
		at: new Date(at).toISOString(),
		context: context(pr),
		detailRef: prDetailRef(repoFullName(pr.repository_url), pr.number),
		project: repoFullName(pr.repository_url),
	});
	return [
		...found.merged
			.filter((pr) => within(pr.pull_request?.merged_at, from, to))
			.map((pr) =>
				item(pr, "pr_merged", pr.pull_request?.merged_at ?? pr.updated_at),
			),
		...found.opened
			.filter((pr) => within(pr.created_at, from, to))
			.map((pr) => item(pr, "pr_opened", pr.created_at ?? pr.updated_at)),
		...found.reviewed
			.filter((pr) => within(pr.updated_at, from, to))
			.map((pr) => item(pr, "pr_reviewed", pr.updated_at)),
	];
}

/**
 * Pure: commits authored in [from, to) → activity ("repo (branch)" as
 * context, for grouping). Commits are found by when they were pushed, so
 * a merge or a rebase in the period also brings older work along: that
 * isn't what you did in the period, and is left out.
 */
export function commitActivity(
	commits: readonly CommitInfo[],
	from: Date,
	to: Date,
): ActivityItem[] {
	return commits
		.filter((c) => within(c.at, from, to))
		.map((c) => ({
			id: `${GITHUB_ID}:commit:${c.sha}`,
			source: GITHUB_ID,
			kind: "commit",
			title: c.message,
			description: c.body,
			url: c.url,
			at: c.at,
			context: `${c.repo} (${c.branch})`,
			detailRef: commitDetailRef(c.repo, c.sha),
			project: c.repo,
		}));
}

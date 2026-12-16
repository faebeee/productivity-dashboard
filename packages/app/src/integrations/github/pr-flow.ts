import { mapLimit } from "#/lib/map-limit";
import type { GitHubApi } from "./api/client";
import type { GitHubSearchItem } from "./api/schemas";
import { INSIGHTS_PAGE_SIZE, insightQueries } from "./insights";
import { repoFullName } from "./mapper";

/**
 * How your pull requests flow: from opened to first review to merged, who
 * reviews yours and whose you review. Reads each PR and its reviews, so the
 * number of PRs looked at is capped.
 */

/** PRs read per kind (each costs two requests). */
export const PR_FLOW_LIMIT = 60;
const CONCURRENCY = 6;

export interface FlowPr {
	repo: string;
	number: number;
	title: string;
	url: string;
	createdAt: string;
	mergedAt: string | null;
	/** The first review by someone else. */
	firstReviewAt: string | null;
	reviewers: string[];
	additions: number;
	deletions: number;
}

export interface GivenReview {
	repo: string;
	number: number;
	title: string;
	url: string;
	author: string;
	createdAt: string;
	/** Your first review on it. */
	reviewedAt: string;
}

export interface PrFlow {
	mine: FlowPr[];
	given: GivenReview[];
	/** Some PRs weren't read: the newest PR_FLOW_LIMIT per kind were. */
	capped: boolean;
}

type Review = {
	user: { login: string } | null;
	state: string;
	submitted_at?: string | null;
};

const submitted = (
	reviews: readonly Review[],
	who: (login: string) => boolean,
) =>
	reviews
		// A pending review (not submitted yet) has no time.
		.filter(
			(r) =>
				r.user && r.submitted_at && who(r.user.login) && r.state !== "PENDING",
		)
		.map((r) => ({ login: r.user?.login ?? "", at: r.submitted_at ?? "" }))
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

/** Pure: one of your PRs, its size and its reviews → flow data. */
export function toFlowPr(
	pull: {
		number: number;
		title: string;
		html_url: string;
		created_at: string;
		merged_at?: string | null;
		additions: number;
		deletions: number;
	},
	repo: string,
	reviews: readonly Review[],
	me: string,
): FlowPr {
	const others = submitted(reviews, (login) => login !== me);
	return {
		repo,
		number: pull.number,
		title: pull.title,
		url: pull.html_url,
		createdAt: pull.created_at,
		mergedAt: pull.merged_at ?? null,
		firstReviewAt: others[0]?.at ?? null,
		reviewers: [...new Set(others.map((r) => r.login))],
		additions: pull.additions,
		deletions: pull.deletions,
	};
}

/** Pure: a PR you reviewed → when you first reviewed it (null: not in the data). */
export function toGivenReview(
	pr: GitHubSearchItem,
	reviews: readonly Review[],
	me: string,
): GivenReview | null {
	const mine = submitted(reviews, (login) => login === me)[0];
	if (!mine || !pr.created_at) return null;
	return {
		repo: repoFullName(pr.repository_url),
		number: pr.number,
		title: pr.title,
		url: pr.html_url,
		author: pr.user?.login ?? "unknown",
		createdAt: pr.created_at,
		reviewedAt: mine.at,
	};
}

const newest = (items: GitHubSearchItem[]) =>
	[...items].sort(
		(a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at),
	);

export async function loadPrFlow(
	api: GitHubApi,
	from: Date,
	to: Date,
): Promise<PrFlow> {
	const search = async (q: string) =>
		newest((await api.searchIssues(q, INSIGHTS_PAGE_SIZE)).items);
	const [me, merged, reviewed] = await Promise.all([
		api.viewer(),
		search(insightQueries.merged(from, to)),
		search(insightQueries.reviewed(from, to)),
	]);
	const mineToRead = merged.slice(0, PR_FLOW_LIMIT);
	const givenToRead = reviewed.slice(0, PR_FLOW_LIMIT);
	const [mine, given] = await Promise.all([
		mapLimit(mineToRead, CONCURRENCY, async (pr) => {
			const repo = repoFullName(pr.repository_url);
			const [pull, reviews] = await Promise.all([
				api.pull(repo, pr.number),
				api.reviews(repo, pr.number),
			]);
			return toFlowPr(pull, repo, reviews, me.login);
		}),
		mapLimit(givenToRead, CONCURRENCY, async (pr) =>
			toGivenReview(
				pr,
				await api.reviews(repoFullName(pr.repository_url), pr.number),
				me.login,
			),
		),
	]);
	return {
		mine,
		given: given.filter((g): g is GivenReview => g !== null),
		capped: merged.length > PR_FLOW_LIMIT || reviewed.length > PR_FLOW_LIMIT,
	};
}

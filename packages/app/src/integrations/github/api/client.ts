import { TTL, ttlByPath } from "@dashboard/platform/cache-ttl";
import { createHttpClient, type FetchFn } from "@dashboard/platform/http";
import { GITHUB_ID, SEARCH_PAGE_SIZE } from "../constants";
import {
	githubCheckRunsSchema,
	githubCombinedStatusSchema,
	githubCommitDetailSchema,
	githubCommitPullListSchema,
	githubCommitSchema,
	githubCompareSchema,
	githubDependabotAlertListSchema,
	githubEventListSchema,
	githubPullFileListSchema,
	githubPullSchema,
	githubReleaseListSchema,
	githubRepoActivityListSchema,
	githubRepoListSchema,
	githubRepoSchema,
	githubReviewListSchema,
	githubSearchResponseSchema,
	githubUserSchema,
	githubWorkflowRunListSchema,
} from "./schemas";

/** Thin, typed wrapper over the GitHub REST API. No mapping, no policy. */
/** "acme/web" → "/repos/acme/web" (each part encoded). */
const repoPath = (repoFullName: string) => {
	const [owner = "", repo = ""] = repoFullName.split("/");
	return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
};

export function createGitHubApi(connection: string, fetch?: FetchFn) {
	const http = createHttpClient({
		integrationId: GITHUB_ID,
		baseUrl: "https://api.github.com",
		connection,
		headers: { "X-GitHub-Api-Version": "2022-11-28" },
		fetch,
		ttl: ttlByPath(
			[
				[/^\/user$/, TTL.stable],
				// A repo's default branch rarely changes.
				[/^\/repos\/[^/]+\/[^/]+$/, TTL.stable],
				// A commit never changes once pushed.
				[/\/compare\/|\/commits\/[0-9a-f]{7,}$/, TTL.stable],
				[/\/releases$/, TTL.slow],
				// Security alerts and the repo list change slowly.
				[/\/dependabot\/alerts$|^\/user\/repos$/, TTL.slow],
				// Workflow runs change state while they're running; poll often.
				[/\/actions\/runs$/, TTL.live],
			],
			TTL.list,
		),
		// Search has its own, much smaller limit (30/min) than the core API.
		rateLimitBucket: (url) =>
			url.pathname.startsWith("/search/") ? "search" : "core",
	});

	return {
		viewer: () => http.get("/user", githubUserSchema),

		searchIssues: (q: string, perPage = SEARCH_PAGE_SIZE, page = 1) =>
			http.get("/search/issues", githubSearchResponseSchema, {
				q,
				sort: "updated",
				order: "desc",
				per_page: perPage,
				// Left out on the first page, so its cache entry stays the same.
				...(page > 1 ? { page } : {}),
			}),

		/** Repositories you can access, most recently pushed first. */
		userRepos: (page = 1) =>
			http.get("/user/repos", githubRepoListSchema, {
				affiliation: "owner,collaborator,organization_member",
				sort: "pushed",
				per_page: 100,
				page,
			}),

		/** Open Dependabot alerts of one repository. */
		dependabotAlerts: (repoFullName: string) =>
			http.get(
				`${repoPath(repoFullName)}/dependabot/alerts`,
				githubDependabotAlertListSchema,
				{
					state: "open",
					per_page: 100,
				},
			),

		/** Your recent activity (all repos and branches, incl. private ones). */
		userEvents: (login: string, page = 1) =>
			http.get(
				`/users/${encodeURIComponent(login)}/events`,
				githubEventListSchema,
				{ per_page: 100, page },
			),

		/** Pushes and branch changes of one repository by one person, newest first. */
		repoActivity: (
			repoFullName: string,
			actor: string,
			timePeriod: "day" | "week" | "month" | "quarter" | "year",
		) =>
			http.get(
				`${repoPath(repoFullName)}/activity`,
				githubRepoActivityListSchema,
				{ actor, time_period: timePeriod, per_page: 100 },
			),

		/** Repository metadata (its default branch). */
		repo: (repoFullName: string) =>
			http.get(repoPath(repoFullName), githubRepoSchema),

		/** Commits between two SHAs (what a push added). */
		compare: (repoFullName: string, base: string, head: string) =>
			http.get(
				`${repoPath(repoFullName)}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`,
				githubCompareSchema,
			),

		commit: (repoFullName: string, sha: string) =>
			http.get(
				`${repoPath(repoFullName)}/commits/${encodeURIComponent(sha)}`,
				githubCommitSchema,
			),

		/** One commit with its stats and changed files. */
		commitDetail: (repoFullName: string, sha: string) =>
			http.get(
				`${repoPath(repoFullName)}/commits/${encodeURIComponent(sha)}`,
				githubCommitDetailSchema,
			),

		/** Pull requests that contain a commit. */
		commitPulls: (repoFullName: string, sha: string) =>
			http.get(
				`${repoPath(repoFullName)}/commits/${encodeURIComponent(sha)}/pulls`,
				githubCommitPullListSchema,
			),

		/** One PR with its description rendered to HTML. */
		pull: (repoFullName: string, number: number) =>
			http.get(
				`${repoPath(repoFullName)}/pulls/${number}`,
				githubPullSchema,
				undefined,
				{ headers: { Accept: "application/vnd.github.full+json" } },
			),

		reviews: (repoFullName: string, number: number) =>
			http.get(
				`${repoPath(repoFullName)}/pulls/${number}/reviews`,
				githubReviewListSchema,
				{ per_page: 100 },
			),

		files: (repoFullName: string, number: number) =>
			http.get(
				`${repoPath(repoFullName)}/pulls/${number}/files`,
				githubPullFileListSchema,
				{ per_page: 100 },
			),

		/** GitHub Actions and other check-run based CI. */
		checkRuns: (repoFullName: string, sha: string) =>
			http.get(
				`${repoPath(repoFullName)}/commits/${encodeURIComponent(sha)}/check-runs`,
				githubCheckRunsSchema,
				{ per_page: 100 },
			),

		/** Classic commit statuses (older CI integrations). */
		combinedStatus: (repoFullName: string, sha: string) =>
			http.get(
				`${repoPath(repoFullName)}/commits/${encodeURIComponent(sha)}/status`,
				githubCombinedStatusSchema,
			),

		/** Newest first. Drafts are only visible with push access. */
		listReleases: (repoFullName: string, perPage = 10) => {
			const [owner = "", repo = ""] = repoFullName.split("/");
			return http.get(
				`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases`,
				githubReleaseListSchema,
				{ per_page: perPage },
			);
		},

		/** GitHub Actions workflow runs of one repository, newest first. */
		workflowRuns: (repoFullName: string, perPage = 20) =>
			http.get(
				`${repoPath(repoFullName)}/actions/runs`,
				githubWorkflowRunListSchema,
				{ per_page: perPage },
			),
	};
}

export type GitHubApi = ReturnType<typeof createGitHubApi>;

import { describe, expect, it } from "vitest";
import type { GitHubCommitDetail, GitHubPull } from "./api/schemas";
import {
	commitDetailRef,
	parseCommitDetailRef,
	parsePrDetailRef,
	prDetailRef,
	toCommitDetail,
	toPullRequestDetail,
} from "./detail";

const pull = (extra: Partial<GitHubPull> = {}): GitHubPull => ({
	number: 42,
	title: "Fix checkout",
	html_url: "https://github.com/acme/web/pull/42",
	state: "open",
	draft: false,
	merged_at: null,
	created_at: "2026-01-05T10:00:00Z",
	updated_at: "2026-01-06T10:00:00Z",
	body_html: "<p>Fixes the button</p>",
	user: { login: "ada" },
	head: { ref: "fix/checkout", sha: "abc" },
	base: { ref: "main" },
	additions: 10,
	deletions: 2,
	changed_files: 1,
	labels: [{ name: "bug" }],
	requested_reviewers: [],
	requested_teams: [],
	...extra,
});

const build = (
	extra: Parameters<typeof toPullRequestDetail>[0] extends infer I
		? Partial<I>
		: never,
) =>
	toPullRequestDetail({
		repo: "acme/web",
		pull: pull(),
		reviews: [],
		files: [],
		checkRuns: { check_runs: [] },
		statuses: { statuses: [] },
		...extra,
	});

describe("PR detail refs", () => {
	it("round-trips owner/repo#number", () => {
		expect(prDetailRef("acme/web", 42)).toBe("acme/web#42");
		expect(parsePrDetailRef("acme/web#42")).toEqual({
			repo: "acme/web",
			number: 42,
		});
		expect(parsePrDetailRef("WEB-1")).toBeNull();
	});
});

describe("toPullRequestDetail", () => {
	it("keeps each reviewer's latest verdict; comments don't undo it", () => {
		const detail = build({
			reviews: [
				{ user: { login: "bob" }, state: "CHANGES_REQUESTED" },
				{ user: { login: "bob" }, state: "COMMENTED" },
				{ user: { login: "cy" }, state: "APPROVED" },
				{ user: { login: "cy" }, state: "CHANGES_REQUESTED" },
				{ user: { login: "di" }, state: "COMMENTED" },
				{ user: { login: "me" }, state: "PENDING" },
			],
			pull: pull({
				requested_reviewers: [{ login: "ed" }],
				requested_teams: [{ name: "backend" }],
			}),
		});
		expect(detail.reviewers.map((r) => [r.name, r.verdict])).toEqual([
			["bob", "changes_requested"],
			["cy", "changes_requested"],
			["di", "commented"],
			["ed", "pending"],
			["@backend", "pending"],
		]);
	});

	it("treats a re-requested review as pending again", () => {
		const detail = build({
			reviews: [{ user: { login: "bob" }, state: "APPROVED" }],
			pull: pull({ requested_reviewers: [{ login: "bob" }] }),
		});
		expect(detail.reviewers).toEqual([
			expect.objectContaining({ name: "bob", verdict: "pending" }),
		]);
	});

	it("combines check runs and commit statuses into four states", () => {
		const detail = build({
			checkRuns: {
				check_runs: [
					{ name: "test", status: "completed", conclusion: "success" },
					{ name: "lint", status: "completed", conclusion: "failure" },
					{ name: "e2e", status: "in_progress", conclusion: null },
					{ name: "deploy", status: "completed", conclusion: "skipped" },
				],
			},
			statuses: { statuses: [{ context: "ci/legacy", state: "error" }] },
		});
		expect(detail.checks.map((c) => [c.name, c.state])).toEqual([
			["test", "success"],
			["lint", "failure"],
			["e2e", "pending"],
			["deploy", "neutral"],
			["ci/legacy", "failure"],
		]);
	});

	it("derives the state: merged, closed, draft, open", () => {
		expect(
			build({
				pull: pull({ merged_at: "2026-01-07T00:00:00Z", state: "closed" }),
			}).state,
		).toBe("merged");
		expect(build({ pull: pull({ state: "closed" }) }).state).toBe("closed");
		expect(build({ pull: pull({ draft: true }) }).state).toBe("draft");
		expect(build({}).state).toBe("open");
	});
});

describe("commit detail refs", () => {
	it("round-trips and doesn't clash with PR refs", () => {
		const sha = "0123456789abcdef0123456789abcdef01234567";
		const ref = commitDetailRef("acme/web", sha);
		expect(parseCommitDetailRef(ref)).toEqual({ repo: "acme/web", sha });
		expect(parsePrDetailRef(ref)).toBeNull();
		expect(parseCommitDetailRef(prDetailRef("acme/web", 42))).toBeNull();
		expect(parseCommitDetailRef("acme/web@not-a-sha")).toBeNull();
	});
});

describe("toCommitDetail", () => {
	const commit = (
		extra: Partial<GitHubCommitDetail> = {},
	): GitHubCommitDetail => ({
		sha: "abc1234def5678",
		html_url: "https://github.com/acme/web/commit/abc1234def5678",
		commit: {
			message: "Fix rounding\n\nTotals were off by a cent.\n",
			author: { name: "Ada", date: "2026-12-10T09:00:00Z" },
			committer: { name: "Ada", date: "2026-12-10T09:00:00Z" },
		},
		author: { login: "ada" },
		committer: { login: "ada" },
		parents: [{ sha: "p1" }],
		stats: { additions: 3, deletions: 1, total: 4 },
		files: [
			{
				filename: "src/cart.ts",
				status: "modified",
				additions: 3,
				deletions: 1,
			},
		],
		...extra,
	});
	const empty = {
		pulls: [],
		checkRuns: { check_runs: [] },
		statuses: { statuses: [] },
	};

	it("splits the message and maps stats and files", () => {
		const detail = toCommitDetail({
			repo: "acme/web",
			commit: commit(),
			...empty,
		});
		expect(detail).toMatchObject({
			shortSha: "abc1234",
			title: "Fix rounding",
			body: "Totals were off by a cent.",
			author: { name: "ada" },
			committer: undefined,
			isMerge: false,
			additions: 3,
			deletions: 1,
			files: [{ path: "src/cart.ts", additions: 3, deletions: 1 }],
		});
	});

	it("shows another committer, but not GitHub's web-flow", () => {
		const rebased = toCommitDetail({
			repo: "acme/web",
			commit: commit({ committer: { login: "grace" } }),
			...empty,
		});
		expect(rebased.committer?.name).toBe("grace");
		const merged = toCommitDetail({
			repo: "acme/web",
			commit: commit({
				committer: { login: "web-flow" },
				parents: [{ sha: "p1" }, { sha: "p2" }],
			}),
			...empty,
		});
		expect(merged.committer).toBeUndefined();
		expect(merged.isMerge).toBe(true);
	});

	it("links the pull requests that contain it", () => {
		const detail = toCommitDetail({
			repo: "acme/web",
			commit: commit(),
			...empty,
			pulls: [
				{
					number: 7,
					title: "Cart fixes",
					html_url: "https://github.com/acme/web/pull/7",
					state: "closed",
					merged_at: "2026-12-10T12:00:00Z",
				},
			],
		});
		expect(detail.pullRequests).toEqual([
			{
				number: 7,
				title: "Cart fixes",
				url: "https://github.com/acme/web/pull/7",
				state: "merged",
				detailRef: "acme/web#7",
			},
		]);
	});
});

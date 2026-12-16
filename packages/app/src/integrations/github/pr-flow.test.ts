import { describe, expect, it } from "vitest";
import { toFlowPr, toGivenReview } from "./pr-flow";

const reviews = [
	{
		user: { login: "me" },
		state: "COMMENTED",
		submitted_at: "2026-12-01T09:00:00Z",
	},
	{ user: { login: "mia" }, state: "PENDING", submitted_at: null },
	{
		user: { login: "tom" },
		state: "APPROVED",
		submitted_at: "2026-12-01T12:00:00Z",
	},
	{
		user: { login: "mia" },
		state: "COMMENTED",
		submitted_at: "2026-12-01T11:00:00Z",
	},
	{
		user: { login: "mia" },
		state: "APPROVED",
		submitted_at: "2026-12-01T13:00:00Z",
	},
];

describe("toFlowPr", () => {
	it("takes the first submitted review by someone else", () => {
		const pr = toFlowPr(
			{
				number: 5,
				title: "Fix",
				html_url: "u",
				created_at: "2026-12-01T08:00:00Z",
				merged_at: "2026-12-02T08:00:00Z",
				additions: 3,
				deletions: 1,
			},
			"acme/web",
			reviews,
			"me",
		);
		expect(pr.firstReviewAt).toBe("2026-12-01T11:00:00Z");
		expect(pr.reviewers).toEqual(["mia", "tom"]);
	});
});

describe("toGivenReview", () => {
	it("finds your first review, or none", () => {
		const item = {
			id: 1,
			number: 7,
			title: "Theirs",
			html_url: "u",
			updated_at: "2026-12-02T00:00:00Z",
			created_at: "2026-12-01T07:00:00Z",
			state: "open",
			repository_url: "https://api.github.com/repos/acme/api",
			user: { login: "sara" },
			labels: [],
		};
		expect(toGivenReview(item, reviews, "me")).toMatchObject({
			repo: "acme/api",
			author: "sara",
			reviewedAt: "2026-12-01T09:00:00Z",
		});
		expect(toGivenReview(item, reviews, "nobody")).toBeNull();
	});
});

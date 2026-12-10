import { describe, expect, it } from "vitest";
import type { CommitInfo } from "./commits";
import { commitActivity } from "./insights";

const commit = (sha: string, at: string, pushedAt = at): CommitInfo => ({
	sha,
	shortSha: sha.slice(0, 7),
	message: `Commit ${sha}`,
	body: `Why ${sha} was needed`,
	repo: "acme/web",
	branch: "main",
	at,
	pushedAt,
	url: `https://github.com/acme/web/commit/${sha}`,
});

describe("commitActivity", () => {
	const from = new Date("2026-12-09T00:00:00Z");
	const to = new Date("2026-12-10T00:00:00Z");

	it("keeps only commits authored in the period", () => {
		const activity = commitActivity(
			[
				commit("inside", "2026-12-09T10:00:00Z"),
				// Merged or rebased today, written days ago: not today's work.
				commit("older", "2026-12-02T10:00:00Z", "2026-12-09T12:00:00Z"),
				commit("after", "2026-12-10T00:00:00Z"),
			],
			from,
			to,
		);
		expect(activity.map((a) => a.id)).toEqual(["github:commit:inside"]);
	});

	it("maps a commit to activity", () => {
		const [item] = commitActivity(
			[commit("abc1234def", "2026-12-09T10:00:00Z")],
			from,
			to,
		);
		expect(item).toMatchObject({
			kind: "commit",
			title: "Commit abc1234def",
			context: "acme/web (main)",
			project: "acme/web",
			description: "Why abc1234def was needed",
			detailRef: "acme/web@abc1234def",
			at: "2026-12-09T10:00:00Z",
		});
	});
});

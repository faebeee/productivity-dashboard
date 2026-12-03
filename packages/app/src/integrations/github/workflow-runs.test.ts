import { fakeFetch } from "@dashboard/platform/testing/fake-fetch";
import { describe, expect, it } from "vitest";
import { createGitHubApi } from "./api/client";
import { toWorkflowRun } from "./mapper";
import { createGitHubWorkflowRunsService, reposToCheck } from "./workflow-runs";

const run = (
	id: number,
	status: string,
	conclusion: string | null,
	updated: string,
): Parameters<typeof toWorkflowRun>[0] => ({
	id,
	name: "CI",
	display_title: `Run #${id}`,
	status,
	conclusion,
	html_url: `https://github.com/acme/web/actions/runs/${id}`,
	run_started_at: updated,
	created_at: updated,
	updated_at: updated,
	head_branch: "main",
});

describe("reposToCheck", () => {
	it("keeps non-archived repos, in order, up to the limit", () => {
		expect(
			reposToCheck(
				[
					{ full_name: "a/old", archived: true },
					{ full_name: "a/web", archived: false },
					{ full_name: "a/api", archived: false },
				],
				1,
			),
		).toEqual(["a/web"]);
	});
});

describe("toWorkflowRun", () => {
	it("maps the fields we show", () => {
		expect(
			toWorkflowRun(
				run(1, "in_progress", null, "2026-01-01T00:00:00Z"),
				"acme/web",
			),
		).toMatchObject({
			id: "acme/web#1",
			repo: "acme/web",
			name: "Run #1",
			branch: "main",
			status: "in_progress",
			startedAt: "2026-01-01T00:00:00Z",
		});
	});
});

describe("GitHub workflow runs service", () => {
	it("splits running and completed runs, sorted newest first", async () => {
		const fetch = fakeFetch({
			"/user/repos": [{ full_name: "acme/web", archived: false }],
			"/repos/acme/web/actions/runs": {
				total_count: 3,
				workflow_runs: [
					run(1, "completed", "success", "2026-01-01T00:00:00Z"),
					run(2, "in_progress", null, "2026-01-03T00:00:00Z"),
					run(3, "queued", null, "2026-01-02T00:00:00Z"),
				],
			},
		});
		const result = await createGitHubWorkflowRunsService(
			createGitHubApi("t", fetch),
		).list();
		expect(result.running.map((r) => r.id)).toEqual([
			"acme/web#2",
			"acme/web#3",
		]);
		expect(result.recent.map((r) => r.id)).toEqual(["acme/web#1"]);
		expect(result).toMatchObject({ checkedRepos: 1, skippedRepos: 0 });
	});

	it("counts repos that can't be read without failing the whole request", async () => {
		const fetch = fakeFetch({
			"/user/repos": [
				{ full_name: "acme/web", archived: false },
				{ full_name: "acme/disabled", archived: false },
			],
			"/repos/acme/web/actions/runs": { total_count: 0, workflow_runs: [] },
		}); // acme/disabled → 404 (Actions off or no access)
		const result = await createGitHubWorkflowRunsService(
			createGitHubApi("t", fetch),
		).list();
		expect(result).toMatchObject({ checkedRepos: 1, skippedRepos: 1 });
	});
});

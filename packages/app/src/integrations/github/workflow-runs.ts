import type { GitHubApi } from "./api/client";
import type { GitHubRepoList } from "./api/schemas";
import {
	RECENT_WORKFLOW_RUNS_LIMIT,
	WORKFLOW_RUNS_REPO_LIMIT,
} from "./constants";
import { toWorkflowRun, type WorkflowRun } from "./mapper";

export interface WorkflowRunsResult {
	/** Queued or in-progress runs, most recently started first. */
	running: WorkflowRun[];
	/** Completed runs, most recently updated first. */
	recent: WorkflowRun[];
	/** Repositories whose runs were read. */
	checkedRepos: number;
	/** Repositories skipped: no access, Actions disabled, or errors. */
	skippedRepos: number;
}

/** Pure: active, non-archived repos worth checking for workflow runs. */
export function reposToCheck(
	repos: GitHubRepoList,
	limit = WORKFLOW_RUNS_REPO_LIMIT,
): string[] {
	return repos
		.filter((r) => !r.archived)
		.slice(0, limit)
		.map((r) => r.full_name);
}

/** Pure: most recently started/updated first. */
const byRecency = (a: WorkflowRun, b: WorkflowRun) =>
	Date.parse(b.startedAt ?? b.updatedAt) -
	Date.parse(a.startedAt ?? a.updatedAt);

/** Currently running and recently completed GitHub Actions runs across your watched repos. */
export function createGitHubWorkflowRunsService(api: GitHubApi) {
	return {
		async list(): Promise<WorkflowRunsResult> {
			const repos = reposToCheck(await api.userRepos());
			const results = await Promise.allSettled(
				repos.map(async (repo) => {
					const { workflow_runs } = await api.workflowRuns(repo);
					return workflow_runs.map((run) => toWorkflowRun(run, repo));
				}),
			);
			const runs = results.flatMap((r) =>
				r.status === "fulfilled" ? r.value : [],
			);
			const running = runs
				.filter((r) => r.status === "queued" || r.status === "in_progress")
				.sort(byRecency);
			const recent = runs
				.filter((r) => r.status === "completed")
				.sort(byRecency)
				.slice(0, RECENT_WORKFLOW_RUNS_LIMIT);
			return {
				running,
				recent,
				checkedRepos: results.filter((r) => r.status === "fulfilled").length,
				skippedRepos: results.filter((r) => r.status === "rejected").length,
			};
		},
	};
}

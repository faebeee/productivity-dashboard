import type { VercelApi } from "./api/client";
import {
	DEPLOYMENT_PROJECT_LIMIT,
	DEPLOYMENTS_PER_REQUEST,
	RECENT_DEPLOYMENTS_LIMIT,
} from "./constants";
import { isActive, toDeployment, type VercelDeployment } from "./mapper";
import { loadScopes, type ProjectRef } from "./projects";

export interface DeploymentsResult {
	/** Queued or building, newest first. */
	active: VercelDeployment[];
	/** Finished (ready, failed, canceled), newest first. */
	recent: VercelDeployment[];
	/** The newest production deployment of each project, newest first. */
	production: VercelDeployment[];
	/** Projects (or accounts, when following all) that were read. */
	checked: number;
	/** Those that failed: no access, deleted project, or errors. */
	skipped: number;
}

const newestFirst = (a: VercelDeployment, b: VercelDeployment) =>
	Date.parse(b.createdAt) - Date.parse(a.createdAt);

/** Pure: merges deployments from several requests into the result lists. */
export function summarizeDeployments(
	deployments: readonly VercelDeployment[],
): Pick<DeploymentsResult, "active" | "recent" | "production"> {
	const unique = [...new Map(deployments.map((d) => [d.id, d])).values()].sort(
		newestFirst,
	);
	const production = new Map<string, VercelDeployment>();
	for (const d of unique) {
		const key = d.projectId ?? d.project;
		if (d.isProduction && !production.has(key)) production.set(key, d);
	}
	return {
		active: unique.filter(isActive),
		recent: unique
			.filter((d) => !isActive(d))
			.slice(0, RECENT_DEPLOYMENTS_LIMIT),
		production: [...production.values()],
	};
}

/** Deployments of the projects you follow (all of them when none are chosen). */
export function createVercelDeploymentsService(api: VercelApi) {
	return {
		async list(projects: readonly ProjectRef[]): Promise<DeploymentsResult> {
			const requests =
				projects.length > 0
					? projects
							.slice(0, DEPLOYMENT_PROJECT_LIMIT)
							.map((p) => () => api.deployments(p.teamId, p.projectId))
					: (await loadScopes(api)).map(
							(scope) => () =>
								api.deployments(
									scope.teamId,
									undefined,
									DEPLOYMENTS_PER_REQUEST * 2,
								),
						);
			const settled = await Promise.allSettled(requests.map((r) => r()));
			const ok = settled.flatMap((s) =>
				s.status === "fulfilled" ? [s.value] : [],
			);
			// Nothing worked (auth, rate limit…): surface it, not an empty list.
			const failure = settled.find((s) => s.status === "rejected");
			if (ok.length === 0 && failure?.status === "rejected") {
				throw failure.reason;
			}
			return {
				...summarizeDeployments(
					ok.flatMap((r) => r.deployments.map(toDeployment)),
				),
				checked: ok.length,
				skipped: settled.length - ok.length,
			};
		},
	};
}

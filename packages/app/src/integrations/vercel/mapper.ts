import type { VercelApiDeployment } from "./api/schemas";

export type DeploymentState =
	| "queued"
	| "building"
	| "ready"
	| "error"
	| "canceled";

/** One deployment, ready to show. */
export interface VercelDeployment {
	id: string;
	project: string;
	projectId?: string;
	state: DeploymentState;
	/** "Production", "Preview" or a custom environment's name. */
	environment: string;
	isProduction: boolean;
	branch?: string;
	commitMessage?: string;
	commitSha?: string;
	creator?: string;
	/** The deployment in the Vercel dashboard (logs, status). */
	url: string;
	/** The deployed site itself. */
	siteUrl?: string;
	createdAt: string;
	/** Build time in ms, once it finished. */
	durationMs?: number;
}

const STATES: Record<string, DeploymentState> = {
	QUEUED: "queued",
	INITIALIZING: "queued",
	BUILDING: "building",
	READY: "ready",
	ERROR: "error",
	CANCELED: "canceled",
	DELETED: "canceled",
};

export const isActive = (d: VercelDeployment) =>
	d.state === "queued" || d.state === "building";

/** Pure: Vercel's state names → five display states. */
export function deploymentState(raw: string | undefined): DeploymentState {
	return (raw && STATES[raw.toUpperCase()]) || "queued";
}

/**
 * Git metadata is keyed by provider (githubCommitRef, gitlabCommitRef,
 * bitbucketCommitRef): take whichever is there.
 */
function gitMeta(
	meta: Record<string, unknown> | null | undefined,
	suffix: "CommitRef" | "CommitMessage" | "CommitSha",
): string | undefined {
	for (const provider of ["github", "gitlab", "bitbucket"]) {
		const value = meta?.[`${provider}${suffix}`];
		if (typeof value === "string" && value.trim()) return value.trim();
	}
	return undefined;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Pure: Vercel API deployment → VercelDeployment. */
export function toDeployment(d: VercelApiDeployment): VercelDeployment {
	const state = deploymentState(d.state ?? d.readyState);
	const siteUrl = d.url ? `https://${d.url}` : undefined;
	const message = gitMeta(d.meta, "CommitMessage");
	return {
		id: d.uid,
		project: d.name,
		projectId: d.projectId,
		state,
		environment: d.target ? capitalize(d.target) : "Preview",
		isProduction: d.target === "production",
		branch: gitMeta(d.meta, "CommitRef"),
		// The first line is the summary.
		commitMessage: message?.split("\n")[0],
		commitSha: gitMeta(d.meta, "CommitSha")?.slice(0, 7),
		creator: d.creator?.username ?? undefined,
		url: d.inspectorUrl ?? siteUrl ?? "https://vercel.com/dashboard",
		siteUrl,
		createdAt: new Date(d.created).toISOString(),
		durationMs:
			d.ready && (state === "ready" || state === "error")
				? Math.max(0, d.ready - (d.buildingAt ?? d.created))
				: undefined,
	};
}

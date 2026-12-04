import type { SettingOption } from "@dashboard/core/integration";
import { settleLeniently } from "#/lib/collect-sources";
import type { VercelApi } from "./api/client";
import type { VercelProject, VercelTeam } from "./api/schemas";
import { PROJECT_OPTION_PAGES, TEAM_LIMIT } from "./constants";

/**
 * Where projects live: your personal account (no team id) and your teams.
 * A chosen project is stored as "<teamId>:<projectId>" ("" for personal),
 * since every Vercel request needs the team it belongs to.
 */
export interface VercelScope {
	teamId?: string;
	name: string;
}

export interface ProjectRef {
	teamId?: string;
	projectId: string;
}

export const projectRef = (teamId: string | undefined, projectId: string) =>
	`${teamId ?? ""}:${projectId}`;

/** Pure: "<teamId>:<projectId>" → its parts; undefined if malformed. */
export function parseProjectRef(value: string): ProjectRef | undefined {
	const at = value.lastIndexOf(":");
	const projectId = value.slice(at + 1);
	if (at < 0 || !projectId) return undefined;
	const teamId = value.slice(0, at);
	return { teamId: teamId || undefined, projectId };
}

/** Personal account plus your teams (teams failing to load are skipped). */
export async function loadScopes(api: VercelApi): Promise<VercelScope[]> {
	const teams = await api
		.teams()
		.then((r) => r.teams)
		.catch((): VercelTeam[] => []);
	return [
		{ name: "Personal" },
		...teams.slice(0, TEAM_LIMIT).map((t) => ({ teamId: t.id, name: t.name })),
	];
}

async function allProjects(
	api: VercelApi,
	teamId: string | undefined,
): Promise<VercelProject[]> {
	const projects: VercelProject[] = [];
	let from: number | undefined;
	for (let page = 0; page < PROJECT_OPTION_PAGES; page++) {
		const res = await api.projects(teamId, from);
		projects.push(...res.projects);
		const next = res.pagination?.next;
		if (!next || res.projects.length === 0) break;
		from = next;
	}
	return projects;
}

/** Every project you can see, for choosing which ones to follow. */
export async function loadProjectOptions(
	api: VercelApi,
): Promise<SettingOption[]> {
	const scopes = await loadScopes(api);
	const perScope = await settleLeniently(
		scopes.map(async (scope) => ({
			scope,
			projects: await allProjects(api, scope.teamId),
		})),
	);
	return projectOptions(perScope);
}

/** Pure: projects per scope → choices, by scope then name, no duplicates. */
export function projectOptions(
	perScope: readonly { scope: VercelScope; projects: VercelProject[] }[],
): SettingOption[] {
	const seen = new Set<string>();
	const options: SettingOption[] = [];
	for (const { scope, projects } of perScope) {
		for (const p of [...projects].sort((a, b) =>
			a.name.localeCompare(b.name),
		)) {
			// A personal account that is itself a team lists the same projects twice.
			if (seen.has(p.id)) continue;
			seen.add(p.id);
			options.push({
				value: projectRef(scope.teamId, p.id),
				label: p.name,
				description: scope.name,
				badge: p.framework ?? undefined,
			});
		}
	}
	return options;
}

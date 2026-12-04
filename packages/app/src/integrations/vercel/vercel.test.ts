import { fakeFetch } from "@dashboard/platform/testing/fake-fetch";
import { describe, expect, it } from "vitest";
import { createVercelApi } from "./api/client";
import type { VercelApiDeployment } from "./api/schemas";
import { describeVercelAccount } from "./integration";
import { deploymentState, toDeployment } from "./mapper";
import { loadProjectOptions, parseProjectRef, projectRef } from "./projects";
import { createVercelDeploymentsService } from "./service";

const deployment = (
	uid: string,
	extra: Partial<VercelApiDeployment> = {},
): VercelApiDeployment => ({
	uid,
	name: "web",
	projectId: "prj_web",
	url: `web-${uid}.vercel.app`,
	created: Date.parse("2026-12-01T10:00:00Z"),
	state: "READY",
	target: null,
	inspectorUrl: `https://vercel.com/acme/web/${uid}`,
	...extra,
});

describe("vercel mapper", () => {
	it("maps a production deployment with git metadata", () => {
		expect(
			toDeployment(
				deployment("d1", {
					target: "production",
					buildingAt: Date.parse("2026-12-01T10:00:05Z"),
					ready: Date.parse("2026-12-01T10:01:17Z"),
					creator: { username: "ada" },
					meta: {
						githubCommitRef: "main",
						githubCommitMessage: "Fix checkout\n\nLonger body",
						githubCommitSha: "abcdef1234567",
					},
				}),
			),
		).toEqual({
			id: "d1",
			project: "web",
			projectId: "prj_web",
			state: "ready",
			environment: "Production",
			isProduction: true,
			branch: "main",
			commitMessage: "Fix checkout",
			commitSha: "abcdef1",
			creator: "ada",
			url: "https://vercel.com/acme/web/d1",
			siteUrl: "https://web-d1.vercel.app",
			createdAt: "2026-12-01T10:00:00.000Z",
			durationMs: 72_000,
		});
	});

	it("treats a missing target as a preview and reads other git providers", () => {
		const d = toDeployment(
			deployment("d2", {
				state: "BUILDING",
				meta: { gitlabCommitRef: "feature/x" },
			}),
		);
		expect(d).toMatchObject({
			environment: "Preview",
			isProduction: false,
			state: "building",
			branch: "feature/x",
			durationMs: undefined,
		});
	});

	it.each([
		["QUEUED", "queued"],
		["INITIALIZING", "queued"],
		["BUILDING", "building"],
		["READY", "ready"],
		["ERROR", "error"],
		["CANCELED", "canceled"],
		[undefined, "queued"],
	])("state %s → %s", (raw, expected) => {
		expect(deploymentState(raw)).toBe(expected);
	});

	it("falls back to readyState when state is missing", () => {
		expect(
			toDeployment(deployment("d3", { state: undefined, readyState: "ERROR" }))
				.state,
		).toBe("error");
	});
});

describe("project refs", () => {
	it("round-trips team and personal projects", () => {
		expect(parseProjectRef(projectRef("team_1", "prj_a"))).toEqual({
			teamId: "team_1",
			projectId: "prj_a",
		});
		expect(parseProjectRef(projectRef(undefined, "prj_b"))).toEqual({
			teamId: undefined,
			projectId: "prj_b",
		});
		expect(parseProjectRef("garbage")).toBeUndefined();
		expect(parseProjectRef("team_1:")).toBeUndefined();
	});
});

describe("project options", () => {
	it("lists personal and team projects once each, sorted per scope", async () => {
		const fetch = fakeFetch({
			"/v2/teams": { teams: [{ id: "team_1", slug: "acme", name: "Acme" }] },
			"/v9/projects": (url: URL) =>
				url.searchParams.get("teamId") === "team_1"
					? {
							projects: [
								{ id: "prj_z", name: "zeta", framework: "nextjs" },
								{ id: "prj_a", name: "alpha" },
								// Also listed under the personal account.
								{ id: "prj_me", name: "mine" },
							],
						}
					: { projects: [{ id: "prj_me", name: "mine" }] },
		});
		const options = await loadProjectOptions(createVercelApi("c", fetch));
		expect(options).toEqual([
			{
				value: ":prj_me",
				label: "mine",
				description: "Personal",
				badge: undefined,
			},
			{
				value: "team_1:prj_a",
				label: "alpha",
				description: "Acme",
				badge: undefined,
			},
			{
				value: "team_1:prj_z",
				label: "zeta",
				description: "Acme",
				badge: "nextjs",
			},
		]);
	});

	it("follows pagination", async () => {
		const fetch = fakeFetch({
			"/v2/teams": { teams: [] },
			"/v9/projects": (url: URL) =>
				url.searchParams.get("from") === "42"
					? {
							projects: [{ id: "p2", name: "two" }],
							pagination: { next: null },
						}
					: { projects: [{ id: "p1", name: "one" }], pagination: { next: 42 } },
		});
		const options = await loadProjectOptions(createVercelApi("c", fetch));
		expect(options.map((o) => o.label)).toEqual(["one", "two"]);
	});
});

describe("vercel deployments service", () => {
	it("fetches each followed project with its team and splits the lists", async () => {
		const fetch = fakeFetch({
			"/v6/deployments": (url: URL) =>
				url.searchParams.get("projectId") === "prj_web"
					? {
							deployments: [
								deployment("building", {
									state: "BUILDING",
									created: Date.parse("2026-12-01T12:00:00Z"),
								}),
								deployment("prod-old", {
									target: "production",
									created: Date.parse("2026-11-30T10:00:00Z"),
								}),
								deployment("prod-new", {
									target: "production",
									state: "ERROR",
									created: Date.parse("2026-12-01T11:00:00Z"),
								}),
							],
						}
					: {
							deployments: [
								deployment("api-1", {
									name: "api",
									projectId: "prj_api",
									created: Date.parse("2026-12-01T09:00:00Z"),
								}),
							],
						},
		});
		const result = await createVercelDeploymentsService(
			createVercelApi("c", fetch),
		).list([
			{ teamId: "team_1", projectId: "prj_web" },
			{ projectId: "prj_api" },
		]);

		expect(result.active.map((d) => d.id)).toEqual(["building"]);
		expect(result.recent.map((d) => d.id)).toEqual([
			"prod-new",
			"api-1",
			"prod-old",
		]);
		// Newest production deployment per project only.
		expect(result.production.map((d) => d.id)).toEqual(["prod-new"]);
		expect(result).toMatchObject({ checked: 2, skipped: 0 });

		const params = fetch.mock.calls.map((c) =>
			Object.fromEntries(new URL(String(c[0])).searchParams),
		);
		expect(params).toContainEqual({
			teamId: "team_1",
			projectId: "prj_web",
			limit: "10",
		});
		expect(params).toContainEqual({ projectId: "prj_api", limit: "10" });
	});

	it("reads every account and team when no project is chosen", async () => {
		const fetch = fakeFetch({
			"/v2/teams": { teams: [{ id: "team_1", slug: "acme", name: "Acme" }] },
			"/v6/deployments": { deployments: [deployment("same")] },
		});
		const result = await createVercelDeploymentsService(
			createVercelApi("c", fetch),
		).list([]);
		// Personal + team, and the duplicate is listed once.
		expect(result.checked).toBe(2);
		expect(result.recent.map((d) => d.id)).toEqual(["same"]);
	});

	it("skips projects that fail, but throws when every one fails", async () => {
		const some = fakeFetch({
			"/v6/deployments": (url: URL) =>
				url.searchParams.get("projectId") === "ok"
					? { deployments: [deployment("d")] }
					: undefined,
		});
		const partial = await createVercelDeploymentsService(
			createVercelApi("c", some),
		).list([{ projectId: "ok" }, { projectId: "gone" }]);
		expect(partial).toMatchObject({ checked: 1, skipped: 1 });

		const none = fakeFetch({});
		await expect(
			createVercelDeploymentsService(createVercelApi("c", none)).list([
				{ projectId: "gone" },
			]),
		).rejects.toThrow(/404/);
	});
});

describe("describeVercelAccount", () => {
	const api = (routes: Parameters<typeof fakeFetch>[0]) =>
		createVercelApi("c", fakeFetch(routes));

	it("uses your username when the token may read it", async () => {
		await expect(
			describeVercelAccount(
				api({ "/v2/user": { user: { id: "u1", username: "ada" } } }),
			),
		).resolves.toEqual({ label: "ada", meta: { userId: "u1" } });
	});

	it("falls back to your teams when /v2/user answers 404", async () => {
		await expect(
			describeVercelAccount(
				api({
					"/v2/teams": {
						teams: [
							{ id: "t1", slug: "acme", name: "Acme" },
							{ id: "t2", slug: "side", name: "Side" },
						],
					},
				}),
			),
		).resolves.toEqual({ label: "Acme +1" });
	});

	it("falls back to projects, then explains the missing permissions", async () => {
		await expect(
			describeVercelAccount(api({ "/v9/projects": { projects: [] } })),
		).resolves.toEqual({ label: "Vercel" });
		await expect(describeVercelAccount(api({}))).rejects.toThrow(
			/Check the token's scope/,
		);
	});
});

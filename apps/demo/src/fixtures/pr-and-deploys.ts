import { random, randomInt } from "./random";

/**
 * Sample API answers for Trends' pull request and delivery sections: the
 * real GitHub and Vercel clients read them, as from the real servers.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ME = "demo-user";
const TEAM = ["mia-keller", "jonas-weber", "sara-lindqvist", "tom-okafor"];
const REPOS = ["acme/web", "acme/api", "acme/infra"];
const TITLES = [
	"Retry failed checkout payments once",
	"Invoice export as CSV",
	"Empty states for the invoices table",
	"Faster search on the customers page",
	"Bump the Postgres driver",
	"Rate limit the public API",
	"Move feature flags to the config service",
	"Fix time zones in the weekly email",
	"Dark mode for the settings pages",
	"Split the billing module",
];

interface DemoPr {
	repo: string;
	number: number;
	title: string;
	author: string;
	created: number;
	merged: number | null;
	/** Time of each review, by whom. */
	reviews: { login: string; at: number; state: string }[];
	additions: number;
	deletions: number;
}

/** About a quarter of PRs: mine merged, plus others' I reviewed. */
function demoPrs(now: number): DemoPr[] {
	const prs: DemoPr[] = [];
	for (let i = 0; i < 70; i++) {
		const seed = `pr:${i}`;
		const mine = i % 5 !== 0 && i % 7 !== 0;
		const repo =
			REPOS[randomInt(`${seed}:repo`, 0, REPOS.length - 1)] ?? "acme/web";
		const created = now - (i * 1.3 + random(`${seed}:at`) * 1.5) * DAY;
		// Bigger PRs wait longer, with noise.
		const lines = Math.round(10 ** (1 + random(`${seed}:size`) * 2.4));
		const toReview =
			(0.5 + random(`${seed}:wait`) * 10) * HOUR * (lines > 500 ? 2.5 : 1);
		const toMerge =
			toReview +
			(1 + random(`${seed}:merge`) * 30) * HOUR * (lines > 300 ? 2 : 1);
		const reviewer = mine
			? (TEAM[randomInt(`${seed}:who`, 0, TEAM.length - 1)] ?? "mia-keller")
			: ME;
		const unreviewed = mine && random(`${seed}:solo`) < 0.08;
		const merged = created + toMerge < now ? created + toMerge : null;
		if (mine && !merged) continue;
		prs.push({
			repo,
			number: 300 + 70 - i,
			title: TITLES[i % TITLES.length] ?? "Change",
			author: mine
				? ME
				: (TEAM[randomInt(`${seed}:author`, 0, TEAM.length - 1)] ??
					"mia-keller"),
			created,
			merged,
			reviews: unreviewed
				? []
				: [
						{
							login: reviewer,
							at: Math.min(now - HOUR, created + toReview),
							state: "APPROVED",
						},
						...(mine && random(`${seed}:second`) < 0.35
							? [
									{
										login: TEAM[(i + 1) % TEAM.length] ?? "tom-okafor",
										at: Math.min(now - HOUR, created + toReview * 1.4),
										state: "COMMENTED",
									},
								]
							: []),
					],
			additions: Math.round(lines * 0.7),
			deletions: Math.round(lines * 0.3),
		});
	}
	return prs;
}

const iso = (ms: number) => new Date(ms).toISOString();
const htmlUrl = (pr: DemoPr) =>
	`https://github.com/${pr.repo}/pull/${pr.number}`;

/** "merged:2026-10-20..2026-12-16" → [from, to) in ms. */
function dateRange(q: string, field: string): [number, number] {
	const match = new RegExp(`${field}:(\\S+)\\.\\.(\\S+)`).exec(q);
	return match
		? [Date.parse(match[1] ?? ""), Date.parse(match[2] ?? "") + DAY]
		: [0, Number.POSITIVE_INFINITY];
}

function searchItem(pr: DemoPr) {
	return {
		id: pr.number * 1000 + pr.repo.length,
		number: pr.number,
		title: pr.title,
		html_url: htmlUrl(pr),
		updated_at: iso(pr.merged ?? pr.reviews.at(-1)?.at ?? pr.created),
		created_at: iso(pr.created),
		closed_at: pr.merged ? iso(pr.merged) : null,
		pull_request: { merged_at: pr.merged ? iso(pr.merged) : null },
		state: pr.merged ? "closed" : "open",
		repository_url: `https://api.github.com/repos/${pr.repo}`,
		user: { login: pr.author },
		labels: [],
	};
}

/** Answers for the GitHub REST endpoints Trends reads; undefined for others. */
export function githubResponse(url: URL, now = Date.now()): unknown {
	const path = url.pathname;
	if (path === "/user") return { login: ME };
	const prs = demoPrs(now);
	if (path === "/search/issues") {
		const q = url.searchParams.get("q") ?? "";
		if (q.includes("is:merged") && q.includes("author:@me")) {
			const [from, to] = dateRange(q, "merged");
			const items = prs.filter(
				(p) => p.author === ME && p.merged && p.merged >= from && p.merged < to,
			);
			return { total_count: items.length, items: items.map(searchItem) };
		}
		if (q.includes("reviewed-by:@me")) {
			const [from, to] = dateRange(q, "updated");
			const items = prs.filter(
				(p) =>
					p.author !== ME &&
					p.reviews.some((r) => r.login === ME && r.at >= from && r.at < to),
			);
			return { total_count: items.length, items: items.map(searchItem) };
		}
		return undefined;
	}
	const pull = /^\/repos\/([^/]+\/[^/]+)\/pulls\/(\d+)(\/reviews)?$/.exec(path);
	if (!pull) return undefined;
	const pr = prs.find(
		(p) => p.repo === pull[1] && p.number === Number(pull[2]),
	);
	if (!pr) return undefined;
	if (pull[3])
		return pr.reviews.map((r) => ({
			user: { login: r.login },
			state: r.state,
			submitted_at: iso(r.at),
		}));
	return {
		number: pr.number,
		title: pr.title,
		html_url: htmlUrl(pr),
		state: pr.merged ? "closed" : "open",
		merged_at: pr.merged ? iso(pr.merged) : null,
		created_at: iso(pr.created),
		updated_at: iso(pr.merged ?? pr.created),
		user: { login: pr.author },
		head: { ref: "feature", sha: "4f2a9c1e0b7d3a5c8e6f1a2b3c4d5e6f7a8b9c0d" },
		base: { ref: "main" },
		additions: pr.additions,
		deletions: pr.deletions,
		changed_files: Math.max(1, Math.round((pr.additions + pr.deletions) / 40)),
	};
}

/* ---------------------------------------------------------------- Vercel */

const PROJECTS = [
	{ id: "prj_web", name: "web", framework: "nextjs" },
	{ id: "prj_docs", name: "docs", framework: "astro" },
];

/** Production deploys most workdays, some previews, a few failed builds. */
function demoDeployments(now: number) {
	const deployments = [];
	for (let i = 0; i < 160; i++) {
		const seed = `deploy:${i}`;
		const created = now - (i * 0.55 + random(`${seed}:at`) * 0.4) * DAY;
		const day = new Date(created).getDay();
		if (day === 0 || day === 6) continue;
		const project = PROJECTS[i % 3 === 0 ? 1 : 0] ?? PROJECTS[0];
		const failed = random(`${seed}:fail`) < 0.09;
		const building = (40 + random(`${seed}:build`) * 140) * 1000;
		const preview = random(`${seed}:preview`) < 0.3;
		const state = i === 0 ? "BUILDING" : failed ? "ERROR" : "READY";
		deployments.push({
			uid: `dpl_${i}`,
			name: project?.name ?? "web",
			url: `${project?.name ?? "web"}-${i}.vercel.app`,
			created,
			state,
			readyState: state,
			target: preview ? null : "production",
			projectId: project?.id,
			buildingAt: created + 5000,
			ready: state === "READY" ? created + 5000 + building : null,
			creator: { username: ME },
			meta: {
				githubCommitRef: "main",
				githubCommitMessage: TITLES[i % TITLES.length],
			},
		});
	}
	return deployments;
}

/** Answers for the Vercel endpoints the app reads; undefined for others. */
export function vercelResponse(url: URL, now = Date.now()): unknown {
	switch (url.pathname) {
		case "/v2/user":
			return { user: { id: "usr_demo", username: ME, name: "Demo User" } };
		case "/v2/teams":
			return { teams: [] };
		case "/v9/projects":
			return { projects: PROJECTS, pagination: { next: null } };
		case "/v6/deployments": {
			const since = Number(url.searchParams.get("since") ?? 0);
			const limit = Number(url.searchParams.get("limit") ?? 20);
			const project = url.searchParams.get("projectId");
			return {
				deployments: demoDeployments(now)
					.filter(
						(d) => d.created >= since && (!project || d.projectId === project),
					)
					.slice(0, limit),
			};
		}
		default:
			return undefined;
	}
}

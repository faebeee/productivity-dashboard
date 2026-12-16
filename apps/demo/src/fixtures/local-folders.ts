import type {
	GitOutput,
	GitQuery,
	LocalFolder,
	LocalFolders,
} from "@dashboard/platform/host";
import { random } from "./random";

/**
 * Made-up repositories for the Local page, answered in git's own machine
 * format, so the app's real parsers read them.
 */
interface DemoRepo {
	name: string;
	branch: string | null;
	upstream: string | null;
	ahead: number;
	behind: number;
	stashes: number;
	/** porcelain v2 records */
	status: string[];
	numstat: string[];
	lastCommit: [subject: string, hoursAgo: number];
	unpushed: string[];
	branches: [name: string, daysAgo: number, track: string][];
}

const ROOT = "/Users/demo/Work";

const REPOS: DemoRepo[] = [
	{
		name: "web",
		branch: "feature/invoice-export",
		upstream: "origin/feature/invoice-export",
		ahead: 2,
		behind: 0,
		stashes: 1,
		status: [
			"1 M. N... 100644 100644 100644 a a src/invoices/export.ts",
			"1 .M N... 100644 100644 100644 b b src/invoices/export.test.ts",
			"1 .M N... 100644 100644 100644 c c src/components/invoice-table.tsx",
			"? src/invoices/csv.ts",
		],
		numstat: [
			"42\t7\tsrc/invoices/export.ts",
			"18\t2\tsrc/invoices/export.test.ts",
			"5\t5\tsrc/components/invoice-table.tsx",
		],
		lastCommit: ["Export invoices as CSV: first cut", 3],
		unpushed: ["Handle partial captures in refunds", "Add CSV column options"],
		branches: [
			["feature/invoice-export", 0, "[ahead 2]"],
			["main", 1, ""],
			["fix/checkout-retry", 4, "[gone]"],
			["spike/pdf-render", 12, ""],
		],
	},
	{
		name: "api",
		branch: "main",
		upstream: "origin/main",
		ahead: 0,
		behind: 3,
		stashes: 0,
		status: [],
		numstat: [],
		lastCommit: ["Retry checkout once on a gateway timeout", 26],
		unpushed: [],
		branches: [["main", 1, "[behind 3]"]],
	},
	{
		name: "infra",
		branch: "chore/upgrade-node",
		upstream: null,
		ahead: 0,
		behind: 0,
		stashes: 0,
		status: [
			"1 .M N... 100644 100644 100644 d d .github/workflows/ci.yml",
			"1 .M N... 100644 100644 100644 e e Dockerfile",
		],
		numstat: ["2\t2\t.github/workflows/ci.yml", "1\t1\tDockerfile"],
		lastCommit: ["Pin the base image", 50],
		unpushed: [],
		branches: [
			["chore/upgrade-node", 2, ""],
			["main", 6, ""],
		],
	},
	{
		name: "design-tokens",
		branch: "main",
		upstream: "origin/main",
		ahead: 0,
		behind: 0,
		stashes: 0,
		status: [],
		numstat: [],
		lastCommit: ["Darker focus ring", 120],
		unpushed: [],
		branches: [["main", 5, ""]],
	},
];

const DIFFS: Record<string, string> = {
	"src/invoices/export.ts": `diff --git a/src/invoices/export.ts b/src/invoices/export.ts
index 3b18e51..a1c2f0d 100644
--- a/src/invoices/export.ts
+++ b/src/invoices/export.ts
@@ -1,12 +1,24 @@
 import type { Invoice } from "./types";
+import { toCsv } from "./csv";
 
-export function exportInvoices(invoices: Invoice[]) {
-  return JSON.stringify(invoices);
+export type ExportFormat = "json" | "csv";
+
+export function exportInvoices(
+  invoices: Invoice[],
+  format: ExportFormat = "json",
+) {
+  if (format === "csv") return toCsv(invoices, COLUMNS);
+  return JSON.stringify(invoices, null, 2);
 }
+
+const COLUMNS = ["number", "customer", "issuedAt", "total", "vat"] as const;
`,
};

const z = (records: string[]) => records.map((r) => `${r}\0`).join("");
const iso = (hoursAgo: number) =>
	new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
const ok = (stdout: string): GitOutput => ({
	ok: true,
	stdout,
	stderr: "",
	truncated: false,
});
const fail = (stderr: string): GitOutput => ({
	ok: false,
	stdout: "",
	stderr,
	truncated: false,
});

const DEMO_EMAIL = "demo@example.com";

/** Commits of the last `days` days: mostly workday hours, a few evenings. */
function demoCommits(repo: string, days: number) {
	let n = 0;
	const next = () => random(`${repo}:${n++}`);
	const commits: { hash: string; at: string }[] = [];
	for (let d = 0; d < days; d++) {
		const day = new Date();
		day.setDate(day.getDate() - d);
		const weekend = day.getDay() === 0 || day.getDay() === 6;
		const count = Math.floor(next() * (weekend ? 1.3 : 4));
		for (let i = 0; i < count; i++) {
			const evening = next() < 0.12;
			const hour = evening
				? 19 + Math.floor(next() * 4)
				: 9 + Math.floor(next() * 9);
			const at = new Date(day);
			at.setHours(hour, Math.floor(next() * 60), 0, 0);
			if (at.getTime() > Date.now()) continue;
			const hash = Array.from({ length: 40 }, () =>
				Math.floor(next() * 16).toString(16),
			).join("");
			commits.push({ hash, at: at.toISOString() });
		}
	}
	return commits;
}

function answer(repo: DemoRepo, query: GitQuery): GitOutput {
	switch (query.kind) {
		case "status":
			return ok(
				z([
					"# branch.oid 4f2a9c1e0b7d3a5c8e6f1a2b3c4d5e6f7a8b9c0d",
					`# branch.head ${repo.branch ?? "(detached)"}`,
					...(repo.upstream
						? [
								`# branch.upstream ${repo.upstream}`,
								`# branch.ab +${repo.ahead} -${repo.behind}`,
							]
						: []),
					...(repo.stashes ? [`# stash ${repo.stashes}`] : []),
					...repo.status,
				]),
			);
		case "diff-stat":
			return ok(z(repo.numstat));
		case "last-commit": {
			const [subject, hours] = repo.lastCommit;
			return ok(`4f2a9c1e0b7d\0${subject}\0Demo\0${iso(hours)}\n`);
		}
		case "unpushed":
			return repo.upstream
				? ok(
						repo.unpushed
							.map(
								(s, i) =>
									`${(0xa1b2c3d + i).toString(16)}\0${s}\0${iso(i + 1)}\0\n`,
							)
							.join(""),
					)
				: fail("fatal: no upstream configured");
		case "recent-branches":
			return ok(
				repo.branches
					.map(
						([name, days, track]) => `${name}\0${iso(days * 24)}\0${track}\0\n`,
					)
					.join(""),
			);
		case "user-email":
			return ok(`${DEMO_EMAIL}\n`);
		case "recent-commits":
			return ok(
				demoCommits(repo.name, query.days)
					.map((c) => `${c.hash}\0${c.at}\0${DEMO_EMAIL}\0\n`)
					.join(""),
			);
		case "local-only-commits":
			return ok(
				repo.upstream
					? repo.unpushed
							.map(
								(s, i) =>
									`${(0xa1b2c3d + i).toString(16)}\0${iso((i + 1) * 20)}\0${DEMO_EMAIL}\0${s}\0\n`,
							)
							.join("")
					: "",
			);
		case "file-diff":
			return ok(
				DIFFS[query.file] ??
					`diff --git a/${query.file} b/${query.file}
--- a/${query.file}
+++ b/${query.file}
@@ -1,3 +1,3 @@
 // ${query.file}
-const value = 1;
+const value = 2;
 export default value;
`,
			);
	}
}

/** The demo's local folders: one folder with four repositories, read-only. */
export function createDemoLocalFolders(): LocalFolders {
	const byPath = new Map(REPOS.map((r) => [`${ROOT}/${r.name}`, r]));
	const folder: LocalFolder = {
		path: ROOT,
		exists: true,
		repos: REPOS.map((r) => ({ path: `${ROOT}/${r.name}`, name: r.name })),
	};
	return {
		list: async () => [folder],
		add: async () => {
			throw new Error("Adding folders isn't possible in the demo.");
		},
		remove: async () => {
			throw new Error("Removing folders isn't possible in the demo.");
		},
		git: async (path, query) => {
			const repo = byPath.get(path);
			return repo ? answer(repo, query) : fail("not a repository");
		},
		open: async () => {},
	};
}

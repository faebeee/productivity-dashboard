import { describe, expect, it } from "vitest";
import {
	parseAuthoredCommits,
	parseBranches,
	parseCommits,
	parseDiff,
	parseLastCommit,
	parseLocalOnlyCommits,
	parseNumstat,
	parseStatus,
	summarizeChanges,
	withLineStats,
} from "./git";

const z = (...records: string[]) => `${records.join("\0")}\0`;

describe("parseStatus", () => {
	it("reads branch, upstream, ahead/behind, stashes and every kind of change", () => {
		const status = parseStatus(
			z(
				"# branch.oid ff3ae98460bfb455864bcb847d1821fe276186c4",
				"# branch.head feature/reports",
				"# branch.upstream origin/feature/reports",
				"# branch.ab +2 -1",
				"# stash 3",
				"1 .M N... 100644 100644 100644 aaa aaa README.md",
				"1 A. N... 000000 100644 100644 000 bbb src/new file.ts",
				"1 MD N... 100644 100644 000000 ccc ddd old.ts",
				"2 R. N... 100644 100644 100644 eee eee R100 src/renamed.ts",
				"src/original.ts",
				"u UU N... 100644 100644 100644 100644 h1 h2 h3 package.json",
				"? notes.md",
			),
		);
		expect(status).toMatchObject({
			branch: "feature/reports",
			head: "ff3ae98",
			upstream: "origin/feature/reports",
			ahead: 2,
			behind: 1,
			stashes: 3,
		});
		expect(status.files).toEqual([
			{
				path: "README.md",
				staged: null,
				unstaged: "modified",
				untracked: false,
				conflict: false,
			},
			{
				path: "src/new file.ts",
				staged: "added",
				unstaged: null,
				untracked: false,
				conflict: false,
			},
			{
				path: "old.ts",
				staged: "modified",
				unstaged: "deleted",
				untracked: false,
				conflict: false,
			},
			{
				path: "src/renamed.ts",
				origPath: "src/original.ts",
				staged: "renamed",
				unstaged: null,
				untracked: false,
				conflict: false,
			},
			{
				path: "package.json",
				staged: null,
				unstaged: null,
				untracked: false,
				conflict: true,
			},
			{
				path: "notes.md",
				staged: null,
				unstaged: null,
				untracked: true,
				conflict: false,
			},
		]);
	});

	it("handles a detached HEAD, a new repository and no upstream", () => {
		expect(
			parseStatus(z("# branch.oid abcdef1234", "# branch.head (detached)")),
		).toMatchObject({
			branch: null,
			head: "abcdef1",
			upstream: null,
			ahead: 0,
		});
		expect(
			parseStatus(z("# branch.oid (initial)", "# branch.head main")),
		).toMatchObject({ branch: "main", head: null, files: [] });
	});
});

describe("line counts", () => {
	it("reads numstat, renames and binaries, and adds them to the files", () => {
		const stats = parseNumstat(
			z("15\t2\tREADME.md", "-\t-\tlogo.png", "3\t1\t", "old.ts", "new.ts"),
		);
		expect(stats.get("README.md")).toEqual({
			added: 15,
			removed: 2,
			binary: false,
		});
		expect(stats.get("logo.png")).toEqual({ binary: true });
		expect(stats.get("new.ts")).toEqual({
			added: 3,
			removed: 1,
			binary: false,
		});

		const files = withLineStats(
			parseStatus(z("1 .M N... 1 1 1 a a README.md", "? scratch.txt")).files,
			stats,
		);
		expect(summarizeChanges(files)).toEqual({
			staged: 0,
			unstaged: 1,
			untracked: 1,
			conflicts: 0,
			total: 2,
			added: 15,
			removed: 2,
		});
	});
});

describe("commits and branches", () => {
	it("reads the last commit and unpushed commits", () => {
		expect(
			parseLastCommit(
				"ff3ae98460bf\0Add UptimeRobot integration\0fabs\0" +
					"2026-12-15T09:18:16+01:00\n",
			),
		).toEqual({
			hash: "ff3ae98",
			subject: "Add UptimeRobot integration",
			author: "fabs",
			at: new Date("2026-12-15T09:18:16+01:00"),
		});
		expect(parseLastCommit("")).toBeNull();
		expect(
			parseCommits(
				"a1b2c3d\0Fix it\0" +
					"2026-12-15T10:00:00+01:00\0\ne4f5a6b\0Add it\0" +
					"2026-12-14T10:00:00+01:00\0\n",
			).map((c) => c.subject),
		).toEqual(["Fix it", "Add it"]);
	});

	it("reads branches with their tracking state", () => {
		const branches = parseBranches(
			"main\0" +
				"2026-12-15T09:18:16+01:00\0\0\nfeature/x\0" +
				"2026-12-14T09:00:00+01:00\0[ahead 2, behind 1]\0\nold\0" +
				"2026-11-01T09:00:00+01:00\0[gone]\0\n",
		);
		expect(branches.map((b) => [b.name, b.ahead, b.behind, b.gone])).toEqual([
			["main", 0, 0, false],
			["feature/x", 2, 1, false],
			["old", 0, 0, true],
		]);
	});
});

describe("parseDiff", () => {
	it("tells headers, hunks, additions and removals apart", () => {
		const lines = parseDiff(
			[
				"diff --git a/a.ts b/a.ts",
				"--- a/a.ts",
				"+++ b/a.ts",
				"@@ -1,2 +1,2 @@",
				" keep",
				"-old",
				"+new",
				"",
			].join("\n"),
		);
		expect(lines.map((l) => l.kind)).toEqual([
			"meta",
			"meta",
			"meta",
			"hunk",
			"context",
			"remove",
			"add",
		]);
	});
});

describe("authored commits", () => {
	it("reads recent and local-only commits, emails lowercased", () => {
		expect(
			parseAuthoredCommits(
				"abc\u00002026-12-07T10:00:00+01:00\u0000Me@Acme.io\u0000\ndef\u00002026-12-08T22:30:00+01:00\u0000me@acme.io\u0000\n",
			),
		).toEqual([
			{
				hash: "abc",
				at: new Date("2026-12-07T09:00:00Z"),
				email: "me@acme.io",
			},
			{
				hash: "def",
				at: new Date("2026-12-08T21:30:00Z"),
				email: "me@acme.io",
			},
		]);
		expect(
			parseLocalOnlyCommits(
				"abc\u00002026-12-07T10:00:00Z\u0000me@acme.io\u0000Fix it\u0000\n",
			),
		).toEqual([
			{
				hash: "abc",
				at: new Date("2026-12-07T10:00:00Z"),
				email: "me@acme.io",
				subject: "Fix it",
			},
		]);
	});
});

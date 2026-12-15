import { describe, expect, it } from "vitest";
import { DEFAULT_ATTENTION_RULES } from "./attention";
import {
	type Context,
	combineContexts,
	combinedIntegrationSettings,
	contextsFromPreferences,
	DEFAULT_CONTEXT_ID,
	foldersInNoContext,
	isIntegrationEnabled,
	newContext,
	setIntegrationEnabled,
	setLocalFolderShown,
} from "./context";
import type { IntegrationSetting } from "./integration";
import { DEFAULT_WAITING_RULES } from "./waiting";

describe("contextsFromPreferences", () => {
	it("builds the default context from legacy top-level values", () => {
		const rules = { ...DEFAULT_ATTENTION_RULES };
		const [ctx, ...rest] = contextsFromPreferences({
			integrationSettings: { github: { repositories: ["a/b"] } },
			attentionRules: rules,
		});
		expect(rest).toEqual([]);
		expect(ctx?.id).toBe(DEFAULT_CONTEXT_ID);
		expect(ctx?.integrationSettings).toEqual({
			github: { repositories: ["a/b"] },
		});
		expect(ctx?.attentionRules).toEqual(rules);
		expect(ctx?.waitingRules).toEqual(DEFAULT_WAITING_RULES);
		expect(ctx?.integrations).toBeNull();
	});

	it("keeps stored contexts and drops invalid or duplicate ones", () => {
		const a = newContext("A", undefined, "a");
		const b = newContext("B", undefined, "b");
		const out = contextsFromPreferences({
			contexts: [a, { nope: true }, b, { ...a, name: "dup" }],
		});
		expect(out.map((c) => c.id)).toEqual(["a", "b"]);
	});

	it("falls back to a default context on garbage", () => {
		expect(contextsFromPreferences(null).map((c) => c.id)).toEqual([
			DEFAULT_CONTEXT_ID,
		]);
	});
});

describe("newContext", () => {
	it("copies settings and rules without sharing references", () => {
		const from = newContext("Work", undefined, "w");
		from.integrationSettings = { github: { repositories: ["x/y"] } };
		from.integrations = ["github"];
		const copy = newContext("Copy", from, "c");
		expect(copy.integrationSettings).toEqual(from.integrationSettings);
		expect(copy.integrations).toEqual(["github"]);
		expect(copy.integrationSettings).not.toBe(from.integrationSettings);
	});

	it("starts with defaults and everything enabled", () => {
		const ctx = newContext("  ", undefined, "x");
		expect(ctx.name).toBe("Context");
		expect(ctx.integrations).toBeNull();
		expect(ctx.attentionRules).toEqual(DEFAULT_ATTENTION_RULES);
	});
});

describe("integration toggles", () => {
	const all = ["github", "jira", "sentry"];

	it("null means every integration", () => {
		expect(isIntegrationEnabled({ integrations: null }, "sentry")).toBe(true);
		expect(isIntegrationEnabled({ integrations: ["github"] }, "sentry")).toBe(
			false,
		);
	});

	it("turning one off creates a list, turning it back on restores null", () => {
		const ctx = newContext("P", undefined, "p");
		const off = setIntegrationEnabled(ctx, "sentry", false, all);
		expect(off.integrations).toEqual(["github", "jira"]);
		const on = setIntegrationEnabled(off, "sentry", true, all);
		expect(on.integrations).toBeNull();
	});
});

describe("all contexts", () => {
	const repos: IntegrationSetting = {
		key: "repositories",
		label: "",
		description: "",
		type: "choice-list",
		default: [],
		allWhenEmpty: true,
	};
	const calendars: IntegrationSetting = {
		key: "calendars",
		label: "",
		description: "",
		type: "choice-list",
		default: ["primary"],
	};
	const ctx = (
		id: string,
		integrations: string[] | null,
		settings: Context["integrationSettings"],
	): Context => ({
		...newContext(id, undefined, id),
		integrations,
		integrationSettings: settings,
	});

	it("uses every integration any context uses", () => {
		const a = ctx("a", ["github"], {});
		const b = ctx("b", ["jira", "github"], {});
		expect(combineContexts([a, b], a).integrations).toEqual(["github", "jira"]);
		expect(combineContexts([a, ctx("c", null, {})], a).integrations).toBeNull();
	});

	it("takes the rules of the home context", () => {
		const a = ctx("a", null, {});
		a.waitingRules = { ...a.waitingRules, relatedWindowDays: 99 };
		const all = combineContexts([ctx("b", null, {}), a], a);
		expect(all.waitingRules.relatedWindowDays).toBe(99);
	});

	it("joins lists of the contexts that use the integration", () => {
		const a = ctx("a", null, { github: { repositories: ["me/home"] } });
		const b = ctx("b", null, { github: { repositories: ["corp/app"] } });
		const off = ctx("c", ["jira"], { github: { repositories: ["x/y"] } });
		expect(combinedIntegrationSettings([a, b, off], "github", [repos])).toEqual(
			{ repositories: ["me/home", "corp/app"] },
		);
	});

	it("stays 'all' when one context follows everything", () => {
		const a = ctx("a", null, { github: { repositories: ["me/home"] } });
		const b = ctx("b", null, {});
		expect(combinedIntegrationSettings([a, b], "github", [repos])).toEqual({
			repositories: [],
		});
	});

	it("fills in defaults for contexts without a value", () => {
		const a = ctx("a", null, {
			"google-calendar": { calendars: ["team@x"] },
		});
		const b = ctx("b", null, {});
		expect(
			combinedIntegrationSettings([a, b], "google-calendar", [calendars]),
		).toEqual({ calendars: ["team@x", "primary"] });
	});
});

describe("local folders", () => {
	it("are copied to a new context, combined in All, added and removed", () => {
		const work = setLocalFolderShown(
			newContext("Work", undefined, "w"),
			"/Users/me/Work",
			true,
		);
		const copy = newContext("Copy", work, "c");
		expect(copy.localFolders).toEqual(["/Users/me/Work"]);
		expect(copy.localFolders).not.toBe(work.localFolders);

		const home = setLocalFolderShown(
			newContext("Home", undefined, "h"),
			"/Users/me/Side",
			true,
		);
		expect(combineContexts([work, home, copy], work).localFolders).toEqual([
			"/Users/me/Work",
			"/Users/me/Side",
		]);
		expect(
			setLocalFolderShown(work, "/Users/me/Work", false).localFolders,
		).toEqual([]);
		// Adding twice keeps one.
		expect(
			setLocalFolderShown(work, "/Users/me/Work", true).localFolders,
		).toEqual(["/Users/me/Work"]);
	});

	it("finds folders no context shows", () => {
		expect(
			foldersInNoContext(
				[{ localFolders: ["/a"] }, { localFolders: ["/b"] }],
				["/a", "/b", "/c"],
			),
		).toEqual(["/c"]);
	});

	it("start empty for contexts stored before they existed", () => {
		const [ctx] = contextsFromPreferences({
			contexts: [{ id: "x", name: "X", integrations: null }],
		});
		expect(ctx?.localFolders).toEqual([]);
	});
});

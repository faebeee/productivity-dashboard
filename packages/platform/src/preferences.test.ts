import { DEFAULT_ATTENTION_RULES } from "@dashboard/core/attention";
import { DEFAULT_CONTEXT_ID } from "@dashboard/core/context";
import { describe, expect, it } from "vitest";
import {
	activeContext,
	integrationSettingsFor,
	isShowingAllContexts,
	parsePreferences,
	viewedContext,
	viewedContextIds,
} from "./preferences";

describe("parsePreferences", () => {
	it("moves pre-context rules and settings into the default context", () => {
		const rules = { ...DEFAULT_ATTENTION_RULES, meetingSoonMinutes: 45 };
		const prefs = parsePreferences({
			workdayStart: "08:00",
			attentionRules: rules,
			integrationSettings: { github: { repositories: ["me/app"] } },
		});
		expect(prefs.workdayStart).toBe("08:00");
		expect(prefs.activeContextId).toBe(DEFAULT_CONTEXT_ID);
		const ctx = activeContext(prefs);
		expect(ctx.attentionRules.meetingSoonMinutes).toBe(45);
		expect(ctx.integrationSettings.github).toEqual({
			repositories: ["me/app"],
		});
	});

	it("falls back to the first context when the active one is gone", () => {
		const prefs = parsePreferences({
			contexts: [{ id: "work", name: "Work" }],
			activeContextId: "deleted",
		});
		expect(prefs.activeContextId).toBe("work");
		expect(activeContext(prefs).name).toBe("Work");
	});
});

describe("all contexts", () => {
	const backend = {
		id: "github",
		settings: [
			{
				key: "repositories",
				label: "",
				description: "",
				type: "choice-list" as const,
				default: [],
				allWhenEmpty: true,
			},
		],
	};
	const prefs = parsePreferences({
		contexts: [
			{
				id: "home",
				name: "Private",
				integrations: ["github"],
				integrationSettings: { github: { repositories: ["me/blog"] } },
			},
			{
				id: "work",
				name: "Business",
				integrations: ["github", "sentry"],
				integrationSettings: { github: { repositories: ["corp/api"] } },
			},
		],
		activeContextId: "work",
		showAllContexts: true,
	});

	it("shows every context combined, but edits the active one", () => {
		expect(isShowingAllContexts(prefs)).toBe(true);
		expect(viewedContext(prefs).integrations).toEqual(["github", "sentry"]);
		expect(viewedContextIds(prefs)).toEqual(["home", "work"]);
		expect(activeContext(prefs).id).toBe("work");
		expect(integrationSettingsFor(backend, prefs)).toEqual({
			repositories: ["me/blog", "corp/api"],
		});
	});

	it("needs at least two contexts", () => {
		const single = parsePreferences({ showAllContexts: true });
		expect(isShowingAllContexts(single)).toBe(false);
		expect(viewedContextIds(single)).toEqual(["default"]);
	});
});

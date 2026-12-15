import { z } from "zod";
import { attentionRulesSchema, DEFAULT_ATTENTION_RULES } from "./attention";
import { type IntegrationSetting, stringListSetting } from "./integration";
import { DEFAULT_WAITING_RULES, waitingRulesSchema } from "./waiting";

/**
 * A context ("Private", "Business"…) is a named profile on top of the same
 * connections: its own layout, provider settings, enabled integrations,
 * rules and Today list. Connecting a provider once serves every context.
 */
export const DEFAULT_CONTEXT_ID = "default";

/** The combined view of every context (not a stored context). */
export const ALL_CONTEXTS_ID = "all";

export const integrationSettingsSchema = z
	.record(z.string(), z.record(z.string(), z.unknown()))
	.catch({});

export const contextSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1).catch("Context"),
	/** null = every connected integration; otherwise only these. */
	integrations: z.array(z.string()).nullable().catch(null),
	/** Per integration: values of its declared `settings`, by key. */
	integrationSettings: integrationSettingsSchema,
	attentionRules: attentionRulesSchema.catch(DEFAULT_ATTENTION_RULES),
	waitingRules: waitingRulesSchema.catch(DEFAULT_WAITING_RULES),
	/** Local folders (paths) shown on the Local page and its widgets. */
	localFolders: z.array(z.string()).catch([]),
});

export type Context = z.infer<typeof contextSchema>;

/** Whether an integration is turned on in a context. */
export function isIntegrationEnabled(
	context: Pick<Context, "integrations">,
	integrationId: string,
): boolean {
	return (
		context.integrations === null ||
		context.integrations.includes(integrationId)
	);
}

/** Turns one integration on or off, keeping the others as they are. */
export function setIntegrationEnabled(
	context: Context,
	integrationId: string,
	enabled: boolean,
	/** Every integration that exists: needed when going from "all" to a list. */
	allIds: readonly string[],
): Context {
	const current = context.integrations ?? [...allIds];
	const next = enabled
		? [...new Set([...current, integrationId])]
		: current.filter((id) => id !== integrationId);
	const all = allIds.every((id) => next.includes(id));
	return { ...context, integrations: all ? null : next };
}

/** A new context; settings and rules are copied from `from` when given. */
export function newContext(
	name: string,
	from?: Context,
	id: string = crypto.randomUUID(),
): Context {
	return contextSchema.parse({
		id,
		name: name.trim() || "Context",
		integrations: from?.integrations ?? null,
		integrationSettings: structuredClone(from?.integrationSettings ?? {}),
		attentionRules: structuredClone(
			from?.attentionRules ?? DEFAULT_ATTENTION_RULES,
		),
		waitingRules: structuredClone(from?.waitingRules ?? DEFAULT_WAITING_RULES),
		localFolders: [...(from?.localFolders ?? [])],
	});
}

/** Pure: a context with a local folder added or removed. */
export function setLocalFolderShown(
	context: Context,
	folder: string,
	shown: boolean,
): Context {
	const rest = context.localFolders.filter((f) => f !== folder);
	return { ...context, localFolders: shown ? [...rest, folder] : rest };
}

/** Pure: local folders no context shows (to be adopted, or forgotten). */
export function foldersInNoContext(
	contexts: readonly Pick<Context, "localFolders">[],
	folders: readonly string[],
): string[] {
	const used = new Set(contexts.flatMap((c) => c.localFolders));
	return folders.filter((f) => !used.has(f));
}

/**
 * Pure: the contexts stored in raw preferences. Before contexts existed the
 * rules and integration settings lived at the top level; they become the
 * default context so nothing is lost.
 */
export function contextsFromPreferences(raw: unknown): Context[] {
	const obj = (raw && typeof raw === "object" ? raw : {}) as Record<
		string,
		unknown
	>;
	const stored = z.array(z.unknown()).catch([]).parse(obj.contexts);
	const contexts = stored.flatMap((c) => {
		const parsed = contextSchema.safeParse(c);
		return parsed.success ? [parsed.data] : [];
	});
	const unique = [...new Map(contexts.map((c) => [c.id, c])).values()];
	if (unique.length > 0) return unique;
	return [
		contextSchema.parse({
			id: DEFAULT_CONTEXT_ID,
			name: "Personal",
			integrations: null,
			integrationSettings: obj.integrationSettings,
			attentionRules: obj.attentionRules,
			waitingRules: obj.waitingRules,
		}),
	];
}

/**
 * Pure: the "All contexts" view. It uses every integration any context
 * uses, and the rules of `home` (the context you came from). Its integration
 * settings are merged per integration by `combinedIntegrationSettings`.
 */
export function combineContexts(
	contexts: readonly Context[],
	home: Context,
): Context {
	const integrations = contexts.some((c) => c.integrations === null)
		? null
		: [...new Set(contexts.flatMap((c) => c.integrations ?? []))];
	return {
		id: ALL_CONTEXTS_ID,
		name: "All contexts",
		integrations,
		integrationSettings: {},
		attentionRules: home.attentionRules,
		waitingRules: home.waitingRules,
		localFolders: [...new Set(contexts.flatMap((c) => c.localFolders))],
	};
}

/**
 * Pure: one integration's settings across the contexts that use it. Lists
 * are joined (repos of Private + repos of Business); a choice list where
 * "nothing selected means all" stays "all" if any context follows all.
 */
export function combinedIntegrationSettings(
	contexts: readonly Context[],
	integrationId: string,
	settings: readonly IntegrationSetting[],
): Record<string, unknown> {
	const using = contexts.filter((c) => isIntegrationEnabled(c, integrationId));
	return Object.fromEntries(
		settings.map((setting) => {
			const values = using.map((c) =>
				stringListSetting(c.integrationSettings[integrationId], setting),
			);
			if (values.length === 0) return [setting.key, setting.default];
			const followsAll =
				setting.type === "choice-list" &&
				setting.allWhenEmpty &&
				values.some((v) => v.length === 0);
			return [setting.key, followsAll ? [] : [...new Set(values.flat())]];
		}),
	);
}

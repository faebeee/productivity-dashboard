import {
	ALL_CONTEXTS_ID,
	type Context,
	combineContexts,
	combinedIntegrationSettings,
	contextSchema,
	contextsFromPreferences,
	DEFAULT_CONTEXT_ID,
	newContext,
} from "@dashboard/core/context";
import type { IntegrationBackend } from "@dashboard/core/integration";
import { z } from "zod";

/**
 * Per-device app preferences. Settings that belong to the OS (launch at
 * login) are read from the OS instead and don't live here.
 */
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const preferencesSchema = z.object({
	/** Desktop notifications for urgent items. */
	notifications: z.boolean().default(true),
	/** Your workday ("HH:MM", local): free time, snoozes, morning briefing. */
	workdayStart: timeOfDay.default("09:00"),
	workdayEnd: timeOfDay.default("18:00"),
	/** One notification at the start of the workday summarising it. */
	morningBriefing: z.boolean().default(true),
	/** A reminder at the end of the workday to wrap it up. */
	eveningWrapUp: z.boolean().catch(true),
	/**
	 * Digest: what changed in your tools that isn't urgent, as one
	 * notification at these times ("HH:MM", local, sorted).
	 */
	digest: z
		.object({
			enabled: z.boolean().catch(true),
			times: z.array(timeOfDay).max(6).catch(["12:00", "16:00"]),
		})
		.catch({ enabled: true, times: ["12:00", "16:00"] }),
	/**
	 * Weekly report: saved every Friday at this time ("HH:MM", local) under
	 * Reports, and never changed afterwards.
	 */
	weeklyReport: z
		.object({
			enabled: z.boolean().catch(true),
			time: timeOfDay.catch("16:00"),
		})
		.catch({ enabled: true, time: "16:00" }),
	/** System-wide quick capture shortcut (QUICK_CAPTURE_SHORTCUT). */
	quickCaptureShortcut: z.boolean().default(true),
	/** AI summary: the chosen LLM provider (null = off) and a model per provider. */
	llm: z
		.object({
			provider: z.string().nullable().catch(null),
			models: z.record(z.string(), z.string()).catch({}),
		})
		.catch({ provider: null, models: {} }),
	/**
	 * Contexts ("Private", "Business"…): each has its own rules, integration
	 * settings and enabled integrations. Never empty (see read()).
	 */
	contexts: z.array(contextSchema),
	/**
	 * The context you work in (what settings edit, where new Today items go);
	 * falls back to the first one.
	 */
	activeContextId: z.string().catch(DEFAULT_CONTEXT_ID),
	/** Show every context combined (see viewedContext). */
	showAllContexts: z.boolean().catch(false),
});

export type Preferences = z.infer<typeof preferencesSchema>;

const STORAGE_KEY = "preferences";
const listeners = new Set<() => void>();
let cached: Preferences | undefined;

function read(): Preferences {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return parse(raw ? JSON.parse(raw) : {});
	} catch {
		// storage unavailable or corrupt: defaults
	}
	return parse({});
}

/** Pure: stored JSON → preferences, moving pre-context values into one. */
export function parsePreferences(raw: unknown): Preferences {
	return parse(raw);
}

function parse(raw: unknown): Preferences {
	const obj = raw && typeof raw === "object" ? raw : {};
	const contexts = contextsFromPreferences(obj);
	const parsed = preferencesSchema.safeParse({ ...obj, contexts });
	const prefs = parsed.success
		? parsed.data
		: preferencesSchema.parse({ contexts });
	return contexts.some((c) => c.id === prefs.activeContextId)
		? prefs
		: { ...prefs, activeContextId: contexts[0]?.id ?? DEFAULT_CONTEXT_ID };
}

export const preferences = {
	/** Stable snapshot (safe for useSyncExternalStore). */
	get(): Preferences {
		cached ??= read();
		return cached;
	},

	set<K extends keyof Preferences>(key: K, value: Preferences[K]): void {
		cached = { ...preferences.get(), [key]: value };
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
		} catch {
			// keep the in-memory value
		}
		for (const listener of listeners) listener();
	},

	subscribe(listener: () => void): () => void {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},
};

/** "09:30" → 570 (minutes after midnight). */
export function minutesOfDay(time: string): number {
	const [h = "0", m = "0"] = time.split(":");
	return Number(h) * 60 + Number(m);
}

/** Global "add to Today" shortcut: ⌃⌥Space (Ctrl+Alt+Space elsewhere). */
export const QUICK_CAPTURE_SHORTCUT = "Control+Alt+Space";

/**
 * The context you work in: settings and rules pages edit it, new Today items
 * go to it. While "All contexts" shows, it's the one you came from.
 */
export function activeContext(prefs: Preferences = preferences.get()): Context {
	return (
		prefs.contexts.find((c) => c.id === prefs.activeContextId) ??
		// parse() guarantees at least one context.
		(prefs.contexts[0] as Context)
	);
}

/** Whether the combined view of every context is showing. */
export function isShowingAllContexts(
	prefs: Preferences = preferences.get(),
): boolean {
	return prefs.showAllContexts && prefs.contexts.length > 1;
}

/**
 * What the app shows: the active context, or every context combined (its
 * id is ALL_CONTEXTS_ID). Data, layout and enabled integrations come from it.
 */
export function viewedContext(prefs: Preferences = preferences.get()): Context {
	const home = activeContext(prefs);
	return isShowingAllContexts(prefs)
		? combineContexts(prefs.contexts, home)
		: home;
}

/** The stored contexts whose data is showing (all of them, or the active one). */
export function viewedContextIds(
	prefs: Preferences = preferences.get(),
): string[] {
	return isShowingAllContexts(prefs)
		? prefs.contexts.map((c) => c.id)
		: [activeContext(prefs).id];
}

/** Changes a context (the active one when no id is given). */
export function updateContext(
	patch: Partial<Omit<Context, "id">> | ((context: Context) => Context),
	id: string = activeContext().id,
): void {
	preferences.set(
		"contexts",
		preferences
			.get()
			.contexts.map((c) =>
				c.id === id
					? typeof patch === "function"
						? patch(c)
						: { ...c, ...patch }
					: c,
			),
	);
}

/** Shows a context, or every context combined for ALL_CONTEXTS_ID. */
export function setActiveContext(id: string): void {
	const prefs = preferences.get();
	if (id === ALL_CONTEXTS_ID) {
		if (prefs.contexts.length > 1) preferences.set("showAllContexts", true);
		return;
	}
	if (!prefs.contexts.some((c) => c.id === id)) return;
	if (prefs.showAllContexts) preferences.set("showAllContexts", false);
	preferences.set("activeContextId", id);
}

/** Adds a context (settings copied from `copyFrom`) and returns it. */
export function addContext(name: string, copyFrom?: string): Context {
	const prefs = preferences.get();
	const from = prefs.contexts.find((c) => c.id === copyFrom);
	const context = newContext(name, from);
	preferences.set("contexts", [...prefs.contexts, context]);
	return context;
}

/** Removes a context; the last one stays. Returns false if it was kept. */
export function removeContext(id: string): boolean {
	const prefs = preferences.get();
	const rest = prefs.contexts.filter((c) => c.id !== id);
	if (rest.length === 0 || rest.length === prefs.contexts.length) return false;
	preferences.set("contexts", rest);
	if (prefs.activeContextId === id) {
		preferences.set("activeContextId", (rest[0] as Context).id);
	}
	return true;
}

/**
 * A localStorage key of the viewed context (Daily review notes, filter…).
 * The default context keeps the plain key, so existing values stay.
 */
export function contextStorageKey(key: string): string {
	const id = viewedContext().id;
	return id === DEFAULT_CONTEXT_ID ? key : `${key}@${id}`;
}

/**
 * Resolved values of an integration's declared settings (defaults filled in)
 * for what the app shows: merged across contexts in "All contexts".
 */
export function integrationSettingsFor(
	backend: Pick<IntegrationBackend, "id" | "settings">,
	prefs: Preferences = preferences.get(),
): Record<string, unknown> {
	return isShowingAllContexts(prefs)
		? combinedIntegrationSettings(
				prefs.contexts,
				backend.id,
				backend.settings ?? [],
			)
		: contextIntegrationSettings(backend, activeContext(prefs));
}

/** One context's values of an integration's settings (what you edit). */
export function contextIntegrationSettings(
	backend: Pick<IntegrationBackend, "id" | "settings">,
	context: Context,
): Record<string, unknown> {
	const stored = context.integrationSettings[backend.id] ?? {};
	return Object.fromEntries(
		(backend.settings ?? []).map((setting) => [
			setting.key,
			stored[setting.key] ?? setting.default,
		]),
	);
}

/** Stores one integration setting in the active context. */
export function setIntegrationSetting(
	integrationId: string,
	key: string,
	value: string[],
): void {
	updateContext((c) => ({
		...c,
		integrationSettings: {
			...c.integrationSettings,
			[integrationId]: {
				...(c.integrationSettings[integrationId] ?? {}),
				[key]: value,
			},
		},
	}));
}

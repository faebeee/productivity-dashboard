import { contextStorageKey } from "@dashboard/platform/preferences";
import { getServices } from "@dashboard/platform/services";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Small "last done" marks (wrap-up finished, last digest, reminders sent),
 * stored in the database (`marks`) and held in memory, so reads stay
 * synchronous. Per context unless `global`. Until they're loaded, reads
 * return null and `marksReady()` is false: callers that act on a missing
 * mark (notifications) wait for it.
 */
const listeners = new Set<() => void>();
let cache: Map<string, string> | null = null;
let loading: Promise<void> | null = null;

/** Keys of versions that kept marks in localStorage (moved over once). */
const LEGACY_PREFIXES = [
	"wrapup.",
	"digest.",
	"timebox.",
	"briefing.lastDay",
	"attention.notified",
];

/** Pure: the localStorage entries that are marks of older versions. */
export function legacyMarks(
	entries: readonly (readonly [string, string])[],
): [string, string][] {
	return entries
		.filter(([key]) => LEGACY_PREFIXES.some((prefix) => key.startsWith(prefix)))
		.map(([key, value]) => [key, value]);
}

function emit() {
	for (const listener of listeners) listener();
}

function localEntries(): [string, string][] {
	try {
		return Array.from({ length: localStorage.length }, (_, i) => {
			const key = localStorage.key(i) ?? "";
			return [key, localStorage.getItem(key) ?? ""] as [string, string];
		});
	} catch {
		return [];
	}
}

/** Loads the marks once; moves those of older versions out of localStorage. */
export function loadMarks(): Promise<void> {
	loading ??= (async () => {
		const repo = (await getServices()).marks;
		const stored = new Map(Object.entries(await repo.list()));
		for (const [key, value] of legacyMarks(localEntries())) {
			if (!stored.has(key)) {
				await repo.set(key, value);
				stored.set(key, value);
			}
			try {
				localStorage.removeItem(key);
			} catch {
				// harmless: the database copy wins
			}
		}
		// Writes made while loading win over what was stored.
		cache = new Map([...stored, ...(cache ?? [])]);
		emit();
	})().catch((cause) => {
		loading = null;
		console.error("Could not load marks", cause);
	});
	return loading;
}

export const marksReady = () => cache !== null;

const storageKey = (key: string, global?: boolean) =>
	global ? key : contextStorageKey(key);

export function readMark(
	key: string,
	{ global }: { global?: boolean } = {},
): string | null {
	return cache?.get(storageKey(key, global)) ?? null;
}

export function writeMark(
	key: string,
	value: string,
	{ global }: { global?: boolean } = {},
): void {
	const k = storageKey(key, global);
	cache ??= new Map();
	cache.set(k, value);
	emit();
	void getServices()
		.then((services) => services.marks.set(k, value))
		.catch((cause) => console.error("Could not save a mark", cause));
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** A mark, re-rendering when it changes; loads the marks if needed. */
export function useMark(key: string): string | null {
	useEffect(() => void loadMarks(), []);
	return useSyncExternalStore(subscribe, () => readMark(key));
}

/** Whether the marks are loaded (before that, every mark reads as unset). */
export function useMarksReady(): boolean {
	useEffect(() => void loadMarks(), []);
	return useSyncExternalStore(subscribe, marksReady);
}

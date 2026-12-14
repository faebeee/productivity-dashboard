import { contextStorageKey } from "@dashboard/platform/preferences";
import { useSyncExternalStore } from "react";

/**
 * Small "last done" marks on this device (wrap-up finished, last digest),
 * per context. Subscribable so pages and the desktop sync stay in step.
 */
const listeners = new Set<() => void>();

export function readMark(key: string): string | null {
	try {
		return localStorage.getItem(contextStorageKey(key));
	} catch {
		return null;
	}
}

export function writeMark(key: string, value: string): void {
	try {
		localStorage.setItem(contextStorageKey(key), value);
	} catch {
		// kept for this session only
	}
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function useMark(key: string): string | null {
	return useSyncExternalStore(subscribe, () => readMark(key));
}

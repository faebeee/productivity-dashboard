import type { AppUpdates } from "@dashboard/platform/host";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";

/**
 * Updates from the project's GitHub releases (tauri.conf.json
 * plugins.updater): each is checked against the public key there before
 * it's installed.
 */
export function createTauriUpdates(): AppUpdates {
	let found: Update | null = null;

	return {
		async check() {
			const update = await check();
			if (found && found !== update) void found.close();
			found = update;
			if (!update) return null;
			return {
				version: update.version,
				notes: update.body?.trim() || null,
				date: update.date ? parseDate(update.date) : null,
			};
		},

		async install(onProgress) {
			if (!found) throw new Error("No update to install: check first.");
			let total: number | null = null;
			let received = 0;
			await found.downloadAndInstall((event) => {
				if (event.event === "Started") {
					total = event.data.contentLength ?? null;
					onProgress?.(total ? 0 : null);
				} else if (event.event === "Progress") {
					received += event.data.chunkLength;
					onProgress?.(total ? Math.min(1, received / total) : null);
				} else {
					onProgress?.(1);
				}
			});
			await relaunch();
		},
	};
}

/** RFC 3339, from the release's latest.json. */
function parseDate(text: string): Date | null {
	const date = new Date(text);
	return Number.isNaN(date.getTime()) ? null : date;
}

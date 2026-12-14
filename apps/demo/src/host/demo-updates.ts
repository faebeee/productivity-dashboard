import type { AppUpdates } from "@dashboard/platform/host";

const INSTALLED = "demo-update-installed";

/**
 * A pretend update: found until "installed", which shows a progress bar and
 * reloads the page (the desktop app restarts). `?reset` brings it back.
 */
export function createDemoUpdates(): AppUpdates {
	return {
		async check() {
			await new Promise((resolve) => setTimeout(resolve, 200));
			if (localStorage.getItem(INSTALLED)) return null;
			return {
				version: "9.9.0",
				notes:
					"- Demo release notes, from the GitHub release.\n- Restart and update downloads it, checks its signature and restarts the app.",
				date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
			};
		},
		async install(onProgress) {
			for (let step = 0; step <= 10; step++) {
				onProgress?.(step / 10);
				await new Promise((resolve) => setTimeout(resolve, 60));
			}
			localStorage.setItem(INSTALLED, "1");
			window.location.reload();
		},
	};
}

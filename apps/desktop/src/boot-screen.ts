import type { AppRouter } from "@dashboard/app/router";

/** Keep the boot animation up at least this long, so it never just flickers. */
const MIN_VISIBLE_MS = 900;
/** Never hold the app hostage: dismiss even if the first route never resolves. */
const MAX_WAIT_MS = 8000;
/** Matches the fade-out transition in index.html. */
const FADE_MS = 360;

/**
 * Fades out the boot screen (index.html) once the router has resolved
 * its first route and the minimum display time has passed.
 */
export function dismissBootScreenWhenReady(router: AppRouter) {
	const element = document.getElementById("boot-screen");
	if (!element) return;

	const shownAt = performance.now();
	let dismissed = false;

	const dismiss = () => {
		if (dismissed) return;
		dismissed = true;
		unsubscribe();
		clearTimeout(fallback);
		const wait = Math.max(0, MIN_VISIBLE_MS - (performance.now() - shownAt));
		setTimeout(() => {
			// Let the first page paint underneath before fading.
			requestAnimationFrame(() => {
				element.classList.add("boot-done");
				element.setAttribute("aria-hidden", "true");
				setTimeout(() => element.remove(), FADE_MS + 50);
			});
		}, wait);
	};

	const unsubscribe = router.subscribe("onResolved", dismiss);
	const fallback = setTimeout(dismiss, MAX_WAIT_MS);
}

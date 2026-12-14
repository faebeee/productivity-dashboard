import { open, test } from "./fixtures";

/**
 * Screenshots of every page into screens/, for looking at changes:
 * `SCREENS=1 npm run e2e -- screens`. Skipped otherwise.
 */
const PAGES = [
	"/today",
	"/live",
	"/review",
	"/review/week",
	"/urgent",
	"/waiting",
	"/digest",
	"/dashboard",
	"/trends",
	"/ai-usage",
	"/wrap-up",
	"/settings/integrations",
	"/settings/preferences",
];

for (const theme of ["light", "dark"] as const)
	for (const path of PAGES)
		test(`screen ${theme} ${path}`, async ({ page }) => {
			test.skip(!process.env.SCREENS, "set SCREENS=1");
			await page.emulateMedia({ colorScheme: theme });
			await open(page, path);
			await page.waitForTimeout(2000);
			const name = path.slice(1).replaceAll("/", "-");
			await page.screenshot({
				path: `screens/${theme}/${name}.png`,
				fullPage: true,
			});
		});

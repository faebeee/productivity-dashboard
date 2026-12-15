/**
 * Screenshots of the app for the landing page, from the browser demo with
 * sample data: `npm run screens -w @dashboard/landing`. Builds the demo,
 * serves it, captures each page in light and dark at 2x, and writes WebP
 * files to public/screens/<mode>/<name>.webp. Needs Playwright's Chromium
 * (`npx playwright install chromium`) and `cwebp` (brew install webp).
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const out = join(here, "../public/screens");
const tmp = join(here, "../.screens-tmp");
const PORT = 3301;
/**
 * A fixed Wednesday afternoon: the sample data is relative to "now", so the
 * pictures come out the same on every run, with a few days of the week done.
 */
const CLOCK = new Date("2026-12-09T15:40:00+01:00");
const BASE = `http://127.0.0.1:${PORT}`;

/** name → page, plus an optional step before the capture. */
const SHOTS = [
	{ name: "today", path: "/today" },
	{ name: "urgent", path: "/urgent" },
	{ name: "review", path: "/review" },
	{ name: "live", path: "/live" },
	{ name: "waiting", path: "/waiting" },
	{ name: "wrap-up", path: "/wrap-up" },
	{ name: "weekly-review", path: "/review/week" },
	{ name: "trends", path: "/trends" },
	{ name: "ai-usage", path: "/ai-usage" },
	{
		name: "palette",
		path: "/today",
		async before(page) {
			await page.keyboard.press("ControlOrMeta+k");
			await page.getByPlaceholder(/Search, run/).fill("snooze");
			await page.waitForTimeout(400);
		},
	},
];

execFileSync("npm", ["run", "demo:build", "-w", "@dashboard/demo"], {
	cwd: root,
	stdio: "inherit",
});
const server = spawn(
	"npx",
	["vite", "preview", "--port", String(PORT), "--strictPort"],
	{ cwd: join(root, "apps/demo"), stdio: "ignore" },
);

try {
	await waitFor(BASE);
	rmSync(out, { recursive: true, force: true });
	const browser = await chromium.launch();
	for (const mode of ["light", "dark"]) {
		mkdirSync(join(out, mode), { recursive: true });
		mkdirSync(join(tmp, mode), { recursive: true });
		for (const shot of SHOTS) {
			const page = await browser.newPage({
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 2,
				colorScheme: mode,
				locale: "en-GB",
				timezoneId: "Europe/Berlin",
			});
			await page.clock.install({ time: CLOCK });
			// The demo's pretend update stays out of the pictures.
			await page.addInitScript(() =>
				localStorage.setItem("demo-update-installed", "1"),
			);
			await page.goto(`${BASE}${shot.path}`);
			await page.locator("html[data-demo-ready]").waitFor({ state: "attached" });
			await page.addStyleTag({
				content: '[aria-label="Demo notifications"]{display:none!important}',
			});
			await page.waitForTimeout(1500);
			await shot.before?.(page);
			const png = join(tmp, mode, `${shot.name}.png`);
			await page.screenshot({ path: png });
			execFileSync("cwebp", ["-quiet", "-q", "84", "-resize", "2400", "0", png, "-o", join(out, mode, `${shot.name}.webp`)]);
			await page.close();
			console.log(`${mode}/${shot.name}`);
		}
	}
	await browser.close();
} finally {
	server.kill();
	rmSync(tmp, { recursive: true, force: true });
}

async function waitFor(url) {
	for (let i = 0; i < 60; i++) {
		try {
			if ((await fetch(url)).ok) return;
		} catch {}
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	throw new Error(`The demo didn't start on ${url}`);
}

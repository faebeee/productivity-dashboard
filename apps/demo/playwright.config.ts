import { defineConfig, devices } from "@playwright/test";

/** End-to-end tests against the demo app (fixtures, in-memory database). */
export default defineConfig({
	testDir: "e2e",
	outputDir: "test-results",
	fullyParallel: true,
	reporter: process.env.CI ? "github" : "list",
	use: {
		baseURL: "http://127.0.0.1:3300",
		viewport: { width: 1440, height: 900 },
		trace: "retain-on-failure",
	},
	projects: [
		{
			name: "chromium",
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 1440, height: 900 },
			},
		},
	],
	webServer: {
		command: "npm run demo",
		url: "http://127.0.0.1:3300",
		reuseExistingServer: !process.env.CI,
		timeout: 60_000,
	},
});

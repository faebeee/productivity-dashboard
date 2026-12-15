import { expect, open, test } from "./fixtures";

const PAGES: [path: string, heading: string][] = [
	["/today", "Good"],
	["/live", "Live"],
	["/review", "Daily review"],
	["/review/week", "Weekly review"],
	["/reports", "Reports"],
	["/urgent", "Urgent"],
	["/waiting", "Waiting"],
	["/digest", "Digest"],
	["/dashboard", "Dashboard"],
	["/trends", "Trends"],
	["/ai-usage", "AI usage"],
	["/local", "Local"],
	["/wrap-up", "Wrap up"],
	["/settings/integrations", "Integrations"],
	["/settings/preferences/ai", "Preferences"],
	["/apps/github", "GitHub"],
	["/apps/google-calendar", "Google Calendar"],
	["/apps/uptimerobot", "UptimeRobot"],
];

for (const [path, heading] of PAGES)
	test(`${path} renders without errors`, async ({ page, errors }) => {
		await open(page, path);
		await expect(
			page.getByRole("heading", { level: 1, name: new RegExp(heading) }),
		).toBeVisible();
		// Let lazy code and the first queries settle before errors are checked.
		await page.waitForTimeout(1500);
		void errors;
	});

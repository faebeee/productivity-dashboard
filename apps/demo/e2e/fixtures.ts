import { test as base, expect, type Page } from "@playwright/test";

/** Console errors the demo expects: widgets that call APIs it has no fixtures for. */
const EXPECTED = [/No demo data for this request/];

/**
 * Every test gets a fresh demo (new browser context = empty localStorage,
 * new in-memory database) and fails on page errors and unexpected console
 * errors, e.g. React warnings.
 */
export const test = base.extend<{ errors: string[] }>({
	errors: async ({ page }, use) => {
		const errors: string[] = [];
		page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
		page.on("console", (m) => {
			if (m.type() === "error" && !EXPECTED.some((p) => p.test(m.text())))
				errors.push(`console: ${m.text()}`);
		});
		await use(errors);
		expect(errors, "page and console errors").toEqual([]);
	},
});

export { expect };

/** Opens a page of the demo once its data is seeded. */
export async function open(page: Page, path: string) {
	await page.goto(path);
	await expect(page.locator("html[data-demo-ready]")).toBeAttached();
	// Rendered, with its keyboard shortcuts in place.
	await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
}

/** The demo's notification panel, opened. */
export async function notifications(page: Page) {
	await page.getByRole("button", { name: /^Demo · \d+ notification/ }).click();
	return page.getByTestId("demo-notification");
}

/** The number on the Urgent link in the sidebar. */
export async function urgentCount(page: Page): Promise<number> {
	const link = page.getByRole("link", { name: /^Urgent/ });
	await expect(link).toHaveText(/\d+/);
	return Number((await link.innerText()).replace(/\D/g, ""));
}

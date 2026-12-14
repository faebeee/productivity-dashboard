import { expect, open, test } from "./fixtures";

/** Code loaded on first use (see lazyComponent): it must still arrive and work. */

test("⌘K: a page's name and Enter opens the page", async ({ page, errors }) => {
	await open(page, "/today");
	await page.keyboard.press("ControlOrMeta+k");
	const search = page.getByPlaceholder(/Search, run/);
	await search.fill("trends");
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\/trends$/);
	void errors;
});

test("⌘K: text that matches nothing and Enter adds a note to Today", async ({
	page,
	errors,
}) => {
	await open(page, "/today");
	await page.keyboard.press("ControlOrMeta+k");
	await page
		.getByPlaceholder(/Search, run/)
		.fill("Call the dentist @16:30 15m");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("dialog")).toBeHidden();
	await expect(page.getByText("Call the dentist").first()).toBeVisible();
	void errors;
});

test("the search button opens the palette too", async ({ page, errors }) => {
	await open(page, "/today");
	await page
		.getByRole("button", { name: /Search/ })
		.first()
		.click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toBeHidden();
	void errors;
});

test("an integration's own page loads", async ({ page, errors }) => {
	await open(page, "/apps/github");
	await expect(
		page.getByRole("heading", { level: 1, name: "GitHub" }),
	).toBeVisible();
	void errors;
});

test("settings pages load their sections", async ({ page, errors }) => {
	await open(page, "/settings/preferences");
	await expect(
		page.getByRole("heading", { name: "Preferences", level: 1 }),
	).toBeVisible();
	await open(page, "/settings/integrations");
	await expect(page.getByText("GitHub").first()).toBeVisible();
	void errors;
});

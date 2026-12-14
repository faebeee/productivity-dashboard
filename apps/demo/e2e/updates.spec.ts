import { expect, open, test } from "./fixtures";

test("an available update is offered and installs", async ({
	page,
	errors,
}) => {
	await open(page, "/today");
	const notice = page.getByRole("button", { name: /Update to 9\.9\.0/ });
	await expect(notice).toBeVisible();
	await notice.click();

	const dialog = page.getByRole("dialog");
	await expect(dialog.getByText("Version 9.9.0 is available")).toBeVisible();
	await expect(
		dialog.getByRole("region", { name: "What's new" }),
	).toContainText("Demo release notes");
	await dialog.getByRole("button", { name: "Restart and update" }).click();

	// The demo "restarts" by reloading: afterwards it's the newest version.
	await page.waitForEvent("load");
	await expect(page.locator("html[data-demo-ready]")).toBeAttached();
	await expect(notice).toBeHidden();
	await open(page, "/settings/preferences");
	await page.getByRole("button", { name: "Check now" }).click();
	await expect(page.getByText("This is the newest version.")).toBeVisible();
	void errors;
});

test("Preferences shows the update too", async ({ page, errors }) => {
	await open(page, "/settings/preferences");
	await expect(page.getByText("Version 9.9.0 is available.")).toBeVisible();
	await page.getByRole("button", { name: "See what's new" }).click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await page.getByRole("button", { name: "Later" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
	void errors;
});

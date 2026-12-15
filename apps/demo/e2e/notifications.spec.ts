import { expect, notifications, open, test, urgentCount } from "./fixtures";

test("an urgent notification's Done button clears the item without opening a page", async ({
	page,
	errors,
}) => {
	await open(page, "/today");
	const list = await notifications(page);
	const urgent = list.filter({
		hasText: "Retry failed checkout payments once",
	});
	await expect(urgent).toBeVisible();
	const before = await urgentCount(page);

	await urgent.getByRole("button", { name: "Done" }).click();

	await expect.poll(() => urgentCount(page)).toBe(before - 1);
	await expect(page).toHaveURL(/\/today$/);
	void errors;
});

test("Snooze 1 hour hides the item from Urgent", async ({ page, errors }) => {
	await open(page, "/urgent");
	const list = await notifications(page);
	await list
		.filter({ hasText: "Retry failed checkout payments once" })
		.getByRole("button", { name: "Snooze 1 hour" })
		.click();
	await expect(
		page.getByRole("main").getByText("Retry failed checkout payments once"),
	).toHaveCount(0);
	void errors;
});

test("clicking a notification opens its page", async ({ page, errors }) => {
	// "Your day" is only sent during work hours: run at 10:00 today.
	const morning = new Date();
	morning.setHours(10, 0, 0, 0);
	await page.clock.install({ time: morning });
	await open(page, "/trends");
	const list = await notifications(page);
	await list
		.filter({ hasText: "Your day" })
		.getByRole("button", { name: /Your day/ })
		.click();
	await expect(page).toHaveURL(/\/today$/);
	void errors;
});

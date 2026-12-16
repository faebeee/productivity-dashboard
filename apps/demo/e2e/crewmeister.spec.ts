import { expect, open, test } from "./fixtures";

test("the Crewmeister page shows the week day by day and browses back", async ({
	page,
	errors,
}) => {
	await open(page, "/apps/crewmeister");
	const week = page.getByRole("region", { name: /Day by day · This week/ });
	await expect(week).toBeVisible({ timeout: 15_000 });
	await expect(week.getByRole("rowheader", { name: "Total" })).toBeVisible();
	await expect(week.getByRole("button", { name: "Next week" })).toBeDisabled();

	await week.getByRole("button", { name: "Previous week" }).click();
	const last = page.getByRole("region", { name: /Day by day · Last week/ });
	await expect(last).toBeVisible();
	await last.getByRole("button", { name: "Previous week" }).click();
	// Two weeks ago, Wednesday was a vacation day.
	const earlier = page.getByRole("region", { name: /Day by day · Week of/ });
	await expect(earlier.getByText("Vacation")).toBeVisible();
	await earlier.getByRole("button", { name: "This week" }).click();
	await expect(week).toBeVisible();
	void errors;
});

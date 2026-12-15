import { expect, open, test } from "./fixtures";

test("the last week's report is saved on its own and opens read-only", async ({
	page,
	errors,
}) => {
	// Any time of the week, a report is due (this week's from Friday
	// afternoon on, last week's before): the app saves it in the background.
	await open(page, "/reports");
	const report = page.getByRole("link", { name: /Week of/ }).first();
	await expect(report).toBeVisible({ timeout: 15_000 });
	await report.click();
	await expect(
		page.getByRole("heading", { level: 1, name: /Week of/ }),
	).toBeVisible();
	await expect(page.getByText("Saved reports stay as they were")).toBeVisible();
	await expect(page.getByRole("region", { name: "Report" })).toContainText(
		"Week of",
	);
	void errors;
});

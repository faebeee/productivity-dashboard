import { expect, open, test } from "./fixtures";

test("a note with @time and a length becomes a time box in Your day", async ({
	page,
	errors,
}) => {
	await open(page, "/today");
	const input = page.getByPlaceholder(/Add a task or note/);
	await input.fill("Write the release notes @17:00 30m");
	await input.press("Enter");
	await expect(page.getByText("Write the release notes").first()).toBeVisible();
	await expect(
		page.getByText(/05:00\s*PM\s*–\s*05:30\s*PM|17:00\s*–\s*17:30/).first(),
	).toBeVisible();
	void errors;
});

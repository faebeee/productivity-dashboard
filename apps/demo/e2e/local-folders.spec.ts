import { expect, open, test } from "./fixtures";

test("local repositories show branch, sync state, changes and a diff", async ({
	page,
	errors,
}) => {
	await open(page, "/local");
	const web = page.getByRole("region", { name: "web", exact: true });
	await expect(web).toContainText("feature/invoice-export");
	await expect(web).toContainText("4 files");
	await expect(web).toContainText("+65");

	await web.getByRole("button", { name: /web/ }).first().click();
	await expect(web).toContainText("Staged (1)");
	await expect(web).toContainText("Untracked (1)");
	await expect(web).toContainText("Handle partial captures in refunds");
	await web
		.getByRole("button", { name: /export\.ts/ })
		.first()
		.click();
	await expect(web).toContainText("+import { toCsv }");

	// Only what needs you: the clean, pushed repository goes away.
	await page.getByRole("button", { name: "Uncommitted or unpushed" }).click();
	await expect(page.getByRole("region", { name: "design-tokens" })).toHaveCount(
		0,
	);
	await expect(page.getByRole("region", { name: "infra" })).toBeVisible();
	void errors;
});

test("each context shows only its own folders", async ({ page, errors }) => {
	// Two contexts: the demo folder belongs to Personal.
	await page.addInitScript(() => {
		localStorage.setItem(
			"preferences",
			JSON.stringify({
				contexts: [
					{
						id: "default",
						name: "Personal",
						integrations: null,
						localFolders: ["/Users/demo/Work"],
					},
					{ id: "biz", name: "Business", integrations: null, localFolders: [] },
				],
				activeContextId: "biz",
			}),
		);
	});
	await open(page, "/local");
	await expect(page.getByText("No folders in Business yet")).toBeVisible();
	await expect(page.getByText("/Users/demo/Work")).toHaveCount(0);
	await expect(
		page.getByRole("region", { name: "web", exact: true }),
	).toHaveCount(0);

	// Personal has it.
	await page.keyboard.press("Control+1");
	await expect(
		page.getByRole("region", { name: "web", exact: true }),
	).toBeVisible();
	void errors;
});

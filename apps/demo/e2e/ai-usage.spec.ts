import { expect, open, test } from "./fixtures";

test("shows every connected account with its periods", async ({
	page,
	errors,
}) => {
	await open(page, "/ai-usage");
	for (const name of [
		"Acme (Claude Console)",
		"Ollama Cloud",
		"Copilot (personal)",
	])
		await expect(page.getByRole("region", { name })).toBeVisible();
	const claude = page.getByRole("region", { name: "Acme (Claude Console)" });
	await expect(
		claude.getByRole("term").filter({ hasText: "Last 30 days" }),
	).toBeVisible();
	await expect(claude.getByText("claude-opus-5-5")).toBeVisible();
	await expect(
		page
			.getByRole("region", { name: "Ollama Cloud" })
			.getByText("Included credits"),
	).toBeVisible();
	void errors;
});

test("connects a second account of the same provider", async ({
	page,
	errors,
}) => {
	await open(page, "/ai-usage");
	await page.getByRole("button", { name: "Connect account" }).first().click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("button", { name: /^Ollama Cloud/ }).click();
	await dialog.getByLabel("Name").fill("Ollama (team)");
	await dialog.getByLabel("API key").fill("demo-key");
	await dialog.getByRole("button", { name: "Connect" }).click();
	await expect(dialog).toBeHidden();
	await expect(
		page
			.getByRole("region", { name: "Ollama (team)" })
			.getByText("Last 7 days"),
	).toBeVisible();
	void errors;
});

test("refuses a regular Claude API key", async ({ page, errors }) => {
	await open(page, "/ai-usage");
	await page.getByRole("button", { name: "Connect account" }).first().click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Admin API key").fill("sk-ant-api03-not-admin");
	await dialog.getByRole("button", { name: "Connect" }).click();
	await expect(dialog.getByRole("alert")).toContainText(
		"isn't an Admin API key",
	);
	void errors;
});

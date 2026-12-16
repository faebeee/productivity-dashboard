import { expect, open, test } from "./fixtures";

const section = (page: import("@playwright/test").Page, name: string) =>
	page.getByRole("group", { name: "Section" }).getByRole("button", { name });

test("Trends shows calendar, pull request, delivery and rhythm sections", async ({
	page,
	errors,
}) => {
	await open(page, "/trends");

	await section(page, "Calendar").click();
	await expect(
		page.getByRole("table", { name: /Meeting minutes per weekday/ }),
	).toBeVisible();
	await expect(
		page.getByRole("region", { name: "Standing meetings" }),
	).toBeVisible();

	await section(page, "Pull requests").click();
	await expect(page.getByText("Opened → merged").first()).toBeVisible();
	await expect(
		page.getByRole("list", { name: "Reviewers of your pull requests" }),
	).toBeVisible({
		timeout: 15_000,
	});
	await expect(
		page.getByRole("img", { name: /Lines changed against hours/ }),
	).toBeVisible();

	await section(page, "Delivery").click();
	await expect(
		page.getByRole("region", { name: "Production deploys" }),
	).toBeVisible({
		timeout: 15_000,
	});
	await expect(page.getByRole("region", { name: "Downtime" })).toBeVisible();
	await expect(
		page.getByText("Connect Sentry to see new errors."),
	).toBeVisible();

	await section(page, "Rhythm").click();
	await expect(
		page.getByRole("table", { name: "Your commits per weekday and hour" }),
	).toBeVisible();
	await expect(
		page.getByRole("region", { name: "Work only on this computer" }),
	).toBeVisible();
	void errors;
});

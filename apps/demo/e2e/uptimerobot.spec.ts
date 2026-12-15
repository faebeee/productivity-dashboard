import { expect, open, test } from "./fixtures";

/**
 * UptimeRobot runs its real API client, service and mapping in the demo:
 * only the HTTP responses are sample data (fixtures/uptimerobot.ts).
 */
test("the UptimeRobot page shows monitors and incidents", async ({
	page,
	errors,
}) => {
	await open(page, "/apps/uptimerobot");
	await expect(
		page.getByRole("heading", { level: 1, name: /UptimeRobot/ }),
	).toBeVisible();
	const monitors = page.getByRole("region", { name: "Monitors" });
	await expect(monitors.getByText("Checkout API")).toBeVisible();
	await expect(monitors.getByText(/Down for 18 min: HTTP 503/)).toBeVisible();
	await expect(monitors.getByText("Staging", { exact: true })).toBeVisible();
	const incidents = page.getByRole("region", {
		name: "Incidents, last 7 days",
	});
	await expect(incidents.getByText("Docs")).toBeVisible();
	void errors;
});

test("a down monitor is urgent", async ({ page, errors }) => {
	await open(page, "/urgent");
	await expect(page.getByText("Checkout API is down").first()).toBeVisible();
	// "Looks down" is still being confirmed: not urgent yet.
	await expect(page.getByText("Payments webhook is down")).toHaveCount(0);
	void errors;
});

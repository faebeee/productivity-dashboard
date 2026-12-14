import { describe, expect, it } from "vitest";
import { actionTypeId, notificationExtra, routeAction } from "./notifications";

describe("notification actions", () => {
	const extra = notificationExtra({
		title: "PR",
		body: "",
		open: "/urgent",
		data: { itemId: "github:1" },
	});

	it("opens the notification's page on a click", () => {
		expect(
			routeAction({ actionId: "tap", notification: { extra: { ...extra } } }),
		).toEqual({ type: "open", path: "/urgent" });
	});

	it("falls back to Today and refuses anything but an app path", () => {
		expect(routeAction({ actionId: "tap", notification: null })).toEqual({
			type: "open",
			path: "/today",
		});
		for (const open of ["https://evil.example", "//evil.example", 42]) {
			expect(
				routeAction({ actionId: "tap", notification: { extra: { open } } }),
			).toEqual({ type: "open", path: "/today" });
		}
	});

	it("hands buttons to the app with their string data", () => {
		expect(
			routeAction({
				actionId: "snooze-1h",
				notification: { extra: { data: { itemId: "github:1", n: 3 } } },
			}),
		).toEqual({
			type: "action",
			action: { actionId: "snooze-1h", data: { itemId: "github:1" } },
		});
	});

	it("shares one action type per button set", () => {
		expect(
			actionTypeId([
				{ id: "snooze-1h", title: "Snooze" },
				{ id: "done", title: "Done" },
			]),
		).toBe("buttons:snooze-1h|done");
		expect(actionTypeId([])).toBeUndefined();
		expect(actionTypeId(undefined)).toBeUndefined();
	});
});

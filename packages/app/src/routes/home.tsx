import { createRoute, redirect } from "@tanstack/react-router";
import { rootRoute } from "./__root";

/** The app opens on Today; the dashboard lives at /dashboard. */
export const homeRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/",
	beforeLoad: () => {
		throw redirect({ to: "/today", replace: true });
	},
});

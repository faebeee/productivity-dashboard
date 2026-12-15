import type { IntegrationManifest } from "@dashboard/core/integration";
import { Activity } from "lucide-react";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { UPTIMEROBOT_ID, UPTIMEROBOT_KEYS_URL } from "./constants";
import { uptimeRobotSetupGuide } from "./setup-guide";

// Loaded when first shown: kept out of the app's startup code.
const MonitorsWidget = lazyComponent(() =>
	import("./monitors-view").then((m) => m.MonitorsWidget),
);
const UptimeRobotOverview = lazyComponent(() =>
	import("./overview").then((m) => m.UptimeRobotOverview),
);

export const uptimeRobotManifest: IntegrationManifest = {
	id: UPTIMEROBOT_ID,
	name: "UptimeRobot",
	description:
		"Your monitors and their incidents: what's down right now, uptime over the last day, and outages of the past week.",
	icon: Activity,
	accent: "#3bd671",
	setup: {
		url: UPTIMEROBOT_KEYS_URL,
		label: "UptimeRobot → Integrations → API",
	},
	setupGuide: uptimeRobotSetupGuide,
	overview: { Component: UptimeRobotOverview },
	widgets: [
		{
			type: "uptimerobot.monitors",
			title: "UptimeRobot monitors",
			description: "Your monitors, the ones that are down first.",
			integrationId: UPTIMEROBOT_ID,
			icon: Activity,
			defaultSize: { w: 4, h: 8 },
			minSize: { w: 3, h: 4 },
			Component: MonitorsWidget,
		},
	],
};

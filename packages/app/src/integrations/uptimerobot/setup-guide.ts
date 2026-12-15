import type { SetupGuide } from "@dashboard/core/integration";
import { UPTIMEROBOT_KEYS_URL } from "./constants";

export const uptimeRobotSetupGuide: SetupGuide = {
	steps: [
		{
			title: "Create a read-only API key",
			text: "In UptimeRobot, open Integrations, scroll to API and create a read-only API key. It can read your monitors and incidents but not change them.\n\nThe main API key works too, but there's no reason to give the app more than it needs: it only reads, and the token vault only sends GET requests to the monitors, incidents and account endpoints.",
			links: [
				{ label: "UptimeRobot → Integrations", url: UPTIMEROBOT_KEYS_URL },
			],
		},
		{
			title: "Copy the key",
			text: "You'll paste it in the next step; it's stored encrypted on this computer and never shown again. To revoke it, delete it in UptimeRobot.",
		},
	],
};

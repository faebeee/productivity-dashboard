import type { IntegrationManifest } from "@dashboard/core/integration";
import { Rocket, Triangle } from "lucide-react";
import { VERCEL_ID } from "./constants";
import { DeploymentsWidget } from "./deployments-view";
import { VercelOverview } from "./overview";
import { vercelSetupGuide } from "./setup-guide";

export const vercelManifest: IntegrationManifest = {
	id: VERCEL_ID,
	name: "Vercel",
	description:
		"Deployments of the projects you follow: what's building, what failed, and what's live in production.",
	icon: Triangle,
	accent: "#737373",
	setup: {
		url: "https://vercel.com/account/settings/tokens",
		label: "Vercel → Account Settings → Tokens",
	},
	setupGuide: vercelSetupGuide,
	overview: { Component: VercelOverview },
	widgets: [
		{
			type: "vercel.deployments",
			title: "Vercel deployments",
			description:
				"Deployments in progress and recently finished, for the Vercel projects you follow.",
			integrationId: VERCEL_ID,
			icon: Rocket,
			defaultSize: { w: 4, h: 10 },
			minSize: { w: 3, h: 5 },
			Component: DeploymentsWidget,
		},
	],
};

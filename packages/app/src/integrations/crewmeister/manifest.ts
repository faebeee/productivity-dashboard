import type { IntegrationManifest } from "@dashboard/core/integration";
import { Clock, Scale, Timer } from "lucide-react";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { CREWMEISTER_APP, CREWMEISTER_ID } from "./constants";
import { crewmeisterSetupGuide } from "./setup-guide";
import { ClockCounterWidget, OvertimeBalanceWidget } from "./widgets";

// Loaded when first shown: kept out of the app's startup code.
const CrewmeisterOverview = lazyComponent(() =>
	import("./overview").then((m) => m.CrewmeisterOverview),
);

export const crewmeisterManifest: IntegrationManifest = {
	id: CREWMEISTER_ID,
	name: "Crewmeister",
	description:
		"Time tracking: whether you're clocked in, today's hours against your target, your overtime and vacation balances, and reminders to clock in or out.",
	icon: Clock,
	accent: "#0f766e",
	setup: { url: CREWMEISTER_APP, label: "Crewmeister" },
	setupGuide: crewmeisterSetupGuide,
	overview: { Component: CrewmeisterOverview },
	widgets: [
		{
			type: "crewmeister.counter",
			title: "Time tracking",
			description:
				"Today's running time counter: clocked in or not, and hours against your target.",
			integrationId: CREWMEISTER_ID,
			icon: Timer,
			defaultSize: { w: 3, h: 4 },
			minSize: { w: 2, h: 3 },
			Component: ClockCounterWidget,
		},
		{
			type: "crewmeister.balance",
			title: "Overtime balance",
			description: "Your Crewmeister overtime balance: ahead or behind target.",
			integrationId: CREWMEISTER_ID,
			icon: Scale,
			defaultSize: { w: 3, h: 3 },
			minSize: { w: 2, h: 3 },
			Component: OvertimeBalanceWidget,
		},
	],
};

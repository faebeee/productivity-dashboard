import type { IntegrationManifest } from "@dashboard/core/integration";
import { GOOGLE_SETUP_GUIDE } from "@dashboard/platform/oauth/google";
import { CalendarDays } from "lucide-react";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { GOOGLE_CALENDAR_ID, UPCOMING_DAYS } from "./constants";

// Loaded when first shown: kept out of the app's startup code.
const EventDetailView = lazyComponent(() =>
	import("./event-detail-view").then((m) => m.EventDetailView),
);
const GoogleCalendarOverview = lazyComponent(() =>
	import("./overview").then((m) => m.GoogleCalendarOverview),
);
const UpcomingEventsWidget = lazyComponent(() =>
	import("./widgets/upcoming-events-widget").then(
		(m) => m.UpcomingEventsWidget,
	),
);

export const googleCalendarManifest: IntegrationManifest = {
	id: GOOGLE_CALENDAR_ID,
	name: "Google Calendar",
	description: "Your upcoming meetings and events (read-only access).",
	icon: CalendarDays,
	accent: "#188038",
	setup: {
		url: "https://console.cloud.google.com/apis/library/calendar-json.googleapis.com",
		label:
			"Google Cloud Console → enable the Calendar API (uses the Google OAuth client)",
	},
	setupGuide: GOOGLE_SETUP_GUIDE,
	details: { Component: EventDetailView },
	overview: { Component: GoogleCalendarOverview, scoped: true },
	widgets: [
		{
			type: "google-calendar.upcoming",
			title: "Upcoming events",
			description: `Your events for the next ${UPCOMING_DAYS} days, with join links.`,
			integrationId: GOOGLE_CALENDAR_ID,
			icon: CalendarDays,
			defaultSize: { w: 4, h: 10 },
			minSize: { w: 3, h: 5 },
			scoped: true,
			Component: UpcomingEventsWidget,
		},
	],
};

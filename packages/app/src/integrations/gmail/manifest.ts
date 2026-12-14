import type { IntegrationManifest } from "@dashboard/core/integration";
import { GOOGLE_SETUP_GUIDE } from "@dashboard/platform/oauth/google";
import { Mail } from "lucide-react";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { createWorkItemWidget } from "#/components/widget-kit/create-work-item-widget";
import { GMAIL_ID } from "./constants";
import { gmailQueries } from "./queries";

// Loaded when first shown: kept out of the app's startup code.
const EmailDetailView = lazyComponent(() =>
	import("./email-detail-view").then((m) => m.EmailDetailView),
);
const GmailOverview = lazyComponent(() =>
	import("./overview").then((m) => m.GmailOverview),
);

export const gmailManifest: IntegrationManifest = {
	id: GMAIL_ID,
	name: "Gmail",
	description: "Unread messages in your inbox (read-only access).",
	icon: Mail,
	accent: "#d93025",
	setup: {
		url: "https://console.cloud.google.com/apis/credentials",
		label: "Google Cloud Console → Credentials (enable the Gmail API)",
	},
	setupGuide: GOOGLE_SETUP_GUIDE,
	details: { Component: EmailDetailView },
	overview: { Component: GmailOverview },
	widgets: [
		createWorkItemWidget({
			type: "gmail.unread",
			title: "Unread email",
			description: "Unread messages in your Gmail inbox.",
			integrationId: GMAIL_ID,
			icon: Mail,
			query: gmailQueries.unread,
			emptyMessage: "Inbox zero. 🎉",
		}),
	],
};

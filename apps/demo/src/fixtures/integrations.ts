import type { AttentionItem } from "@dashboard/core/attention";
import type { CalendarEvent } from "@dashboard/core/calendar-event";
import type { ActivityItem, ActivityKind } from "@dashboard/core/insights";
import type { IntegrationBackend } from "@dashboard/core/integration";
import type { Release } from "@dashboard/core/release";
import type { WaitingItem } from "@dashboard/core/waiting";
import type { WorkItem } from "@dashboard/core/work-item";
import { crewmeisterBackend } from "#/integrations/crewmeister/integration";
import { githubBackend } from "#/integrations/github/integration";
import { gmailBackend } from "#/integrations/gmail/integration";
import { googleCalendarBackend } from "#/integrations/google-calendar/integration";
import { jiraBackend } from "#/integrations/jira/integration";
import { outlookBackend } from "#/integrations/outlook/integration";
import { outlookCalendarBackend } from "#/integrations/outlook-calendar/integration";
import { sentryBackend } from "#/integrations/sentry/integration";
import { uptimeRobotBackend } from "#/integrations/uptimerobot/integration";
import { vercelBackend } from "#/integrations/vercel/integration";
import { random, randomInt } from "./random";

/**
 * Stands in for `packages/app/src/integrations/runtime-registry.ts` (see
 * vite.config.ts): the same integrations, but GitHub, Jira, Gmail and Google
 * Calendar answer from the fixtures below. The rest stay unconnected.
 */

const HOUR = 3_600_000;
const ago = (hours: number) =>
	new Date(Date.now() - hours * HOUR).toISOString();
/** Today at hh:mm local time. */
function todayAt(hours: number, minutes = 0, days = 0): string {
	const d = new Date();
	d.setDate(d.getDate() + days);
	d.setHours(hours, minutes, 0, 0);
	return d.toISOString();
}

const people = {
	mia: { name: "Mia Keller" },
	jonas: { name: "Jonas Weber" },
	sara: { name: "Sara Lindqvist" },
	tom: { name: "Tom Okafor" },
};

const gh = (path: string) => `https://github.com/acme/${path}`;
const jira = (key: string) => `https://acme.atlassian.net/browse/${key}`;
const mail = (id: string) => `https://mail.google.com/mail/u/0/#inbox/${id}`;
const cal = (id: string) =>
	`https://calendar.google.com/calendar/event?eid=${id}`;

/* ---------------------------------------------------------------- GitHub */

const githubFeed = (): WorkItem[] => [
	{
		id: "github:418",
		source: "github",
		kind: "review_request",
		title: "New onboarding flow with progress steps",
		url: gh("web/pull/418"),
		updatedAt: ago(1.5),
		context: "acme/web #418",
		project: "acme/web",
		actor: people.mia,
		status: "Review requested",
	},
	{
		id: "github:412",
		source: "github",
		kind: "pull_request",
		title: "Retry failed checkout payments once",
		url: gh("web/pull/412"),
		updatedAt: ago(5),
		context: "acme/web #412",
		project: "acme/web",
		status: "Approved",
	},
	{
		id: "github:415",
		source: "github",
		kind: "pull_request",
		title: "Empty states for the invoices table",
		url: gh("web/pull/415"),
		updatedAt: ago(26),
		context: "acme/web #415",
		project: "acme/web",
		status: "Draft",
	},
	{
		id: "github:97",
		source: "github",
		kind: "assigned_pull_request",
		title: "Bump the API client to v4",
		url: gh("api/pull/97"),
		updatedAt: ago(30),
		context: "acme/api #97",
		project: "acme/api",
		actor: people.tom,
	},
	{
		id: "github:issue-233",
		source: "github",
		kind: "issue",
		title: "Dark mode: chart labels are unreadable",
		url: gh("web/issues/233"),
		updatedAt: ago(50),
		context: "acme/web #233",
		project: "acme/web",
		actor: people.sara,
	},
];

const githubAttention = (): AttentionItem[] => [
	{
		id: "github:418",
		source: "github",
		reason: "review_requested",
		urgency: "today",
		title: "New onboarding flow with progress steps",
		url: gh("web/pull/418"),
		at: ago(1.5),
		label: "Review requested",
		context: "acme/web #418",
		actor: people.mia,
		project: "acme/web",
	},
	{
		id: "github:412-checks",
		source: "github",
		reason: "checks_failing",
		urgency: "now",
		title: "Retry failed checkout payments once",
		url: gh("web/pull/412"),
		at: ago(0.4),
		label: "Checks failing",
		context: "acme/web #412 · e2e",
		project: "acme/web",
	},
	{
		id: "github:dependabot-7",
		source: "github",
		reason: "security_alert",
		urgency: "soon",
		title: "Prototype pollution in lodash.merge",
		url: gh("api/security/dependabot/7"),
		at: ago(40),
		label: "High severity",
		context: "acme/api",
		project: "acme/api",
	},
];

const githubWaiting = (): WaitingItem[] => [
	{
		id: "github:415",
		source: "github",
		reason: "awaiting_review",
		title: "Empty states for the invoices table",
		url: gh("web/pull/415"),
		since: ago(52),
		label: "No review yet",
		context: "acme/web #415",
	},
];

const githubReleases = (): Release[] => [
	{
		id: "github:web-2.14",
		source: "github",
		name: "v2.14.0",
		url: gh("web/releases/tag/v2.14.0"),
		project: "acme/web",
		state: "released",
		date: ago(72),
		tags: [],
	},
	{
		id: "github:api-4.2",
		source: "github",
		name: "v4.2.1",
		url: gh("api/releases/tag/v4.2.1"),
		project: "acme/api",
		state: "released",
		date: ago(200),
		tags: [],
	},
];

/* ------------------------------------------------------------------ Jira */

const jiraFeed = (): WorkItem[] => [
	{
		id: "jira:PAY-219",
		source: "jira",
		kind: "issue",
		title: "Export invoices as CSV",
		url: jira("PAY-219"),
		updatedAt: ago(3),
		context: "PAY-219",
		project: "Payments",
		status: "In Progress",
		tags: ["High"],
	},
	{
		id: "jira:PAY-231",
		source: "jira",
		kind: "issue",
		title: "Refunds fail for partial captures",
		url: jira("PAY-231"),
		updatedAt: ago(7),
		context: "PAY-231",
		project: "Payments",
		status: "To Do",
		tags: ["Highest"],
	},
	{
		id: "jira:WEB-88",
		source: "jira",
		kind: "issue",
		title: "Remember the last used filter",
		url: jira("WEB-88"),
		updatedAt: ago(75),
		context: "WEB-88",
		project: "Web",
		status: "To Do",
	},
];

const jiraAttention = (): AttentionItem[] => [
	{
		id: "jira:PAY-231",
		source: "jira",
		reason: "high_priority",
		urgency: "today",
		title: "Refunds fail for partial captures",
		url: jira("PAY-231"),
		at: ago(7),
		label: "Highest priority",
		context: "PAY-231",
		project: "Payments",
	},
	{
		id: "jira:PAY-219",
		source: "jira",
		reason: "due_today",
		urgency: "today",
		title: "Export invoices as CSV",
		url: jira("PAY-219"),
		at: todayAt(17),
		label: "Due today",
		context: "PAY-219",
		project: "Payments",
	},
];

const jiraWaiting = (): WaitingItem[] => [
	{
		id: "jira:WEB-91",
		source: "jira",
		reason: "unassigned",
		title: "Login page flickers on Safari",
		url: jira("WEB-91"),
		since: ago(98),
		label: "Unassigned",
		context: "WEB-91",
	},
];

/* ----------------------------------------------------------------- Gmail */

const gmailFeed = (): WorkItem[] => [
	{
		id: "gmail:a1",
		source: "gmail",
		kind: "email",
		title: "Q1 roadmap: your input by Friday",
		url: mail("a1"),
		updatedAt: ago(2),
		context: "Sara Lindqvist",
		actor: people.sara,
		tags: ["Important"],
	},
	{
		id: "gmail:a2",
		source: "gmail",
		kind: "email",
		title: "Invoice export: customer feedback",
		url: mail("a2"),
		updatedAt: ago(6),
		context: "Tom Okafor",
		actor: people.tom,
	},
	{
		id: "gmail:a3",
		source: "gmail",
		kind: "email",
		title: "Offsite logistics",
		url: mail("a3"),
		updatedAt: ago(28),
		context: "Office",
		actor: { name: "Office" },
	},
];

const gmailAttention = (): AttentionItem[] => [
	{
		id: "gmail:a1",
		source: "gmail",
		reason: "important_email",
		urgency: "today",
		title: "Q1 roadmap: your input by Friday",
		url: mail("a1"),
		at: ago(2),
		label: "Important",
		context: "Sara Lindqvist",
		actor: people.sara,
	},
];

const gmailWaiting = (): WaitingItem[] => [
	{
		id: "gmail:s1",
		source: "gmail",
		reason: "no_reply",
		title: "Re: API rate limits for the partner integration",
		url: mail("s1"),
		since: ago(74),
		label: "No reply for 3 days",
		context: "partner@globex.example",
	},
];

/* --------------------------------------------------------- Google Calendar */

function agenda(range: { from: Date; to: Date }): CalendarEvent[] {
	const events: CalendarEvent[] = [];
	for (let day = -84; day <= 7; day++) {
		const date = new Date();
		date.setDate(date.getDate() + day);
		if ([0, 6].includes(date.getDay())) continue;
		const event = (
			id: string,
			title: string,
			h: number,
			m: number,
			minutes: number,
			extra: Partial<CalendarEvent> = {},
		) => {
			const start = todayAt(h, m, day);
			events.push({
				id: `google-calendar:${id}-${day}`,
				source: "google-calendar",
				title,
				url: cal(`${id}-${day}`),
				start,
				end: new Date(Date.parse(start) + minutes * 60_000).toISOString(),
				allDay: false,
				isOrganizer: false,
				response: "accepted",
				meetingUrl: "https://meet.google.com/abc-defg-hij",
				attendees: [
					{
						email: "mia@acme.example",
						name: "Mia Keller",
						response: "accepted",
					},
					{
						email: "jonas@acme.example",
						name: "Jonas Weber",
						response: "accepted",
					},
				],
				...extra,
			});
		};
		event("standup", "Team standup", 9, 30, 15);
		if (date.getDay() === 2 || day === 0)
			event("planning", "Sprint planning", 11, 0, 60, { isOrganizer: true });
		if (random(`lunch${day}`) > 0.5 || day === 0)
			event("1on1", "1:1 Mia / me", 14, 0, 30);
		if (day === 0)
			event("review", "Payments design review", 16, 0, 45, {
				response: "needsAction",
			});
	}
	return events.filter((e) => {
		const start = Date.parse(e.start);
		return (
			start < range.to.getTime() && Date.parse(e.end) > range.from.getTime()
		);
	});
}

function calendarAttention(): AttentionItem[] {
	const next = agenda({
		from: new Date(),
		to: new Date(Date.now() + 8 * HOUR),
	})[0];
	const items: AttentionItem[] = [
		{
			id: "google-calendar:invite-review",
			source: "google-calendar",
			reason: "invitation",
			urgency: "today",
			title: "Payments design review",
			url: cal("review-0"),
			at: todayAt(16),
			label: "Not answered",
			context: "Today 16:00",
		},
	];
	if (next)
		items.push({
			id: `${next.id}-soon`,
			source: "google-calendar",
			reason: "meeting",
			urgency: Date.parse(next.start) - Date.now() < HOUR ? "now" : "today",
			title: next.title,
			url: next.url,
			at: next.start,
			label: "Next meeting",
			action: next.meetingUrl
				? { label: "Join", url: next.meetingUrl }
				: undefined,
		});
	return items;
}

/* -------------------------------------------------------------- Activity */

/** A plausible working history for the last 12 weeks: Trends and reviews need it. */
function activity(
	source: string,
	range: { from: Date; to: Date },
): ActivityItem[] {
	// Bare titles, like the real adapters: the app adds "Merged", "Sent", …
	const kinds: Record<string, [ActivityKind, number][]> = {
		github: [
			["pr_merged", 2],
			["pr_reviewed", 3],
			["pr_opened", 2],
			["commit", 6],
		],
		jira: [
			["issue_resolved", 2],
			["issue_worked", 3],
		],
		gmail: [["email_sent", 4]],
	};
	const titles: Record<string, string[]> = {
		github: [
			"Retry failed checkout payments once",
			"Export invoices as CSV",
			"Onboarding flow with progress steps",
			"Bump the API client to v4",
			"Readable chart labels in dark mode",
			"Refunds for partial captures",
			"Stabilize the checkout e2e tests",
			"Rate limit the public API",
		],
		jira: [
			"Refunds fail for partial captures",
			"Export invoices as CSV",
			"Checkout retries double-charge",
			"Invoice PDF misses the VAT line",
			"Payment webhooks time out",
		],
		gmail: [
			"Re: Q1 roadmap",
			"Invoice export: customer feedback",
			"Re: API rate limits for the partner integration",
			"Offsite logistics",
		],
	};
	const commitMessages = [
		"Fix rounding in invoice totals",
		"Retry checkout once on a gateway timeout",
		"Add CSV export endpoint",
		"Handle partial captures in refunds",
		"Wait for the payment frame in e2e tests",
		"Update API client to v4",
	];
	const branches = ["main", "feature/invoice-export", "fix/checkout-retry"];
	const items: ActivityItem[] = [];
	for (let day = 84; day >= 0; day--) {
		const date = new Date();
		date.setDate(date.getDate() - day);
		if ([0, 6].includes(date.getDay())) continue;
		for (const [kind, max] of kinds[source] ?? []) {
			const count = randomInt(`${source}${kind}${day}`, 0, max);
			for (let i = 0; i < count; i++) {
				const at = new Date(date);
				at.setHours(
					9 + randomInt(`${kind}${day}${i}h`, 0, 8),
					randomInt(`${kind}${day}${i}m`, 0, 59),
					0,
					0,
				);
				if (at.getTime() > Date.now()) continue;
				const pickFrom = (list: string[]) =>
					list[randomInt(`${kind}${day}${i}t`, 0, list.length - 1)] ?? "";
				const isCommit = kind === "commit";
				items.push({
					id: `${source}:${kind}-${day}-${i}`,
					source,
					kind,
					title: pickFrom(isCommit ? commitMessages : (titles[source] ?? [])),
					...(isCommit && {
						context: `acme/web (${pickFrom(branches)})`,
					}),
					url:
						source === "jira"
							? jira(`PAY-${200 + i}`)
							: gh(`web/pull/${400 + i}`),
					at: at.toISOString(),
					project: source === "jira" ? "Payments" : "acme/web",
				});
			}
		}
	}
	return items.filter((a) => {
		const at = Date.parse(a.at);
		return at >= range.from.getTime() && at <= range.to.getTime();
	});
}

/* -------------------------------------------------------------- Wiring */

const DATA_METHODS = [
	"getFeedItems",
	"getInProgressItems",
	"getClockStatus",
	"getAttentionItems",
	"getActivity",
	"getWaitingItems",
	"getRelatedItems",
	"getAgenda",
	"getReleases",
] as const;

/** The real integration with its data methods swapped for fixtures (others removed). */
function withFixtures(
	backend: IntegrationBackend,
	account: string,
	fixtures: Partial<Pick<IntegrationBackend, (typeof DATA_METHODS)[number]>>,
): IntegrationBackend {
	const demo: IntegrationBackend = {
		...backend,
		settings: undefined,
		describeAccount: async () => ({ label: account }),
	};
	for (const method of DATA_METHODS)
		(demo as unknown as Record<string, unknown>)[method] = fixtures[method];
	return demo;
}

export const DEMO_CONNECTED = [
	"github",
	"jira",
	"gmail",
	"google-calendar",
	"uptimerobot",
	"vercel",
	"crewmeister",
] as const;

export const integrationBackends: readonly IntegrationBackend[] = [
	withFixtures(githubBackend, "demo-user", {
		getFeedItems: async () => githubFeed(),
		getAttentionItems: async () => githubAttention(),
		getActivity: async (_, range) => activity("github", range),
		getWaitingItems: async () => githubWaiting(),
		getRelatedItems: async () => githubFeed().slice(0, 2),
		getReleases: async () => githubReleases(),
	}),
	withFixtures(jiraBackend, "demo@acme.example", {
		getFeedItems: async () => jiraFeed(),
		getInProgressItems: async () =>
			jiraFeed().filter((i) => i.status === "In Progress"),
		getAttentionItems: async () => jiraAttention(),
		getActivity: async (_, range) => activity("jira", range),
		getWaitingItems: async () => jiraWaiting(),
		getRelatedItems: async () => jiraFeed().slice(0, 1),
	}),
	withFixtures(gmailBackend, "demo@acme.example", {
		getFeedItems: async () => gmailFeed(),
		getAttentionItems: async () => gmailAttention(),
		getActivity: async (_, range) => activity("gmail", range),
		getWaitingItems: async () => gmailWaiting(),
		getRelatedItems: async () => gmailFeed().slice(0, 1),
	}),
	withFixtures(googleCalendarBackend, "demo@acme.example", {
		getAgenda: async (_, range) => agenda(range),
		getAttentionItems: async () => calendarAttention(),
		getActivity: async (_, range) =>
			agenda(range)
				.filter((e) => Date.parse(e.end) <= Date.now())
				.map((e) => ({
					id: e.id,
					source: e.source,
					kind: "meeting" as const,
					title: e.title,
					url: e.url,
					at: e.start,
				})),
		getWaitingItems: async () => [],
	}),
	outlookBackend,
	outlookCalendarBackend,
	sentryBackend,
	// The real backends: the demo token vault answers their API requests.
	crewmeisterBackend,
	uptimeRobotBackend,
	vercelBackend,
];

export function getIntegrationBackend(
	id: string,
): IntegrationBackend | undefined {
	return integrationBackends.find((s) => s.id === id);
}

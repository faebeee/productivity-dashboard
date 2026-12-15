/**
 * Everything the page says, in one place. Sections only lay it out.
 * Facts here must match the app (see the repo README).
 */
import {
	Activity,
	AppWindow,
	Bell,
	Bug,
	CalendarDays,
	Clock,
	Cpu,
	GitPullRequest,
	Inbox,
	KeyRound,
	Layers,
	LayoutDashboard,
	Lock,
	type LucideIcon,
	Mail,
	PanelTop,
	RefreshCw,
	ShieldCheck,
	SquareKanban,
	Triangle,
	WifiOff,
} from "lucide-react";

export const PRODUCT = "Productivity Dashboard";

/** Replaced at build time (vite.config.ts): the desktop app's version. */
export const VERSION = __APP_VERSION__;

export const REPO_URL = "https://github.com/faebeee/productivity-dashboard";
export const DOWNLOAD_URL = `${REPO_URL}/releases/latest`;

export const NAV_LINKS = [
	{ href: "#day", label: "A day with it" },
	{ href: "#ai", label: "AI" },
	{ href: "#privacy", label: "Privacy" },
	{ href: "#themes", label: "Themes" },
	{ href: "#get-started", label: "Download" },
] as const;

export interface Source {
	name: string;
	icon: LucideIcon;
	what: string;
}

export const SOURCES: Source[] = [
	{
		name: "GitHub",
		icon: GitPullRequest,
		what: "PRs, reviews, commits, Dependabot",
	},
	{
		name: "Jira Cloud",
		icon: SquareKanban,
		what: "Issues, due dates, releases",
	},
	{ name: "Gmail", icon: Mail, what: "Important and unanswered mail" },
	{
		name: "Google Calendar",
		icon: CalendarDays,
		what: "Meetings, invitations",
	},
	{ name: "Outlook", icon: Inbox, what: "Mail and calendar, work or personal" },
	{ name: "Sentry", icon: Bug, what: "Escalating and regressed errors" },
	{ name: "Vercel", icon: Triangle, what: "Deployments and failed builds" },
	{ name: "UptimeRobot", icon: Activity, what: "Monitors that are down" },
	{ name: "Crewmeister", icon: Clock, what: "Clock status and overtime" },
];

/** A screenshot in public/screens/{light,dark}/<name>.webp (npm run screens). */
export interface Screen {
	name: string;
	alt: string;
}

export interface DayTab {
	label: string;
	body: string;
	screen: Screen;
}

/** One stop on the working day. `tabs` switch the screenshot beside it. */
export interface DayStop {
	time: string;
	title: string;
	body: string;
	points?: string[];
	screen?: Screen;
	tabs?: DayTab[];
}

export const TODAY_SCREEN: Screen = {
	name: "today",
	alt: "Today: meetings, free time, what's due and what's waiting as tiles, the day as a timeline, Up next, Working on and your list",
};

export const DAY: DayStop[] = [
	{
		time: "08:55",
		title: "Your day, planned around your meetings",
		body: "A notification sums up the day when your workday starts. Today, the page above, lays it out: meetings and free blocks on one timeline, and a list that carries over what you didn't finish.",
		points: [
			"Up next says what to do now, by rules, or ask AI for a reasoned pick.",
			"Plan a list item into a free block, or type “@14:00 45m” after a note.",
			"Pin anything from any source to Today.",
		],
	},
	{
		time: "09:25",
		title: "A standup that writes itself",
		body: "Daily review lists what you did since your last workday: commits, merged and reviewed PRs, resolved issues, meetings, sent mail. Blockers come from what you're waiting on. Copy it as Markdown, Slack or plain text, filtered by project.",
		screen: {
			name: "review",
			alt: "Daily review: a timeline of yesterday's work beside Today, Blockers, Notes and the standup text",
		},
	},
	{
		time: "All day",
		title: "Only what needs you, and what you're waiting for",
		body: "Each source knows when something can't wait. Those items land in one list, with a count in the sidebar, the menu bar and on the Dock.",
		tabs: [
			{
				label: "Urgent",
				body: "A meeting about to start, your review requested, failing checks on your PR, an overdue issue, important mail. Done or snooze an item and it stays quiet until it escalates.",
				screen: {
					name: "urgent",
					alt: "Urgent: items grouped into Right now, Today and When you can, each with the reason",
				},
			},
			{
				label: "Live",
				body: "A stream of what's happening across your tools, newest on top, updated every minute. Clear what you've seen.",
				screen: {
					name: "live",
					alt: "Live: review requests, mail, ticket and pull request updates and commits, grouped by day",
				},
			},
			{
				label: "Waiting",
				body: "PRs nobody reviewed, mail nobody answered, invitations nobody accepted. Before a meeting, the mail, issues and PRs that relate to it.",
				screen: {
					name: "waiting",
					alt: "Waiting: PRs without a review, emails without a reply, unassigned issues and meeting prep",
				},
			},
		],
	},
	{
		time: "12:00",
		title: "The rest, twice a day",
		body: "The digest collects what changed but can wait: updated tickets and PRs, new mail, errors. One notification at noon and one at four, instead of one per item.",
	},
	{
		time: "17:30",
		title: "Close the day",
		body: "Wrap up shows what you got done and what's still open. Tick off or drop the rest, look at tomorrow's meetings and note the first thing for the morning.",
		screen: {
			name: "wrap-up",
			alt: "Wrap up your day: done today, still open, tomorrow's meetings and a field for the first thing tomorrow",
		},
	},
	{
		time: "Friday",
		title: "Your week, in numbers and words",
		body: "",
		tabs: [
			{
				label: "Weekly review",
				body: "Merged PRs, reviews, resolved issues, commits, meetings and focus time, the highlights, and a report for your 1:1 or status update.",
				screen: {
					name: "weekly-review",
					alt: "Weekly review: the week's numbers, highlights, a report to copy, output per day and projects",
				},
			},
			{
				label: "Trends",
				body: "How your weeks compare over 4, 8 or 12 weeks: output, reviews, meeting time and focus time, against your own average.",
				screen: {
					name: "trends",
					alt: "Trends: a weekly bar chart each for PRs merged, reviews, issues resolved, commits, meeting and focus time",
				},
			},
		],
	},
];

export const PALETTE_SCREEN: Screen = {
	name: "palette",
	alt: "The ⌘K palette over Today, with actions to snooze urgent items",
};

export interface Feature {
	icon: LucideIcon;
	title: string;
	body: string;
}

export const MORE_FEATURES: Feature[] = [
	{
		icon: PanelTop,
		title: "Details in place",
		body: "Open a pull request, commit, issue, mail or meeting in the app: checks, files, comments. The browser stays a click away.",
	},
	{
		icon: Bell,
		title: "Menu bar and notifications",
		body: "The urgent count in the menu bar and on the Dock. Done and Snooze right in the notification.",
	},
	{
		icon: Layers,
		title: "Contexts",
		body: "Keep work and private apart: each context has its own sources, dashboard and rules. Switch with ⌃1 to ⌃9.",
	},
	{
		icon: LayoutDashboard,
		title: "Your own dashboard",
		body: "Arrange widgets the way you work, or start from the default. Each source also has its own page.",
	},
	{
		icon: AppWindow,
		title: "Runs in the background",
		body: "Close the window and the count and notifications stay live. It can open at login.",
	},
	{
		icon: RefreshCw,
		title: "Updates itself",
		body: "New versions are offered in the app, with their release notes, and installed with one click.",
	},
];

export const AI_FEATURES = [
	{
		title: "Standup and weekly summary",
		body: "Your review as a short update: related commits become one point, ticket keys stay in.",
	},
	{
		title: "Triage",
		body: "Each urgent item gets a one-line gist and a next step: reply, review, fix, decide, delegate or ignore.",
	},
	{
		title: "Meeting briefing",
		body: "What a meeting is probably about, what's open with these people, and points worth raising.",
	},
	{
		title: "What to do next",
		body: "Your meetings, time boxes, urgent items and list, weighed into one recommendation.",
	},
] as const;

export const AI_PROVIDERS = [
	{ name: "Ollama", note: "on this computer, nothing leaves it" },
	{ name: "Ollama Cloud", note: "with an API key" },
	{ name: "Claude", note: "with an API key" },
	{ name: "GitHub Models", note: "with your Copilot plan" },
] as const;

export const AI_USAGE_SCREEN: Screen = {
	name: "ai-usage",
	alt: "AI usage: cards for an Ollama Cloud, a Claude and a GitHub Copilot account with cost per period, credits left, a daily chart and models",
};

export const PRIVACY_POINTS: Feature[] = [
	{
		icon: Cpu,
		title: "No server in between",
		body: "The app talks to your tools directly from your computer. There is no account to create.",
	},
	{
		icon: KeyRound,
		title: "Tokens out of reach",
		body: "Sign-in tokens stay in the native part of the app, encrypted, and are only ever sent to their own provider. Other secrets and the cache are encrypted with a key in your OS keychain.",
	},
	{
		icon: ShieldCheck,
		title: "Read-only and allow-listed",
		body: "It asks providers for read access only, and can reach only the hosts it needs.",
	},
	{
		icon: WifiOff,
		title: "Works offline",
		body: "The last data stays available when you're offline or a provider pauses you for rate limits.",
	},
	{
		icon: Lock,
		title: "AI only when you ask",
		body: "Nothing goes to a model until you press a button, and then only what that page shows. Or keep it local with Ollama.",
	},
];

export const BUILD_STEPS = [
	{ label: "Install dependencies", command: "npm install" },
	{ label: "Run with hot reload", command: "npm run dev" },
	{
		label: "Or install it on macOS",
		command: "npm run install-app -- --build --open",
	},
	{ label: "Just look around, in a browser", command: "npm run demo" },
] as const;

export const REQUIREMENTS =
	"Needs Node 22+, Rust (stable) and the Tauri system dependencies for your OS. Builds for macOS, Windows and Linux.";

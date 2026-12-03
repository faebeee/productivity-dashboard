/**
 * Everything the page says, in one place. Sections only lay it out.
 * Facts here must match the app (see the repo README).
 */
import {
	Bell,
	Bug,
	CalendarDays,
	ChartColumn,
	Command,
	Cpu,
	GitPullRequest,
	Hourglass,
	Inbox,
	KeyRound,
	ListChecks,
	Lock,
	type LucideIcon,
	Mail,
	MessageSquareText,
	Radio,
	ShieldCheck,
	SquareKanban,
	Sun,
	WifiOff,
} from "lucide-react";

export const PRODUCT = "Productivity Dashboard";

export const NAV_LINKS = [
	{ href: "#features", label: "Features" },
	{ href: "#ai", label: "AI" },
	{ href: "#privacy", label: "Privacy" },
	{ href: "#themes", label: "Themes" },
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
		what: "Issues, due dates, fix versions",
	},
	{ name: "Gmail", icon: Mail, what: "Important and unanswered mail" },
	{
		name: "Google Calendar",
		icon: CalendarDays,
		what: "Meetings and invitations",
	},
	{ name: "Outlook", icon: Inbox, what: "Mail and calendar, work or personal" },
	{ name: "Sentry", icon: Bug, what: "Escalating and regressed errors" },
];

export interface UrgentRule {
	source: string;
	when: string;
}

export const URGENT_RULES: UrgentRule[] = [
	{
		source: "Calendar",
		when: "A meeting is on now or starts within 2 hours, or an invitation for the next 48 hours is unanswered.",
	},
	{
		source: "GitHub",
		when: "Your review is requested, your PR has changes requested or failing checks, or a repo has a critical Dependabot alert.",
	},
	{
		source: "Jira",
		when: "An issue assigned to you is overdue, due today or high priority.",
	},
	{
		source: "Mail",
		when: "Unread mail marked important from the last two days.",
	},
	{
		source: "Sentry",
		when: "An issue assigned to you or your team is escalating, regressed or fatal.",
	},
];

export interface Feature {
	icon: LucideIcon;
	title: string;
	body: string;
}

export const FEATURES: Feature[] = [
	{
		icon: Sun,
		title: "Today",
		body: "A briefing with your meetings, free time and what's due, your day as a timeline, and a list that carries over what you didn't finish.",
	},
	{
		icon: ListChecks,
		title: "Daily review",
		body: "Everything you did since your last workday, ready to paste into standup as Markdown, Slack or plain text. Filter by project.",
	},
	{
		icon: Radio,
		title: "Live",
		body: "A stream of what's happening across your tools: new mail, ticket and PR updates, review requests, errors and alerts.",
	},
	{
		icon: Hourglass,
		title: "Waiting",
		body: "PRs nobody reviewed, mail nobody answered, invitations nobody accepted. Plus related items before your next meetings.",
	},
	{
		icon: ChartColumn,
		title: "Insights",
		body: "Six weeks of trends: time in meetings, PRs merged and reviewed, cycle time, issues resolved, mail in and out.",
	},
	{
		icon: Command,
		title: "Keyboard first",
		body: "⌘K searches pages, urgent items and your work. Capture a thought from anywhere with ⌃⌥Space, even in the background.",
	},
	{
		icon: Bell,
		title: "Menu bar and notifications",
		body: "The urgent count sits in the menu bar and on the Dock. You hear about an item once, and again only if it escalates.",
	},
	{
		icon: MessageSquareText,
		title: "Your own dashboard",
		body: "Arrange widgets the way you work, or start from a sensible default. Each source also gets its own overview page.",
	},
];

export interface AiFeature {
	title: string;
	body: string;
}

export const AI_FEATURES: AiFeature[] = [
	{
		title: "Standup summary",
		body: "Turns your daily review into a short update. Related commits become one point, ticket keys stay in.",
	},
	{
		title: "Weekly report",
		body: "A status update for your 1:1, with this week's numbers compared to the weeks before.",
	},
	{
		title: "Triage",
		body: "Each urgent item gets a one-line gist and a next step: reply, review, fix, decide, delegate or ignore.",
	},
	{
		title: "Meeting briefing",
		body: "What a meeting is probably about, what's open with these people, and points worth raising.",
	},
];

export const AI_PROVIDERS = [
	{ name: "Ollama", note: "on this computer, nothing leaves it" },
	{ name: "Ollama Cloud", note: "with an API key" },
	{ name: "Claude", note: "with an API key" },
	{ name: "GitHub Models", note: "with your Copilot plan" },
] as const;

export const PRIVACY_POINTS: Feature[] = [
	{
		icon: Cpu,
		title: "No server in between",
		body: "The app talks to GitHub, Jira, Google, Microsoft and Sentry directly from your computer. There is no account to create.",
	},
	{
		icon: KeyRound,
		title: "Encrypted with your keychain",
		body: "Tokens, client secrets, API keys and cached data are encrypted with a key kept in your operating system's credential store.",
	},
	{
		icon: ShieldCheck,
		title: "Read-only and allow-listed",
		body: "It asks providers for read access only, and can reach only the hosts it needs. Redirects are checked against the same list.",
	},
	{
		icon: WifiOff,
		title: "Works offline",
		body: "The last data stays available when you're offline or a provider pauses you for rate limits. Fonts are bundled too.",
	},
	{
		icon: Lock,
		title: "AI only when you ask",
		body: "Nothing is sent to a model until you press a button, and then only what that page shows. Or keep it all local with Ollama.",
	},
];

export const QUICK_START = [
	{ label: "Install dependencies", command: "npm install" },
	{ label: "Run with hot reload", command: "npm run dev" },
	{
		label: "Or install it on macOS",
		command: "npm run install-app -- --build --open",
	},
] as const;

export const REQUIREMENTS =
	"Node 22+, Rust (stable) and the Tauri system dependencies for your OS. Runs on macOS, Windows and Linux.";

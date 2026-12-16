import {
	BrowserAuthError,
	type Host,
	type TokenVault,
	TokenVaultError,
} from "@dashboard/platform/host";
import { crewmeisterResponse } from "../fixtures/crewmeister";
import { demoFetch } from "../fixtures/http";
import { DEMO_CONNECTED, integrationBackends } from "../fixtures/integrations";
import { createDemoLocalFolders } from "../fixtures/local-folders";
import { githubResponse, vercelResponse } from "../fixtures/pr-and-deploys";
import { uptimeRobotResponse } from "../fixtures/uptimerobot";
import { createDemoUpdates } from "./demo-updates";
import type { NotificationCenter } from "./notification-center";
import { createSqlJsDriver } from "./sqljs-driver";

const notInDemo = () =>
	new TokenVaultError(
		"invalid",
		"Connecting accounts isn't possible in the demo.",
	);

/**
 * The demo's token vault: demo integrations don't use it (their data comes
 * from fixtures), so anything that would reach a real API gets "no data".
 */
const demoTokenVault: TokenVault = {
	exchangeCode: async () => {
		throw notInDemo();
	},
	stageToken: async () => {
		throw notInDemo();
	},
	stageLogin: async () => {
		throw notInDemo();
	},
	commit: async () => {},
	discard: async () => {},
	remove: async () => {},
	importTokens: async () => {},
	fetch: async (_connection, input) => {
		const url = new URL(String(input));
		// UptimeRobot, Vercel, Crewmeister and GitHub's pull requests (Trends)
		// run their real clients on sample API responses.
		const answers: Record<string, (url: URL) => unknown> = {
			"api.uptimerobot.com": uptimeRobotResponse,
			"api.vercel.com": vercelResponse,
			"api.github.com": githubResponse,
			"api.crewmeister.com": crewmeisterResponse,
		};
		const body = answers[url.host]?.(url);
		return body === undefined
			? new Response(
					JSON.stringify({ message: "No demo data for this request." }),
					{ status: 503, headers: { "content-type": "application/json" } },
				)
			: new Response(JSON.stringify(body), {
					headers: { "content-type": "application/json" },
				});
	},
};

/**
 * Placeholder OAuth apps for the demo integrations: the app only uses a
 * connection once its OAuth app is set up, and demo data needs no real one.
 */
const demoOAuthClients = Object.fromEntries(
	integrationBackends
		.filter((b) => (DEMO_CONNECTED as readonly string[]).includes(b.id))
		.flatMap((b) =>
			b.oauthClient
				? [[b.oauthClient.id, { clientId: "demo", clientSecret: "demo" }]]
				: [],
		),
);

/** Host for the browser demo: nothing leaves the page, nothing is stored. */
export function createDemoHost(notifications: NotificationCenter): Host {
	return {
		fetch: demoFetch,
		appVersion: "demo",
		builtInOAuthClients: demoOAuthClients,
		openDatabase: createSqlJsDriver,
		// A fixed key: the demo database is in memory and thrown away.
		loadEncryptionKey: async () => new Uint8Array(32).fill(42),
		tokenVault: demoTokenVault,
		authorizeInBrowser: async () => {
			throw new BrowserAuthError(
				"cancelled",
				"Signing in isn't possible in the demo.",
			);
		},
		cancelAuthorization: async () => {},
		openExternal: async (url) => {
			window.open(url, "_blank", "noopener");
		},
		desktop: {
			capabilities: {
				launchAtLogin: false,
				backgroundShortcuts: false,
				runsInBackground: false,
			},
			setUrgentSummary: async () => {},
			notificationPermission: async () => "granted",
			requestNotificationPermission: async () => "granted",
			notify: async (notification) => notifications.add(notification),
			onNotificationAction: (handler) => notifications.onAction(handler),
			getLaunchAtLogin: async () => false,
			setLaunchAtLogin: async () => {},
			showWindow: async () => {},
			registerGlobalShortcut: async () => async () => {},
			updates: createDemoUpdates(),
		},
		localFolders: createDemoLocalFolders(),
	};
}

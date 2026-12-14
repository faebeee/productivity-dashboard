import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { themeInitScript } from "@dashboard/ui/appearance/theme-init";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

/** Applies the stored theme before first paint (no flash of the wrong theme). */
const themeInit = (): Plugin => ({
	name: "theme-init",
	transformIndexHtml: (html) =>
		html.replace(
			"<!-- theme-init: replaced by the inline theme script (vite.config.ts) -->",
			`<script>${themeInitScript}</script>`,
		),
});

// Tauri loads the dev server from this fixed address (src-tauri/tauri.conf.json).
const DEV_HOST = "127.0.0.1";
const DEV_PORT = 3100;

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Built-in OAuth apps, from `DASHBOARD_<CLIENT>_CLIENT_ID` and
 * `DASHBOARD_<CLIENT>_CLIENT_SECRET` in the repo's `.env` (or the
 * environment), e.g. DASHBOARD_GITHUB_CLIENT_ID → the "github" client.
 * They're compiled into the app: anyone with the build can read them.
 */
function builtInOAuthClients(mode: string) {
	const env = loadEnv(mode, REPO_ROOT, "DASHBOARD_");
	const clients: Record<string, { clientId: string; clientSecret: string }> =
		{};
	for (const [name, clientId] of Object.entries(env)) {
		const match = /^DASHBOARD_([A-Z0-9_]+)_CLIENT_ID$/.exec(name);
		if (!match?.[1] || !clientId.trim()) continue;
		clients[match[1].toLowerCase().replaceAll("_", "-")] = {
			clientId: clientId.trim(),
			clientSecret: (env[`DASHBOARD_${match[1]}_CLIENT_SECRET`] ?? "").trim(),
		};
	}
	return clients;
}

/** The app's version: what the installed app reports (src-tauri/tauri.conf.json). */
interface TauriConfig {
	version?: string;
	plugins?: { updater?: { pubkey?: string } };
}

const tauriConfig = (): TauriConfig =>
	JSON.parse(
		readFileSync(
			new URL("./src-tauri/tauri.conf.json", import.meta.url),
			"utf8",
		),
	) as TauriConfig;

function appVersion(): string {
	return tauriConfig().version ?? "0.0.0";
}

/**
 * Updates are offered only once a signing key is set up (README, "Releases
 * and updates"): without its public key no update could be verified.
 */
function updaterConfigured(): boolean {
	return Boolean(tauriConfig().plugins?.updater?.pubkey?.trim());
}

export default defineConfig(({ mode }) => ({
	resolve: { tsconfigPaths: true },
	clearScreen: false,
	server: {
		host: DEV_HOST,
		port: DEV_PORT,
		strictPort: true,
		// The Rust side rebuilds itself; don't reload the UI for those changes.
		watch: { ignored: ["**/src-tauri/**"] },
	},
	envPrefix: ["VITE_", "TAURI_ENV_"],
	define: {
		__BUILT_IN_OAUTH_CLIENTS__: JSON.stringify(builtInOAuthClients(mode)),
		__APP_VERSION__: JSON.stringify(appVersion()),
		__UPDATER_CONFIGURED__: JSON.stringify(updaterConfigured()),
	},
	plugins: [devtools(), tailwindcss(), viteReact(), themeInit()],
	build: {
		rolldownOptions: {
			output: {
				// React in a chunk of its own: it's most of the startup code, and
				// the app's own entry chunk stays small (under Vite's 500 kB note).
				advancedChunks: {
					groups: [
						{
							name: "react",
							test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
						},
					],
				},
			},
		},
	},
}));

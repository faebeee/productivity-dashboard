import { fileURLToPath } from "node:url";
import { themeInitScript } from "@dashboard/ui/appearance/theme-init";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const DEMO_REGISTRY = fileURLToPath(
	new URL("./src/fixtures/integrations.ts", import.meta.url),
);
const REAL_REGISTRY = "/packages/app/src/integrations/runtime-registry.ts";

/**
 * Swaps the app's integration registry for the demo's, which answers from
 * fixtures: the app's code stays exactly as shipped.
 */
const demoIntegrations = (): Plugin => ({
	name: "demo-integrations",
	enforce: "pre",
	async resolveId(source, importer, options) {
		if (!source.includes("runtime-registry")) return null;
		const resolved = await this.resolve(source, importer, {
			...options,
			skipSelf: true,
		});
		return resolved?.id.endsWith(REAL_REGISTRY) ? DEMO_REGISTRY : resolved;
	},
});

const themeInit = (): Plugin => ({
	name: "theme-init",
	transformIndexHtml: (html) =>
		html.replace(
			"<!-- theme-init: replaced by the inline theme script (vite.config.ts) -->",
			`<script>${themeInitScript}</script>`,
		),
});

export const DEMO_PORT = 3300;

export default defineConfig({
	resolve: { tsconfigPaths: true },
	clearScreen: false,
	server: { host: "127.0.0.1", port: DEMO_PORT, strictPort: true },
	build: { target: "es2022" },
	plugins: [demoIntegrations(), tailwindcss(), viteReact(), themeInit()],
});

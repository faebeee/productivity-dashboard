import { themeInitScript } from "@dashboard/ui/appearance/theme-init";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Applies the visitor's chosen theme before first paint (same script as the app). */
const themeInit = (): Plugin => ({
	name: "theme-init",
	transformIndexHtml: (html) =>
		html.replace(
			"<!-- theme-init: replaced by the inline theme script (vite.config.ts) -->",
			`<script>${themeInitScript}</script>`,
		),
});

export default defineConfig({
	resolve: { tsconfigPaths: true },
	server: { host: "127.0.0.1", port: 3200 },
	plugins: [tailwindcss(), viteReact(), themeInit()],
});

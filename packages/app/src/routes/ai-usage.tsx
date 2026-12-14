import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const AiUsagePage = lazyComponent(() =>
	import("#/features/ai-usage/components/ai-usage-page").then(
		(m) => m.AiUsagePage,
	),
);

export const aiUsageRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/ai-usage",
	component: () => (
		<>
			<PageHeader
				title="AI usage"
				description="What your Claude, Ollama Cloud and GitHub Copilot accounts used, read from each provider. Independent of the AI provider the app itself uses."
			/>
			<AiUsagePage />
		</>
	),
});

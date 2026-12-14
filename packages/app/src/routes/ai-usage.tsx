import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const AiUsagePage = lazyRouteComponent(
	() => import("#/features/ai-usage/components/ai-usage-page"),
	"AiUsagePage",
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

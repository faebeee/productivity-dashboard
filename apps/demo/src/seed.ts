import { DEFAULT_CONTEXT_ID } from "@dashboard/core/context";
import { preferences } from "@dashboard/platform/preferences";
import { getServices } from "@dashboard/platform/services";
import { CREWMEISTER_DEMO_META } from "./fixtures/crewmeister";
import { DEMO_CONNECTED } from "./fixtures/integrations";

/**
 * Fills the fresh in-memory database: the demo integrations connected, the
 * three AI usage accounts, a Today list with a time box, and a local Ollama
 * as the AI provider (its answers come from fixtures/http.ts).
 */
export async function seedDemo(): Promise<void> {
	const services = await getServices();
	for (const integrationId of DEMO_CONNECTED)
		await services.connections.save({
			integrationId,
			scopes: [],
			accountLabel:
				integrationId === "github"
					? "demo-user"
					: integrationId === "uptimerobot"
						? "Demo User (Solo)"
						: integrationId === "vercel"
							? "demo-user"
							: "demo@acme.example",
			meta: integrationId === "crewmeister" ? CREWMEISTER_DEMO_META : {},
		});

	const accounts: {
		providerId: string;
		name: string;
		secret: Record<string, string>;
	}[] = [
		{
			providerId: "anthropic",
			name: "Acme (Claude Console)",
			secret: { apiKey: "sk-ant-admin01-demo" },
		},
		{
			providerId: "ollama-cloud",
			name: "Ollama Cloud",
			secret: { apiKey: "demo" },
		},
		{
			providerId: "github-copilot",
			name: "Copilot (personal)",
			secret: { token: "ghp_demo" },
		},
	];
	for (const account of accounts) await services.aiUsageAccounts.add(account);

	const today = services.today;
	const add = (title: string) =>
		today.add(DEFAULT_CONTEXT_ID, { kind: "note", title });
	const boxed = await add("Finish the invoice export (PAY-219)");
	const start = new Date();
	start.setMinutes(start.getMinutes() < 30 ? 30 : 60, 0, 0);
	await today.schedule(boxed.id, { at: start, minutes: 60 });
	await add("Reply to Sara about the Q1 roadmap");
	const done = await add("Review the onboarding PR");
	await today.setDone(done.id, true);

	preferences.set("llm", { provider: "ollama-local", models: {} });
}

import { isIntegrationEnabled } from "@dashboard/core/context";
import type {
	IntegrationBackend,
	IntegrationContext,
} from "@dashboard/core/integration";
import {
	err,
	ok,
	type Result,
	toIntegrationError,
} from "@dashboard/core/result";
import {
	integrationSettingsFor,
	preferences,
	viewedContext,
} from "./preferences";
import { getServices } from "./services";

/**
 * The one way fetchers talk to an integration: checks configuration,
 * resolves a valid token, runs the call and folds any failure into a Result.
 */
export async function withIntegration<T>(
	integration: IntegrationBackend,
	run: (ctx: IntegrationContext) => Promise<T>,
): Promise<Result<T>> {
	try {
		const prefs = preferences.get();
		const context = viewedContext(prefs);
		if (!isIntegrationEnabled(context, integration.id)) {
			return err({
				kind: "disabled",
				integrationId: integration.id,
				message: `Turn it on for “${context.name}” in Preferences → Contexts.`,
			});
		}
		const services = await getServices();
		if (
			integration.oauthClient &&
			!(await services.oauthClients.get(integration.oauthClient.id))
		) {
			return err({
				kind: "not_configured",
				integrationId: integration.id,
				message: `Add your ${integration.oauthClient.label} on the Integrations page.`,
			});
		}
		const ctx: IntegrationContext = {
			...(await services.connectionContext(integration)),
			// The user's current rules and settings travel with every request.
			rules: {
				attention: context.attentionRules,
				waiting: context.waitingRules,
			},
			settings: integrationSettingsFor(integration, prefs),
		};
		return ok(await run(ctx));
	} catch (cause) {
		const error = toIntegrationError(cause, integration.id);
		if (error.kind === "unknown") {
			console.error(`[${integration.id}]`, cause);
		}
		return err(error);
	}
}

/**
 * Integrations that are connected *and* turned on in the viewed context:
 * what combined views (Urgent, My Work, Waiting…) read from.
 */
export async function activeIntegrationIds(): Promise<Set<string>> {
	const context = viewedContext();
	const connections = await (await getServices()).connections.list();
	return new Set(
		connections
			.map((c) => c.integrationId)
			.filter((id) => isIntegrationEnabled(context, id)),
	);
}

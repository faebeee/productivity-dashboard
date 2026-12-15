import type { IntegrationBackend } from "@dashboard/core/integration";
import { crewmeisterBackend } from "./crewmeister/integration";
import { githubBackend } from "./github/integration";
import { gmailBackend } from "./gmail/integration";
import { googleCalendarBackend } from "./google-calendar/integration";
import { jiraBackend } from "./jira/integration";
import { outlookBackend } from "./outlook/integration";
import { outlookCalendarBackend } from "./outlook-calendar/integration";
import { sentryBackend } from "./sentry/integration";
import { uptimeRobotBackend } from "./uptimerobot/integration";
import { vercelBackend } from "./vercel/integration";

/** Data-access counterpart of `registry.ts` (manifests). Keep both lists in sync. */
export const integrationBackends: readonly IntegrationBackend[] = [
	githubBackend,
	jiraBackend,
	gmailBackend,
	googleCalendarBackend,
	outlookBackend,
	outlookCalendarBackend,
	sentryBackend,
	vercelBackend,
	uptimeRobotBackend,
	crewmeisterBackend,
];

export function getIntegrationBackend(
	id: string,
): IntegrationBackend | undefined {
	return integrationBackends.find((s) => s.id === id);
}

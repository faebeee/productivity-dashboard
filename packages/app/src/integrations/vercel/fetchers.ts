import { withIntegration } from "@dashboard/platform/integration-runner";
import { createVercelApi } from "./api/client";
import {
	followedProjects,
	vercelBackend,
	vercelDeployments,
} from "./integration";
import { createVercelDeploymentsService } from "./service";

/** Entry points for the UI. They run in-process and return a Result. */

export const fetchVercelDeployments = () =>
	withIntegration(vercelBackend, vercelDeployments);

/** Production deployments since `from` (Trends: delivery). */
export const fetchVercelProductionSince = (from: Date) =>
	withIntegration(vercelBackend, (ctx) =>
		createVercelDeploymentsService(
			createVercelApi(ctx.connection),
		).productionSince(followedProjects(ctx), from),
	);

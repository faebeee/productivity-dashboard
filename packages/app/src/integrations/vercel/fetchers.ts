import { withIntegration } from "@dashboard/platform/integration-runner";
import { vercelBackend, vercelDeployments } from "./integration";

/** Entry points for the UI. They run in-process and return a Result. */

export const fetchVercelDeployments = () =>
	withIntegration(vercelBackend, vercelDeployments);

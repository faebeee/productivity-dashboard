export const VERCEL_ID = "vercel";

export const VERCEL_API = "https://api.vercel.com";

/** Teams whose projects and deployments are read (one request each). */
export const TEAM_LIMIT = 10;

/** Projects whose deployments are fetched (one request each, polled). */
export const DEPLOYMENT_PROJECT_LIMIT = 20;

/** Deployments requested per project (or per account when following all). */
export const DEPLOYMENTS_PER_REQUEST = 10;

/** Finished deployments kept after merging, newest first. */
export const RECENT_DEPLOYMENTS_LIMIT = 20;

/** Pages of projects read for the picker (100 each). */
export const PROJECT_OPTION_PAGES = 5;

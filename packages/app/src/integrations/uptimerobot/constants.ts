export const UPTIMEROBOT_ID = "uptimerobot";

/**
 * API v3 (paths start with /v3/): GET with the key as a Bearer token. The
 * older v2 only takes POST, which the token vault doesn't send.
 */
export const UPTIMEROBOT_API = "https://api.uptimerobot.com";

export const UPTIMEROBOT_DASHBOARD = "https://dashboard.uptimerobot.com";

/** Where read-only API keys are created (Integrations → API). */
export const UPTIMEROBOT_KEYS_URL = `${UPTIMEROBOT_DASHBOARD}/integrations`;

/** Monitors per request (the API's maximum). */
export const MONITORS_PER_PAGE = 200;

/**
 * Pages of monitors read at most. The free plan allows 10 requests a
 * minute, so this stays small: 1,000 monitors.
 */
export const MONITOR_PAGE_LIMIT = 5;

/** Incidents shown on the page and in Live: the last week, newest first. */
export const INCIDENT_WINDOW_DAYS = 7;
export const INCIDENT_LIMIT = 50;

/** Incidents that count as news in Live, the digest and My Work. */
export const FEED_WINDOW_DAYS = 3;

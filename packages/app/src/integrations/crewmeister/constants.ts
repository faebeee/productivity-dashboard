export const CREWMEISTER_ID = "crewmeister";

/** API v3; the token vault only lets requests reach this host. */
export const CREWMEISTER_API = "https://api.crewmeister.com";

/** The web app, for clocking in and out. */
export const CREWMEISTER_APP = "https://app.crewmeister.com";

/** Days of overtime balances read (the newest one counts). */
export const BALANCE_LOOKBACK_DAYS = 7;

/** Grace after your workday starts before "not clocked in" shows. */
export const CLOCK_IN_GRACE_MINUTES = 30;

/** Still clocked in this long after your workday ends: a reminder. */
export const CLOCK_OUT_GRACE_MINUTES = 60;

/** Worked this long today and still clocked in: a reminder anyway. */
export const LONG_DAY_MINUTES = 10 * 60;

export const JIRA_ID = "jira";

export const JIRA_SCOPES = [
	"read:jira-work",
	"read:jira-user",
	"offline_access",
];

/** Results per search request: lists are capped at this size. */
export const SEARCH_PAGE_SIZE = 30;

/** Default workflow statuses for "On Release" (editable in Preferences). */
export const DEFAULT_RELEASE_STATUSES = ["On Release", "Bereit für Release"];

/** JQL: issues in (or, with `not`, outside) any of these statuses (quotes escaped). */
export const releaseStatusFilter = (
	statuses: readonly string[],
	{ not = false } = {},
) =>
	`status ${not ? "NOT IN" : "IN"} (${statuses.map((s) => `"${s.replace(/["\\]/g, "\\$&")}"`).join(", ")})`;

/** Max projects whose versions are fetched (one API call each). */
export const RELEASE_PROJECT_LIMIT = 10;

/** Issues you're involved in, updated since `date` (YYYY-MM-DD): used to detect your projects. */
export const involvedIssuesSince = (date: string) =>
	`(assignee = currentUser() OR reporter = currentUser()) AND updated >= "${date}" ORDER BY updated DESC`;

/** Base filters, one per widget. Combined with a scope clause by `buildJql`. */
export const JIRA_FILTERS = {
	open: "statusCategory != Done",
} as const;

export const JIRA_SCOPE_CLAUSES = {
	assigned: "assignee = currentUser()",
	created: "reporter = currentUser()",
	/** "Mine" = assigned to me or reported by me. */
	mine: "(assignee = currentUser() OR reporter = currentUser())",
} as const;

/**
 * Open issues assigned to me that are due today or earlier, oldest due date
 * first. Searched separately from "my issues" (most recently *updated*
 * first) so old, untouched overdue issues are never cut off by the page size.
 */
export const JIRA_DUE_ASSIGNED_JQL = `${JIRA_FILTERS.open} AND ${JIRA_SCOPE_CLAUSES.assigned} AND duedate <= endOfDay() ORDER BY duedate ASC`;

/** Issues you reported that are open and still unassigned, oldest first. */
export const JIRA_UNASSIGNED_REPORTED_JQL = `${JIRA_FILTERS.open} AND reporter = currentUser() AND assignee is EMPTY ORDER BY created ASC`;

/**
 * Issues assigned to me in an "in progress" status, not yet on release.
 * Status category 4 is "In Progress" (key "indeterminate") on every Jira
 * site, whatever its language or workflow names.
 */
export const inProgressJql = (releaseStatuses: readonly string[]) =>
	buildJql(
		"statusCategory = 4",
		JIRA_SCOPE_CLAUSES.assigned,
		releaseStatuses.length > 0
			? releaseStatusFilter(releaseStatuses, { not: true })
			: undefined,
	);

export function buildJql(...clauses: (string | undefined)[]): string {
	return `${clauses.filter(Boolean).join(" AND ")} ORDER BY updated DESC`;
}

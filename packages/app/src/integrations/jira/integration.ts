import {
	type IntegrationBackend,
	type IntegrationContext,
	type IntegrationSetting,
	rulesOf,
	stringListSetting,
} from "@dashboard/core/integration";
import { recentReleaseQuery } from "@dashboard/core/release";
import { readPages } from "../shared/paginate";
import { createJiraApi } from "./api/client";
import type { JiraIssue } from "./api/schemas";
import { issuesToAttention, overdueReleasesToAttention } from "./attention";
import { DEFAULT_RELEASE_STATUSES, JIRA_ID } from "./constants";
import { INSIGHTS_PAGE_SIZE, insightJql, issueActivity } from "./insights";
import { ATLASSIAN_OAUTH_CLIENT, createJiraOAuth } from "./oauth";
import { createJiraReleaseService } from "./releases";
import { createJiraService, readJiraSite, resolveJiraSite } from "./service";
import { unassignedToWaiting } from "./waiting";

/** User-editable Jira settings (Preferences → Jira). */
export const RELEASE_STATUSES_SETTING: IntegrationSetting = {
	key: "releaseStatuses",
	label: "Release statuses",
	description:
		"Workflow statuses that mean “ready for release” (the On Release widget). Must match your Jira statuses exactly.",
	type: "string-list",
	default: DEFAULT_RELEASE_STATUSES,
};

export const jiraService = (ctx: IntegrationContext) =>
	createJiraService(createJiraApi(ctx.connection), readJiraSite(ctx.meta), {
		releaseStatuses: stringListSetting(ctx.settings, RELEASE_STATUSES_SETTING),
	});

export const jiraReleaseService = (ctx: IntegrationContext) =>
	createJiraReleaseService(
		createJiraApi(ctx.connection),
		readJiraSite(ctx.meta),
	);

export const jiraBackend: IntegrationBackend = {
	id: JIRA_ID,

	settings: [RELEASE_STATUSES_SETTING],

	oauthClient: ATLASSIAN_OAUTH_CLIENT,

	createOAuthProvider: createJiraOAuth,

	async describeAccount({ connection }) {
		const site = await resolveJiraSite(createJiraApi(connection));
		return { label: site.siteName, meta: site };
	},

	getFeedItems: (ctx) => jiraService(ctx).myIssues("assigned"),

	getInProgressItems: (ctx) => jiraService(ctx).inProgress(),

	getRelatedItems: (ctx, { keys, keywords, since }) =>
		jiraService(ctx).related(keys, keywords, since),

	async getAttentionItems(ctx, now) {
		const site = readJiraSite(ctx.meta);
		// Issues are essential; overdue versions are a bonus that may fail alone.
		const [issues, releases] = await Promise.all([
			jiraService(ctx).urgentCandidates(),
			jiraReleaseService(ctx)
				.releases(recentReleaseQuery(now.getTime()))
				.catch(() => []),
		]);
		return [
			...issuesToAttention(issues, site.siteUrl, now, rulesOf(ctx).attention),
			...overdueReleasesToAttention(releases, now),
		];
	},

	async getActivity(ctx, { from, to }) {
		const site = readJiraSite(ctx.meta);
		const api = createJiraApi(ctx.connection);
		// Several pages for long periods (Trends); one is the usual case.
		const search = (jql: string) =>
			readPages<JiraIssue, string | null>(null, async (token) => {
				const { issues, nextPageToken } = await api.searchIssues(
					site.cloudId,
					jql,
					INSIGHTS_PAGE_SIZE,
					token ?? undefined,
				);
				return { items: issues, next: nextPageToken };
			});
		const [resolved, workedOn] = await Promise.all([
			search(insightJql.resolved(from, to)),
			// updatedBy() can be unavailable on some sites: resolved still counts.
			search(insightJql.workedOn(from, to)).catch(() => []),
		]);
		return issueActivity({ resolved, workedOn }, site.siteUrl, from, to);
	},

	async getWaitingItems(ctx, now) {
		const site = readJiraSite(ctx.meta);
		return unassignedToWaiting(
			await jiraService(ctx).unassignedReported(),
			site.siteUrl,
			now,
		);
	},

	getReleases: (ctx, query) => jiraReleaseService(ctx).releases(query),
};

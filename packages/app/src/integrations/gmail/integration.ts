import {
	type IntegrationBackend,
	type IntegrationContext,
	rulesOf,
} from "@dashboard/core/integration";
import { GOOGLE_OAUTH_CLIENT } from "@dashboard/platform/oauth/google";
import { importantMailToAttention, sentActivity } from "../shared/mail-rules";
import { createGmailApi } from "./api/client";
import { GMAIL_ID } from "./constants";
import { insightQueries, mailMetrics } from "./insights";
import { createGmailOAuth } from "./oauth";
import { createGmailService } from "./service";
import { unansweredToWaiting } from "./waiting";

export const gmailService = (ctx: IntegrationContext) =>
	createGmailService(
		createGmailApi(ctx.connection),
		typeof ctx.meta.email === "string" ? ctx.meta.email : undefined,
	);

export const gmailBackend: IntegrationBackend = {
	id: GMAIL_ID,

	oauthClient: GOOGLE_OAUTH_CLIENT,

	createOAuthProvider: createGmailOAuth,

	async describeAccount({ connection }) {
		const profile = await createGmailApi(connection).profile();
		return {
			label: profile.emailAddress,
			meta: { email: profile.emailAddress },
		};
	},

	getFeedItems: (ctx) => gmailService(ctx).unreadInbox(),

	getWaitingItems: async (ctx, now) =>
		unansweredToWaiting(
			await gmailService(ctx).recentlySentThreads(rulesOf(ctx).waiting),
			typeof ctx.meta.email === "string" ? ctx.meta.email : undefined,
			now,
			rulesOf(ctx).waiting,
		),

	getActivity: async (ctx, { from, to }) =>
		sentActivity(await gmailService(ctx).sentBetween(from, to)),

	async getMetrics(ctx, weeks, now) {
		const service = gmailService(ctx);
		const clip = (end: Date) => (end > now ? now : end);
		const perWeek = (query: (from: Date, to: Date) => string) =>
			Promise.all(
				weeks.map((w) => service.estimate(query(w.start, clip(w.end)))),
			);
		const [received, sent] = await Promise.all([
			perWeek(insightQueries.received),
			perWeek(insightQueries.sent),
		]);
		return mailMetrics({ received, sent });
	},

	getRelatedItems: (ctx, { people, since }) =>
		gmailService(ctx).withPeople(people, since),

	getAttentionItems: async (ctx, now) =>
		importantMailToAttention(
			await gmailService(ctx).importantUnread(
				rulesOf(ctx).attention.emailWindowDays,
			),
			now,
		),
};

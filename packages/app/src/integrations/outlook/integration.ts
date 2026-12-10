import {
	type IntegrationBackend,
	type IntegrationContext,
	rulesOf,
} from "@dashboard/core/integration";
import { MICROSOFT_OAUTH_CLIENT } from "@dashboard/platform/oauth/microsoft";
import { importantMailToAttention, sentActivity } from "../shared/mail-rules";
import { createOutlookApi } from "./api/client";
import { OUTLOOK_ID } from "./constants";
import { createOutlookOAuth } from "./oauth";
import { createOutlookService } from "./service";
import { unansweredToWaiting } from "./waiting";

export const outlookService = (ctx: IntegrationContext) =>
	createOutlookService(createOutlookApi(ctx.connection));

const accountEmail = (ctx: IntegrationContext) =>
	typeof ctx.meta.email === "string" ? ctx.meta.email : undefined;

export const outlookBackend: IntegrationBackend = {
	id: OUTLOOK_ID,

	/** Same Microsoft app registration as Outlook Calendar. */
	oauthClient: MICROSOFT_OAUTH_CLIENT,

	createOAuthProvider: createOutlookOAuth,

	async describeAccount({ connection }) {
		const me = await createOutlookApi(connection).me();
		const email = me.mail ?? me.userPrincipalName;
		return { label: email, meta: { email } };
	},

	getFeedItems: (ctx) => outlookService(ctx).unreadInbox(),

	getWaitingItems: async (ctx, now) =>
		unansweredToWaiting(
			await outlookService(ctx).recentlySent(rulesOf(ctx).waiting),
			accountEmail(ctx),
			now,
			rulesOf(ctx).waiting,
		),

	getActivity: async (ctx, { from, to }) =>
		sentActivity(await outlookService(ctx).sentBetween(from, to)),

	getRelatedItems: (ctx, { people, since }) =>
		outlookService(ctx).withPeople(people, since),

	getAttentionItems: async (ctx, now) =>
		importantMailToAttention(
			await outlookService(ctx).importantUnread(
				rulesOf(ctx).attention.emailWindowDays,
			),
			now,
		),
};

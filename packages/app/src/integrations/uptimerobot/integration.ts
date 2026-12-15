import type {
	IntegrationBackend,
	IntegrationContext,
} from "@dashboard/core/integration";
import { createUptimeRobotApi, type UptimeRobotApi } from "./api/client";
import { UPTIMEROBOT_ID, UPTIMEROBOT_KEYS_URL } from "./constants";
import { incidentToWorkItem, monitorsToAttention } from "./mapper";
import { createUptimeRobotService } from "./service";

export const uptimeRobotService = (ctx: IntegrationContext) =>
	createUptimeRobotService(createUptimeRobotApi(ctx.connection));

/** "Ada Lovelace (Solo)", from the account the key belongs to. */
export async function describeUptimeRobotAccount(api: UptimeRobotApi) {
	const me = await api.me();
	const name = me.fullName?.trim() || me.email;
	const plan = me.activeSubscription?.plan;
	return {
		label: plan ? `${name} (${plan})` : name,
		meta: { email: me.email },
	};
}

export const uptimeRobotBackend: IntegrationBackend = {
	id: UPTIMEROBOT_ID,

	/** A read-only API key: it can read monitors, never change them. */
	tokenAuth: {
		label: "UptimeRobot read-only API key",
		createUrl: UPTIMEROBOT_KEYS_URL,
		hint: "In UptimeRobot, open Integrations → API and create a read-only API key.",
	},

	describeAccount: ({ connection }) =>
		describeUptimeRobotAccount(createUptimeRobotApi(connection)),

	getAttentionItems: async (ctx, now) =>
		monitorsToAttention(await uptimeRobotService(ctx).monitors(), now),

	getFeedItems: async (ctx) =>
		(await uptimeRobotService(ctx).recentIncidents(new Date())).map(
			incidentToWorkItem,
		),
};

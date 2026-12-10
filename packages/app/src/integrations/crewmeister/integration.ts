import type {
	IntegrationBackend,
	IntegrationContext,
} from "@dashboard/core/integration";
import { minutesOfDay, preferences } from "@dashboard/platform/preferences";
import {
	type CrewmeisterApi,
	type CrewmeisterScope,
	createCrewmeisterApi,
} from "./api/client";
import { CREWMEISTER_APP, CREWMEISTER_ID } from "./constants";
import { createCrewmeisterService } from "./service";

/** You and your crew, saved at sign-in. */
export function crewmeisterScope(ctx: IntegrationContext): CrewmeisterScope {
	const { userId, crewId } = ctx.meta;
	if (typeof userId !== "number" || typeof crewId !== "number") {
		throw new Error(
			"Crewmeister doesn't know your account yet: sign in again in Connections.",
		);
	}
	return { userId, crewId };
}

export const crewmeisterService = (ctx: IntegrationContext) =>
	createCrewmeisterService(
		createCrewmeisterApi(ctx.connection),
		crewmeisterScope(ctx),
	);

/**
 * Who you are (the only user a member can list) and your crew (every time
 * account carries its id; as a fallback, any of your stamps).
 */
export async function describeCrewmeisterAccount(api: CrewmeisterApi) {
	const { content: users } = await api.users();
	const [user] = users;
	if (!user) throw new Error("Crewmeister returned no user for this account.");
	const { content: accounts } = await api.timeAccounts();
	const crewId =
		accounts[0]?.crewId ?? (await api.latestStamp(user.id)).content[0]?.crewId;
	if (crewId === undefined) {
		throw new Error(
			"Crewmeister didn't say which crew you're in. Is time tracking enabled for your account?",
		);
	}
	return {
		label: user.name?.trim() || user.email?.trim() || "Crewmeister",
		meta: { userId: user.id, crewId },
	};
}

const workday = () => {
	const prefs = preferences.get();
	return {
		start: minutesOfDay(prefs.workdayStart),
		end: minutesOfDay(prefs.workdayEnd),
	};
};

export const crewmeisterBackend: IntegrationBackend = {
	id: CREWMEISTER_ID,

	/**
	 * Crewmeister has no personal API tokens: the vault signs in with your
	 * email and password once and keeps only the session token it returns.
	 */
	tokenAuth: {
		signIn: "password",
		label: "Your Crewmeister account",
		createUrl: CREWMEISTER_APP,
		hint: "Use the email and password you sign in to Crewmeister with.",
	},

	describeAccount: ({ connection }) =>
		describeCrewmeisterAccount(createCrewmeisterApi(connection)),

	getClockStatus: (ctx, now) => crewmeisterService(ctx).clockStatus(now),

	getAttentionItems: (ctx, now) =>
		crewmeisterService(ctx).attention(now, workday()),
};

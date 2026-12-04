import {
	type ChoiceListSetting,
	type IntegrationBackend,
	type IntegrationContext,
	stringListSetting,
} from "@dashboard/core/integration";
import { createVercelApi, type VercelApi } from "./api/client";
import { VERCEL_ID } from "./constants";
import {
	loadProjectOptions,
	type ProjectRef,
	parseProjectRef,
} from "./projects";
import { createVercelDeploymentsService } from "./service";

/** Which projects' deployments are shown (Preferences → Vercel). */
export const PROJECTS_SETTING: ChoiceListSetting = {
	key: "projects",
	label: "Projects",
	description:
		"Only deployments of these projects appear in the app. Select none to follow all of them.",
	type: "choice-list",
	default: [],
	allWhenEmpty: true,
};

/** The projects you follow; empty means all. */
export const followedProjects = (ctx: IntegrationContext): ProjectRef[] =>
	stringListSetting(ctx.settings, PROJECTS_SETTING).flatMap((value) => {
		const ref = parseProjectRef(value);
		return ref ? [ref] : [];
	});

export const vercelDeployments = (ctx: IntegrationContext) =>
	createVercelDeploymentsService(createVercelApi(ctx.connection)).list(
		followedProjects(ctx),
	);

/** The token is valid but may read nothing we need. */
const NO_ACCESS =
	"Vercel accepted the token, but it can't read your account, teams or projects. Check the token's scope (the team your projects are in) and that it hasn't expired, then paste it again.";

/** Vercel answers 403, or 404 ("not_found"), when a token may not read something. */
const isDenied = (error: unknown) =>
	/\b(403|404)\b/.test((error as Error)?.message ?? "");

/**
 * Labels the account from whatever the token may read: the user, else your
 * teams, else your projects. A token scoped to one team may not read the
 * others, so `/v2/user` alone isn't proof of a broken connection.
 */
export async function describeVercelAccount(api: VercelApi) {
	const attempts: (() => Promise<{
		label: string;
		meta?: Record<string, unknown>;
	}>)[] = [
		async () => {
			const { user } = await api.user();
			return { label: user.username, meta: { userId: user.id } };
		},
		async () => {
			const { teams } = await api.teams();
			const [first, ...rest] = teams;
			if (!first) throw new Error("404: no teams");
			return {
				label: rest.length > 0 ? `${first.name} +${rest.length}` : first.name,
			};
		},
		async () => {
			await api.projects(undefined);
			return { label: "Vercel" };
		},
	];
	let lastError: unknown;
	for (const attempt of attempts) {
		try {
			return await attempt();
		} catch (error) {
			// Auth, network or rate-limit trouble: report it as is.
			if (!isDenied(error)) throw error;
			lastError = error;
		}
	}
	throw new Error(`${NO_ACCESS} (${(lastError as Error).message})`);
}

export const vercelBackend: IntegrationBackend = {
	id: VERCEL_ID,

	/**
	 * A personal access token: Sign in with Vercel tokens can't read
	 * projects or deployments unless Vercel grants the app its private-beta
	 * API permissions.
	 */
	tokenAuth: {
		label: "Vercel access token",
		createUrl: "https://vercel.com/account/settings/tokens",
		hint: "Create a token in Vercel → Account Settings → Tokens, scoped to the team your projects are in.",
	},

	settings: [PROJECTS_SETTING],

	loadSettingOptions: async (ctx, key) =>
		key === PROJECTS_SETTING.key
			? loadProjectOptions(createVercelApi(ctx.connection))
			: [],

	describeAccount: ({ connection }) =>
		describeVercelAccount(createVercelApi(connection)),
};

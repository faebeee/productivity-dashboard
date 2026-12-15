import type {
	IntegrationBackend,
	IntegrationContext,
} from "@dashboard/core/integration";
import type { OAuthProvider } from "@dashboard/core/oauth";
import { IntegrationFailure } from "@dashboard/core/result";
import { createAesGcmCipher } from "./crypto";
import { createDatabase } from "./db/client";
import { getHost, type Host, type TokenVault } from "./host";
import { setDefaultHttpCache } from "./http";
import {
	createHttpCache,
	createMemoryCacheStore,
	type HttpCache,
	layeredCacheStore,
} from "./http-cache";
import {
	type AiSummaryRepository,
	createDrizzleAiSummaryRepository,
} from "./repositories/ai-summary-repository";
import {
	type AiUsageAccountRepository,
	createDrizzleAiUsageAccountRepository,
} from "./repositories/ai-usage-account-repository";
import { createDrizzleCacheStore } from "./repositories/cache-repository";
import {
	type ConnectionRepository,
	createDrizzleConnectionRepository,
} from "./repositories/connection-repository";
import {
	createDrizzleDismissalRepository,
	type DismissalRepository,
} from "./repositories/dismissal-repository";
import {
	createDrizzleLayoutRepository,
	type LayoutRepository,
} from "./repositories/layout-repository";
import {
	createDrizzleLlmCredentialRepository,
	type LlmCredentialRepository,
} from "./repositories/llm-credential-repository";
import {
	createDrizzleMarkRepository,
	type MarkRepository,
} from "./repositories/mark-repository";
import {
	createDrizzleOAuthClientRepository,
	type OAuthClientRepository,
	withBuiltInOAuthClients,
} from "./repositories/oauth-client-repository";
import {
	createDrizzleStreamDismissalRepository,
	type StreamDismissalRepository,
} from "./repositories/stream-dismissal-repository";
import {
	createDrizzleTodayRepository,
	type TodayRepository,
} from "./repositories/today-repository";
import {
	createDrizzleWeeklyReportRepository,
	type WeeklyReportRepository,
} from "./repositories/weekly-report-repository";
import { syncStatus } from "./sync-status";

/**
 * Fixed loopback port for OAuth redirects. Providers like Atlassian match the
 * redirect URI exactly, so it has to be stable. Changing it means updating
 * the redirect URIs registered in every OAuth app.
 */
export const OAUTH_LOOPBACK_PORT = 47390;

/** Cached API responses older than this are deleted at startup. */
const CACHE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/** AI summaries older than this are deleted at startup. */
const SUMMARY_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
/** Longer than the Live stream's window, so cleared entries stay cleared. */
const STREAM_DISMISSAL_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

/** Give up waiting for the browser after this long. */
const OAUTH_TIMEOUT_SECONDS = 5 * 60;

/**
 * Composition root for everything that touches storage, secrets or the
 * network. Swapping an implementation (another database, another host) is a
 * change here, not in features or integrations.
 */
export interface Services {
	connections: ConnectionRepository;
	oauthClients: OAuthClientRepository;
	layouts: LayoutRepository;
	dismissals: DismissalRepository;
	today: TodayRepository;
	/** API keys of LLM providers (AI summary). */
	llmCredentials: LlmCredentialRepository;
	/** Accounts on the AI usage page (separate from the AI provider keys). */
	aiUsageAccounts: AiUsageAccountRepository;
	/** Generated Daily Review summaries, reused while the review is unchanged. */
	aiSummaries: AiSummaryRepository;
	/** Entries cleared from the Live stream. */
	streamDismissals: StreamDismissalRepository;
	/** Wrap-up, digest and reminder marks. */
	marks: MarkRepository;
	/** Saved weekly reports: insert-only, never changed or deleted. */
	weeklyReports: WeeklyReportRepository;
	/** API response cache: expire on manual refresh, clear on (dis)connect. */
	httpCache: HttpCache;
	/** Holds the OAuth tokens; this code only ever names a connection. */
	tokenVault: TokenVault;
	/**
	 * What a connected integration's API calls need. Throws
	 * `not_connected` when there is no account.
	 */
	connectionContext(
		integration: IntegrationBackend,
	): Promise<Pick<IntegrationContext, "connection" | "meta" | "scopes">>;
	/** Redirect URI to register in the provider's OAuth app. */
	oauthCallbackUrl(
		integration: Pick<IntegrationBackend, "id" | "oauthClient">,
	): string;
	/** null when the user hasn't entered this integration's OAuth client yet. */
	oauthProvider(integration: IntegrationBackend): Promise<OAuthProvider | null>;
	/** Runs the browser half of the OAuth flow for one integration. */
	authorizeInBrowser(
		integration: Pick<IntegrationBackend, "id" | "oauthClient">,
		url: URL,
	): Promise<URL>;
	cancelAuthorization(): Promise<void>;
}

/**
 * One path per integration, or per OAuth client when the provider matches
 * redirect URIs exactly and its integrations share one (Microsoft).
 */
const callbackPath = ({
	id,
	oauthClient,
}: Pick<IntegrationBackend, "id" | "oauthClient">) =>
	`/oauth/${encodeURIComponent(oauthClient?.sharedRedirectUri ? oauthClient.id : id)}/callback`;

export async function createServices(host: Host): Promise<Services> {
	const [driver, key] = await Promise.all([
		host.openDatabase(),
		host.loadEncryptionKey(),
	]);
	const db = await createDatabase(driver);
	const cipher = await createAesGcmCipher(key);
	const connections = createDrizzleConnectionRepository(db, cipher);

	// One cache for every integration's API calls, persisted (encrypted) so a
	// restart starts warm. Week-old entries are dropped.
	const persistentCache = createDrizzleCacheStore(db, cipher);
	void persistentCache
		.prune(Date.now() - CACHE_RETENTION_MS)
		.catch((cause) => console.error("[cache] prune failed", cause));
	const httpCache = createHttpCache({
		store: layeredCacheStore(createMemoryCacheStore(), persistentCache),
		onEvent: syncStatus.record,
	});
	setDefaultHttpCache(httpCache);
	const oauthClients = withBuiltInOAuthClients(
		createDrizzleOAuthClientRepository(db, cipher),
		host.builtInOAuthClients ?? {},
	);
	const aiSummaries = createDrizzleAiSummaryRepository(db, cipher);
	void aiSummaries
		.prune(new Date(Date.now() - SUMMARY_RETENTION_MS))
		.catch((cause) => console.error("[ai-summary] prune failed", cause));
	const streamDismissals = createDrizzleStreamDismissalRepository(db);
	void streamDismissals
		.prune(new Date(Date.now() - STREAM_DISMISSAL_RETENTION_MS))
		.catch((cause) => console.error("[stream] prune failed", cause));

	const oauthCallbackUrl = (
		integration: Pick<IntegrationBackend, "id" | "oauthClient">,
	) =>
		`http://${integration.oauthClient?.redirectHost ?? "127.0.0.1"}:${OAUTH_LOOPBACK_PORT}${callbackPath(integration)}`;

	const oauthProvider = async (integration: IntegrationBackend) => {
		// Integrations with a pasted token (tokenAuth) have no OAuth app.
		if (!integration.oauthClient || !integration.createOAuthProvider) {
			return null;
		}
		const credentials = await oauthClients.get(integration.oauthClient.id);
		return credentials
			? integration.createOAuthProvider(
					credentials,
					oauthCallbackUrl(integration),
				)
			: null;
	};

	const tokenVault = host.tokenVault;

	// Tokens of older versions move into the vault the first time the
	// integration is used, once per session at most.
	const migrations = new Map<string, Promise<void>>();
	const moveLegacyTokens = (integration: IntegrationBackend) => {
		let pending = migrations.get(integration.id);
		if (!pending) {
			pending = (async () => {
				const tokens = await connections.legacyTokens(integration.id);
				if (!tokens) return;
				const credentials = (integration.oauthClient &&
					(await oauthClients.get(integration.oauthClient.id))) || {
					clientId: "",
					clientSecret: "",
				};
				await tokenVault.importTokens({
					integrationId: integration.id,
					tokens,
					credentials,
				});
				await connections.clearLegacyTokens(integration.id);
			})().catch((cause) => {
				migrations.delete(integration.id);
				throw cause;
			});
			migrations.set(integration.id, pending);
		}
		return pending;
	};

	const connectionContext = async (integration: IntegrationBackend) => {
		await moveLegacyTokens(integration);
		const connection = await connections.get(integration.id);
		if (!connection) {
			throw new IntegrationFailure({
				kind: "not_connected",
				integrationId: integration.id,
				message: "Account not connected.",
			});
		}
		return {
			connection: integration.id,
			meta: connection.meta,
			scopes: connection.scopes,
		};
	};

	return {
		connections,
		oauthClients,
		layouts: createDrizzleLayoutRepository(db),
		dismissals: createDrizzleDismissalRepository(db),
		today: createDrizzleTodayRepository(db),
		llmCredentials: createDrizzleLlmCredentialRepository(db, cipher),
		aiUsageAccounts: createDrizzleAiUsageAccountRepository(db, cipher),
		aiSummaries,
		streamDismissals,
		marks: createDrizzleMarkRepository(db),
		weeklyReports: createDrizzleWeeklyReportRepository(db, cipher),
		httpCache,
		tokenVault,
		connectionContext,
		oauthCallbackUrl,
		oauthProvider,
		authorizeInBrowser: (integration, url) =>
			host.authorizeInBrowser({
				url,
				port: OAUTH_LOOPBACK_PORT,
				callbackPath: callbackPath(integration),
				timeoutSeconds: OAUTH_TIMEOUT_SECONDS,
			}),
		cancelAuthorization: () => host.cancelAuthorization(),
	};
}

let instance: Promise<Services> | undefined;

/** Lazily initialized, app-wide services. A failed start is retried next call. */
export function getServices(): Promise<Services> {
	instance ??= createServices(getHost()).catch((cause) => {
		instance = undefined;
		throw cause;
	});
	return instance;
}

/**
 * Marks cached API responses stale so the next requests really refetch
 * (manual "Refresh"). Rate-limit pauses still apply.
 */
export async function expireCachedData(integrationId?: string): Promise<void> {
	await (await getServices()).httpCache.expire(integrationId);
}

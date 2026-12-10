import type { TokenAuth } from "@dashboard/core/integration";
import type { OAuthClientCredentials } from "@dashboard/core/oauth";
import {
	ConnectError,
	connectWithLogin,
	connectWithToken,
	connectIntegration as runOAuthFlow,
} from "@dashboard/platform/oauth/oauth-flow";
import { getServices } from "@dashboard/platform/services";
import { syncStatus } from "@dashboard/platform/sync-status";
import {
	getIntegrationBackend,
	integrationBackends,
} from "#/integrations/runtime-registry";

export interface IntegrationStatus {
	integrationId: string;
	/**
	 * Ready to connect: the OAuth client credentials are stored. Always true
	 * for integrations that sign in with a pasted token.
	 */
	configured: boolean;
	connected: boolean;
	accountLabel: string | null;
	connectedAt: string | null;
	/** Redirect URI to register in the provider's OAuth app settings. */
	callbackUrl: string;
	/** Labels of user-editable settings (shown under Preferences). */
	settingLabels: string[];
	/** Sign-in with a pasted token instead of OAuth (no `oauthClient`). */
	tokenAuth?: TokenAuth;
	/** Absent for integrations that sign in with a pasted token. */
	oauthClient?: {
		id: string;
		label: string;
		/** No secret: only the client id is entered. */
		publicClient?: boolean;
		/** Stored client id (never the secret), or null. */
		clientId: string | null;
		/** Other integrations that use the same OAuth client. */
		sharedWith: string[];
		/** The built-in OAuth app is in use. */
		builtIn: boolean;
		/** A built-in OAuth app exists (an override can be removed). */
		hasBuiltIn: boolean;
	};
}

export async function fetchIntegrationStatuses(): Promise<IntegrationStatus[]> {
	const services = await getServices();
	const [connections, clients] = await Promise.all([
		services.connections.list(),
		services.oauthClients.list(),
	]);
	return integrationBackends.map((backend) => {
		const connection = connections.find((c) => c.integrationId === backend.id);
		const base = {
			integrationId: backend.id,
			connected: Boolean(connection),
			accountLabel: connection?.accountLabel ?? null,
			connectedAt: connection?.createdAt.toISOString() ?? null,
			settingLabels: (backend.settings ?? []).map((s) => s.label),
		};
		const oauthClient = backend.oauthClient;
		if (!oauthClient) {
			return {
				...base,
				configured: true,
				callbackUrl: "",
				tokenAuth: backend.tokenAuth,
			};
		}
		const client = clients.find((c) => c.id === oauthClient.id);
		return {
			integrationId: backend.id,
			configured: Boolean(client),
			connected: Boolean(connection),
			accountLabel: connection?.accountLabel ?? null,
			connectedAt: connection?.createdAt.toISOString() ?? null,
			callbackUrl: services.oauthCallbackUrl(backend),
			settingLabels: (backend.settings ?? []).map((s) => s.label),
			oauthClient: {
				...oauthClient,
				clientId: client?.clientId ?? null,
				builtIn: client?.builtIn ?? false,
				hasBuiltIn: client?.hasBuiltIn ?? false,
				sharedWith: integrationBackends
					.filter(
						(other) =>
							other.id !== backend.id &&
							other.oauthClient?.id === oauthClient.id,
					)
					.map((other) => other.id),
			},
		};
	});
}

/**
 * Runs the full OAuth flow in the system browser and stores the tokens.
 * Rejects with a `ConnectError`.
 */
export async function connectIntegration(integrationId: string): Promise<void> {
	const integration = getIntegrationBackend(integrationId);
	if (!integration) {
		throw new ConnectError("unknown", `Unknown integration "${integrationId}"`);
	}
	const services = await getServices();
	const provider = await services.oauthProvider(integration);
	if (!provider) throw new ConnectError("not_configured");

	await runOAuthFlow({
		integration,
		provider,
		authorize: (url) => services.authorizeInBrowser(integration, url),
		connections: services.connections,
		vault: services.tokenVault,
	});
	// Possibly another account: never show the previous one's cached data.
	await services.httpCache.clear(integrationId);
	syncStatus.reset(integrationId);
}

/**
 * Connects an integration that signs in with a pasted token (`tokenAuth`).
 * The token goes to the vault once and is never read back. Rejects with a
 * `ConnectError`.
 */
export async function connectIntegrationWithToken(
	integrationId: string,
	token: string,
): Promise<void> {
	const integration = getIntegrationBackend(integrationId);
	if (!integration) {
		throw new ConnectError("unknown", `Unknown integration "${integrationId}"`);
	}
	const services = await getServices();
	await connectWithToken({
		integration,
		token,
		connections: services.connections,
		vault: services.tokenVault,
	});
	await services.httpCache.clear(integrationId);
	syncStatus.reset(integrationId);
}

/**
 * Connects an integration that signs in with email and password
 * (`tokenAuth.signIn: "password"`). Only the token the vault gets back is
 * kept. Rejects with a `ConnectError`.
 */
export async function connectIntegrationWithLogin(
	integrationId: string,
	username: string,
	password: string,
): Promise<void> {
	const integration = getIntegrationBackend(integrationId);
	if (!integration) {
		throw new ConnectError("unknown", `Unknown integration "${integrationId}"`);
	}
	const services = await getServices();
	await connectWithLogin({
		integration,
		username,
		password,
		connections: services.connections,
		vault: services.tokenVault,
	});
	await services.httpCache.clear(integrationId);
	syncStatus.reset(integrationId);
}

/** Stops waiting for the browser; the pending connect rejects with "cancelled". */
export async function cancelConnect(): Promise<void> {
	await (await getServices()).cancelAuthorization();
}

export async function disconnectIntegration(
	integrationId: string,
): Promise<void> {
	const services = await getServices();
	await services.tokenVault.remove(integrationId);
	await services.connections.delete(integrationId);
	await services.httpCache.clear(integrationId);
	syncStatus.reset(integrationId);
}

export async function saveOAuthClient(
	oauthClientId: string,
	credentials: OAuthClientCredentials,
): Promise<void> {
	const publicClient = integrationBackends.some(
		(b) => b.oauthClient?.id === oauthClientId && b.oauthClient.publicClient,
	);
	if (!credentials.clientId.trim()) throw new Error("Client ID is required.");
	if (!publicClient && !credentials.clientSecret.trim()) {
		throw new Error("Client ID and client secret are required.");
	}
	await (await getServices()).oauthClients.save(oauthClientId, credentials);
}

/** Removes the saved OAuth client, so the built-in one is used again. */
export async function resetOAuthClientToBuiltIn(
	oauthClientId: string,
): Promise<void> {
	await (await getServices()).oauthClients.delete(oauthClientId);
}

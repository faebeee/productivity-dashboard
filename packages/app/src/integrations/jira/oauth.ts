import type {
	OAuthClientCredentials,
	OAuthProvider,
} from "@dashboard/core/oauth";
import { createOAuth2Provider } from "@dashboard/platform/oauth/oauth2-client";
import { JIRA_SCOPES } from "./constants";

export const ATLASSIAN_OAUTH_CLIENT = {
	id: "atlassian",
	label: "Atlassian OAuth 2.0 (3LO) app",
} as const;

/**
 * Atlassian OAuth 2.0 (3LO). The redirect URI must match the registered one
 * exactly (port included). Refresh tokens rotate on every refresh.
 */
export function createJiraOAuth(
	credentials: OAuthClientCredentials,
	redirectUri: string,
): OAuthProvider {
	return createOAuth2Provider({
		authorizationEndpoint: "https://auth.atlassian.com/authorize",
		credentials,
		redirectUri,
		scopes: JIRA_SCOPES,
		pkce: false,
		authorizationParams: { audience: "api.atlassian.com", prompt: "consent" },
	});
}

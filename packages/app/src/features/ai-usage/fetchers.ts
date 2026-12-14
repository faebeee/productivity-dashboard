import type { AiUsageReport } from "@dashboard/core/ai-usage";
import { IntegrationFailure } from "@dashboard/core/result";
import { getHost } from "@dashboard/platform/host";
import type {
	AiUsageAccount,
	AiUsageSecret,
} from "@dashboard/platform/repositories/ai-usage-account-repository";
import { getServices } from "@dashboard/platform/services";
import { getAiUsageProvider } from "#/ai-usage/registry";

const accounts = async () => (await getServices()).aiUsageAccounts;

function providerOf(providerId: string) {
	const provider = getAiUsageProvider(providerId);
	if (!provider)
		throw new IntegrationFailure({
			kind: "not_configured",
			message: `Unknown usage provider "${providerId}".`,
		});
	return provider;
}

const read = (providerId: string, secret: AiUsageSecret) =>
	providerOf(providerId).fetchUsage(secret, {
		fetch: getHost().fetch,
		now: new Date(),
	});

export async function listUsageAccounts(): Promise<AiUsageAccount[]> {
	return (await accounts()).list();
}

/** The account's usage, read from its provider now. */
export async function loadAccountUsage(
	account: Pick<AiUsageAccount, "id" | "providerId">,
): Promise<AiUsageReport> {
	const secret = await (await accounts()).getSecret(account.id);
	if (!secret)
		throw new IntegrationFailure({
			kind: "not_connected",
			message: "This account was removed.",
		});
	return read(account.providerId, secret);
}

/**
 * Saves an account after reading its usage once, so a wrong key is caught
 * here and not on the page. Returns the account and its first report.
 */
export async function connectUsageAccount(input: {
	providerId: string;
	name: string;
	secret: AiUsageSecret;
}): Promise<{ account: AiUsageAccount; report: AiUsageReport }> {
	const report = await read(input.providerId, input.secret);
	const name = input.name.trim() || providerOf(input.providerId).label;
	const account = await (await accounts()).add({ ...input, name });
	return { account, report };
}

/** Renames and/or replaces the key; a new key is checked first. */
export async function updateUsageAccount(
	account: Pick<AiUsageAccount, "id" | "providerId">,
	changes: { name?: string; secret?: AiUsageSecret },
): Promise<void> {
	if (changes.secret) await read(account.providerId, changes.secret);
	await (await accounts()).update(account.id, changes);
}

export async function removeUsageAccount(id: string): Promise<void> {
	await (await accounts()).remove(id);
}

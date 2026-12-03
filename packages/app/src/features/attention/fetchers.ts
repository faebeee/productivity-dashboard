import type { AttentionItem } from "@dashboard/core/attention";
import {
	attentionFingerprint,
	type Dismissal,
} from "@dashboard/core/dismissal";
import { unwrap } from "@dashboard/core/result";
import {
	activeIntegrationIds,
	withIntegration,
} from "@dashboard/platform/integration-runner";
import { getServices } from "@dashboard/platform/services";
import { integrationBackends } from "#/integrations/runtime-registry";
import { type AttentionResult, aggregateAttention } from "./aggregate";

/** Everything that needs attention soon, from every connected integration. */
export async function fetchAttention(): Promise<AttentionResult> {
	const now = new Date();
	const connected = await activeIntegrationIds();
	const sources = integrationBackends.flatMap((backend) => {
		const getAttentionItems = backend.getAttentionItems;
		if (!getAttentionItems || !connected.has(backend.id)) return [];
		return {
			id: backend.id,
			fetch: async () =>
				unwrap(
					await withIntegration(backend, (ctx) => getAttentionItems(ctx, now)),
				),
		};
	});
	return aggregateAttention(sources);
}

export async function fetchDismissals(): Promise<Dismissal[]> {
	return (await getServices()).dismissals.list(new Date());
}

/** Clears an urgent item until it escalates ("done") or until a time. */
export async function dismissItem(
	item: AttentionItem,
	until: Date | null,
): Promise<void> {
	await (await getServices()).dismissals.save({
		itemId: item.id,
		mode: until ? "snoozed" : "done",
		until,
		fingerprint: attentionFingerprint(item),
	});
}

export async function restoreItem(itemId: string): Promise<void> {
	await (await getServices()).dismissals.delete(itemId);
}

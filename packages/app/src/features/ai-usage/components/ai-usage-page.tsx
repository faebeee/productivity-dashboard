import { Button } from "@dashboard/ui/components/button";
import { Skeleton } from "@dashboard/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { aiUsageProviders } from "#/ai-usage/registry";
import { aiUsageQueries } from "../queries";
import { AccountCard } from "./account-card";
import { AccountDialog } from "./account-dialog";

/** The AI usage page: one card per connected account, and "Connect". */
export function AiUsagePage() {
	const accounts = useQuery(aiUsageQueries.accounts());
	const [connecting, setConnecting] = useState(false);
	return (
		<div className="space-y-4">
			<div className="flex justify-end">
				<Button onClick={() => setConnecting(true)}>
					<Plus /> Connect account
				</Button>
			</div>

			{accounts.isPending ? (
				<div className="grid gap-4 xl:grid-cols-2">
					<Skeleton className="h-72" />
					<Skeleton className="h-72" />
				</div>
			) : accounts.isError ? (
				<p role="alert" className="text-sm text-destructive">
					Couldn't load the accounts: {String(accounts.error)}
				</p>
			) : accounts.data.length === 0 ? (
				<EmptyState onConnect={() => setConnecting(true)} />
			) : (
				<div className="grid items-start gap-4 xl:grid-cols-2">
					{accounts.data.map((account) => (
						<AccountCard key={account.id} account={account} />
					))}
				</div>
			)}

			<AccountDialog open={connecting} onOpenChange={setConnecting} />
		</div>
	);
}

function EmptyState({ onConnect }: { onConnect: () => void }) {
	return (
		<div className="rounded-xl border border-dashed p-6 text-sm">
			<p className="font-medium">No accounts connected yet.</p>
			<p className="mt-1 text-muted-foreground">
				Connect the accounts whose usage you want to follow. Each is read with
				its own key, and you can connect as many as you like:
			</p>
			<ul className="mt-3 space-y-2">
				{aiUsageProviders.map((p) => (
					<li key={p.id}>
						<span className="font-medium">{p.label}</span>
						<span className="text-muted-foreground"> · {p.description}</span>
					</li>
				))}
			</ul>
			<Button className="mt-4" onClick={onConnect}>
				<Plus /> Connect account
			</Button>
		</div>
	);
}

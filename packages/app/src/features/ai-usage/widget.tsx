import type { WidgetDefinition } from "@dashboard/core/widget";
import type { AiUsageAccount } from "@dashboard/platform/repositories/ai-usage-account-repository";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Gauge } from "lucide-react";
import { QueryState } from "#/components/widget-kit/query-state";
import { formatRequests, formatUsd } from "./format";
import { aiUsageQueries } from "./queries";

/** Built-in "AI usage" widget: today and the longest period per account. */
export function createAiUsageWidget(): WidgetDefinition {
	function AiUsageWidget() {
		const accounts = useQuery(aiUsageQueries.accounts());
		return (
			<QueryState
				query={accounts}
				isEmpty={(list) => list.length === 0}
				emptyMessage="No accounts connected. Connect them on the AI usage page."
			>
				{(list) => (
					<table className="w-full text-sm tabular-nums">
						<thead>
							<tr className="text-xs text-muted-foreground">
								<th scope="col" className="pb-1 text-left font-medium">
									Account
								</th>
								<th scope="col" className="pb-1 text-right font-medium">
									Today
								</th>
								<th scope="col" className="pb-1 text-right font-medium">
									Longest
								</th>
							</tr>
						</thead>
						<tbody>
							{list.map((account) => (
								<AccountRow key={account.id} account={account} />
							))}
						</tbody>
						<tfoot>
							<tr>
								<td colSpan={3} className="pt-2 text-xs">
									<Link to="/ai-usage" className="text-muted-foreground">
										Details on the AI usage page
									</Link>
								</td>
							</tr>
						</tfoot>
					</table>
				)}
			</QueryState>
		);
	}
	return {
		type: "core.ai-usage",
		title: "AI usage",
		description:
			"What your connected Claude, Ollama Cloud and Copilot accounts used: today and over the last 30 days or this month.",
		icon: Gauge,
		defaultSize: { w: 4, h: 6 },
		minSize: { w: 3, h: 4 },
		Component: AiUsageWidget,
	};
}

function AccountRow({ account }: { account: AiUsageAccount }) {
	const report = useQuery(aiUsageQueries.report(account));
	const periods = report.data?.periods ?? [];
	const cell = (index: number) => {
		const p = index < 0 ? periods.at(-1) : periods[index];
		if (!p) return report.isError ? "–" : "…";
		const value =
			p.costUsd !== undefined
				? formatUsd(p.costUsd)
				: `${formatRequests(p.requests ?? 0)} req`;
		return index < 0 ? (
			<>
				{value}
				<span className="block text-xs text-muted-foreground">{p.label}</span>
			</>
		) : (
			value
		);
	};
	return (
		<tr className="border-t">
			<th scope="row" className="max-w-0 py-1.5 pr-2 text-left font-normal">
				<span className="block truncate">{account.name}</span>
				{report.isError && (
					<span className="block text-xs text-destructive">
						Couldn't read usage
					</span>
				)}
			</th>
			<td className="py-1.5 text-right align-top">{cell(0)}</td>
			<td className="py-1.5 pl-2 text-right align-top">{cell(-1)}</td>
		</tr>
	);
}

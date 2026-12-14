import type {
	AiUsageLimit,
	AiUsageReport,
	AiUsageTotals,
} from "@dashboard/core/ai-usage";
import { IntegrationFailure } from "@dashboard/core/result";
import type { AiUsageAccount } from "@dashboard/platform/repositories/ai-usage-account-repository";
import { Button } from "@dashboard/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@dashboard/ui/components/dropdown-menu";
import { Skeleton } from "@dashboard/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import {
	AlertTriangle,
	Info,
	MoreHorizontal,
	Pencil,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { getAiUsageProvider } from "#/ai-usage/registry";
import { Bars } from "#/components/charts/bars";
import { Segmented } from "#/components/segmented/segmented";
import {
	availableMetrics,
	describeLimit,
	formatRequests,
	formatTokens,
	formatUsd,
	tokensOf,
} from "../format";
import { aiUsageQueries, useRemoveUsageAccount } from "../queries";
import { AccountDialog } from "./account-dialog";

type Metric = "cost" | "tokens" | "requests";

const METRIC_LABEL: Record<Metric, string> = {
	cost: "Cost",
	tokens: "Tokens",
	requests: "Requests",
};

const metricValue = (t: AiUsageTotals, metric: Metric) =>
	metric === "cost"
		? t.costUsd
		: metric === "tokens"
			? tokensOf(t)
			: t.requests;

const formatMetric = (metric: Metric, value: number) =>
	metric === "cost"
		? formatUsd(value)
		: metric === "tokens"
			? `${formatTokens(value)} tokens`
			: `${formatRequests(value)} requests`;

const dayLabel = new Intl.DateTimeFormat(undefined, {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
});

const timeLabel = new Intl.DateTimeFormat(undefined, {
	day: "numeric",
	month: "short",
	hour: "numeric",
	minute: "2-digit",
});

/** One connected account: its periods, limits, daily chart and models. */
export function AccountCard({ account }: { account: AiUsageAccount }) {
	const query = useQuery(aiUsageQueries.report(account));
	const provider = getAiUsageProvider(account.providerId);
	const [editing, setEditing] = useState(false);
	return (
		<section
			aria-label={account.name}
			className="min-w-0 space-y-4 rounded-xl border bg-card p-4 shadow-xs"
		>
			<header className="flex items-start gap-2">
				<div className="min-w-0 flex-1">
					<h2 className="truncate text-base font-semibold">{account.name}</h2>
					<p className="text-xs text-muted-foreground">
						{provider?.label ?? account.providerId}
						{query.dataUpdatedAt > 0 &&
							` · read ${timeLabel.format(query.dataUpdatedAt)}`}
						{query.data?.dataAsOf &&
							` · data up to ${timeLabel.format(query.data.dataAsOf)}`}
					</p>
				</div>
				<Button
					size="icon"
					variant="ghost"
					className="size-8"
					aria-label={`Refresh ${account.name}`}
					disabled={query.isFetching}
					onClick={() => query.refetch()}
				>
					<RefreshCw className={query.isFetching ? "animate-spin" : ""} />
				</Button>
				<AccountMenu account={account} onEdit={() => setEditing(true)} />
			</header>

			{query.isPending ? (
				<div className="space-y-3">
					<Skeleton className="h-16 w-full" />
					<Skeleton className="h-20 w-full" />
				</div>
			) : query.isError ? (
				<AccountError
					error={query.error}
					onRetry={() => query.refetch()}
					onEdit={() => setEditing(true)}
				/>
			) : (
				<Report report={query.data} />
			)}

			<AccountDialog
				open={editing}
				onOpenChange={setEditing}
				account={account}
			/>
		</section>
	);
}

function AccountMenu({
	account,
	onEdit,
}: {
	account: AiUsageAccount;
	onEdit: () => void;
}) {
	const remove = useRemoveUsageAccount();
	const [confirming, setConfirming] = useState(false);
	return (
		<DropdownMenu onOpenChange={(open) => !open && setConfirming(false)}>
			<DropdownMenuTrigger asChild>
				<Button
					size="icon"
					variant="ghost"
					className="size-8"
					aria-label={`Options for ${account.name}`}
				>
					<MoreHorizontal />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem onSelect={onEdit}>
					<Pencil /> Rename or replace key
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					variant="destructive"
					onSelect={(event) => {
						if (!confirming) {
							event.preventDefault();
							setConfirming(true);
							return;
						}
						remove.mutate(account.id);
					}}
				>
					<Trash2 /> {confirming ? "Click again to remove" : "Remove"}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function AccountError({
	error,
	onRetry,
	onEdit,
}: {
	error: unknown;
	onRetry: () => void;
	onEdit: () => void;
}) {
	const info = error instanceof IntegrationFailure ? error.error : undefined;
	const message =
		info?.message ?? (error instanceof Error ? error.message : String(error));
	return (
		<div
			role="alert"
			className="flex flex-wrap items-start gap-3 rounded-lg border border-dashed p-3 text-sm"
		>
			<AlertTriangle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
			<p className="min-w-0 flex-1">{message}</p>
			<div className="flex gap-2">
				{info?.kind === "unauthorized" && (
					<Button size="sm" variant="outline" onClick={onEdit}>
						Replace key
					</Button>
				)}
				<Button size="sm" variant="ghost" onClick={onRetry}>
					Try again
				</Button>
			</div>
		</div>
	);
}

function Report({ report }: { report: AiUsageReport }) {
	const metrics = availableMetrics([
		...report.periods,
		...(report.days ?? []),
		...report.models,
	]);
	const [chosen, setMetric] = useState<Metric | undefined>();
	const metric = chosen && metrics.includes(chosen) ? chosen : metrics[0];
	return (
		<div className="space-y-4">
			<dl
				className="grid gap-2"
				style={{
					gridTemplateColumns: `repeat(${report.periods.length}, minmax(0, 1fr))`,
				}}
			>
				{report.periods.map((period) => (
					<Period
						key={period.id}
						label={period.label}
						totals={period}
						hasCost={metrics.includes("cost")}
					/>
				))}
			</dl>

			{report.limits.length > 0 && (
				<ul className="space-y-2">
					{report.limits.map((limit) => (
						<Limit key={limit.label} limit={limit} />
					))}
				</ul>
			)}

			{metric && (report.days?.length || report.models.length > 0) ? (
				<div className="flex flex-wrap items-center justify-between gap-2">
					{/* Without a chart, the models table below has its own caption. */}
					<p className="text-xs font-medium text-muted-foreground">
						{report.days?.length
							? `Per day (UTC), last ${report.days.length} days`
							: ""}
					</p>
					{metrics.length > 1 && (
						<Segmented
							label="Show"
							value={metric}
							onChange={setMetric}
							options={metrics.map((m) => ({
								value: m,
								label: METRIC_LABEL[m],
							}))}
						/>
					)}
				</div>
			) : null}

			{metric && report.days && report.days.length > 0 && (
				<Bars
					label={`${METRIC_LABEL[metric]} per day`}
					height={64}
					format={(v) => formatMetric(metric, v)}
					bars={report.days.map((d, i, all) => ({
						key: d.day,
						label: dayLabel.format(new Date(`${d.day}T00:00:00Z`)),
						value: metricValue(d, metric) ?? 0,
						partial: i === all.length - 1,
					}))}
				/>
			)}

			{report.models.length > 0 && (
				<ModelTable report={report} metric={metric} />
			)}

			{report.notes.length > 0 && (
				<ul className="space-y-1 text-xs text-muted-foreground">
					{report.notes.map((note) => (
						<li key={note} className="flex gap-1.5">
							<Info className="mt-0.5 size-3 shrink-0" />
							{note}
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

/**
 * One period: the cost as the headline when the account reports cost (a
 * period without any is $0.00, e.g. today before the data arrives), else
 * the requests; the rest on its own lines below.
 */
function Period({
	label,
	totals,
	hasCost,
}: {
	label: string;
	totals: AiUsageTotals;
	hasCost: boolean;
}) {
	const tokens = tokensOf(totals);
	const requests = totals.requests ?? 0;
	const details = [
		hasCost ? `${formatRequests(requests)} requests` : "requests",
		tokens !== undefined ? `${formatTokens(tokens)} tokens` : undefined,
	].filter(Boolean);
	return (
		<div className="min-w-0 rounded-lg bg-muted/40 px-3 py-2">
			<dt className="truncate text-xs text-muted-foreground">{label}</dt>
			<dd className="font-display text-xl font-semibold tracking-tight tabular-nums">
				{hasCost ? formatUsd(totals.costUsd ?? 0) : formatRequests(requests)}
			</dd>
			{details.map((line) => (
				<dd key={line} className="text-xs text-muted-foreground tabular-nums">
					{line}
				</dd>
			))}
		</div>
	);
}

function Limit({ limit }: { limit: AiUsageLimit }) {
	const share =
		limit.total && limit.total > 0
			? Math.min(1, Math.max(0, limit.remaining / limit.total))
			: undefined;
	return (
		<li className="space-y-1 text-sm">
			<div className="flex flex-wrap justify-between gap-x-2">
				<span className="font-medium">{limit.label}</span>
				<span className="text-muted-foreground tabular-nums">
					{describeLimit(limit)}
					{limit.resetsAt && ` · resets ${timeLabel.format(limit.resetsAt)}`}
				</span>
			</div>
			{share !== undefined && (
				// The text above says the same: the bar is for the eye only.
				<div
					aria-hidden
					className="h-1.5 overflow-hidden rounded-full bg-muted"
				>
					<div
						className="h-full rounded-full bg-primary/80"
						style={{ width: `${share * 100}%` }}
					/>
				</div>
			)}
		</li>
	);
}

function ModelTable({
	report,
	metric,
}: {
	report: AiUsageReport;
	metric: Metric | undefined;
}) {
	const columns = availableMetrics(report.models);
	const top = metric
		? Math.max(1, ...report.models.map((m) => metricValue(m, metric) ?? 0))
		: 1;
	return (
		<table className="w-full text-xs tabular-nums">
			<caption className="pb-1 text-left font-medium text-muted-foreground">
				Models, {report.modelsPeriod}
			</caption>
			<thead>
				<tr className="text-muted-foreground">
					<th scope="col" className="pb-1 text-left font-normal">
						Model
					</th>
					{columns.map((c) => (
						<th key={c} scope="col" className="pb-1 text-right font-normal">
							{METRIC_LABEL[c]}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{report.models.map((m) => (
					<tr key={m.model} className="border-t">
						<th
							scope="row"
							className="py-1.5 pr-2 text-left font-normal [overflow-wrap:anywhere]"
						>
							<span className="block">{m.model}</span>
							{metric && (
								<span
									aria-hidden
									className="mt-1 block h-1 rounded-full bg-primary/60"
									style={{
										width: `${((metricValue(m, metric) ?? 0) / top) * 100}%`,
									}}
								/>
							)}
						</th>
						{columns.map((c) => {
							const v = metricValue(m, c);
							return (
								<td
									key={c}
									className="py-1.5 pl-2 text-right whitespace-nowrap"
								>
									{v === undefined
										? "–"
										: c === "cost"
											? formatUsd(v)
											: c === "tokens"
												? formatTokens(v)
												: formatRequests(v)}
								</td>
							);
						})}
					</tr>
				))}
			</tbody>
		</table>
	);
}

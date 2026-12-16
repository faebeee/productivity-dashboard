import type { ReactNode } from "react";

export interface RankedBar {
	key: string;
	label: string;
	value: number;
	/** Shown under the label (e.g. "6 meetings · 4 people"). */
	detail?: string;
	/** Hover text (full title). */
	title?: string;
}

/**
 * Horizontal bars, biggest first: one series, so one hue and no legend.
 * Each row is a list item with its label and value as text, so it reads
 * as a list without the chart too.
 */
export function RankedBars({
	bars,
	format = String,
	limit = 8,
	empty,
	label,
}: {
	bars: readonly RankedBar[];
	format?: (value: number) => string;
	limit?: number;
	empty: ReactNode;
	/** What the bars are, for screen readers. */
	label: string;
}) {
	if (bars.length === 0)
		return <p className="text-sm text-muted-foreground">{empty}</p>;
	const shown = bars.slice(0, limit);
	const max = Math.max(1, ...shown.map((b) => b.value));
	const rest = bars.length - shown.length;
	return (
		<ol aria-label={label} className="space-y-2">
			{shown.map((bar) => (
				<li key={bar.key} title={bar.title ?? bar.label} className="min-w-0">
					<div className="flex items-baseline gap-2 text-sm">
						<span className="min-w-0 flex-1 truncate">{bar.label}</span>
						<span className="shrink-0 text-xs tabular-nums">
							{format(bar.value)}
						</span>
					</div>
					<div className="mt-1 h-1.5 rounded-full bg-muted">
						<div
							className="chart-bar h-1.5 rounded-full bg-primary/80"
							style={{ width: `${Math.max(2, (bar.value / max) * 100)}%` }}
						/>
					</div>
					{bar.detail && (
						<p className="mt-0.5 truncate text-xs text-muted-foreground">
							{bar.detail}
						</p>
					)}
				</li>
			))}
			{rest > 0 && (
				<li className="text-xs text-muted-foreground">and {rest} more</li>
			)}
		</ol>
	);
}

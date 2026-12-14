import { cn } from "@dashboard/ui/lib/utils";
import { useId, useState } from "react";

export interface Bar {
	key: string;
	/** Axis label under the bar ("6 Jan", "Mon"). */
	label: string;
	value: number;
	/** Still running (this week, today): drawn lighter, marked "so far". */
	partial?: boolean;
}

/**
 * Pure: the label for a bar's tooltip and the chart's accessible summary.
 */
export const describeBar = (bar: Bar, format: (v: number) => string) =>
	`${bar.label}: ${format(bar.value)}${bar.partial ? " so far" : ""}`;

/**
 * A small single-series column chart: one hue, thin columns with rounded
 * tops on a shared baseline, a hover/focus tooltip per column and the value
 * of the highlighted column below. Every column is a focusable hit target
 * the full height of the plot, so small values are still easy to hover.
 */
export function Bars({
	bars,
	format = String,
	label,
	height = 72,
}: {
	bars: readonly Bar[];
	format?: (value: number) => string;
	/** What the chart shows, for screen readers ("Merged PRs per week"). */
	label: string;
	height?: number;
}) {
	const [active, setActive] = useState<number | null>(null);
	const id = useId();
	const max = Math.max(1, ...bars.map((b) => b.value));
	const shown = active === null ? null : bars[active];

	return (
		<figure className="m-0">
			<fieldset
				aria-label={label}
				className="relative m-0 flex min-w-0 items-end gap-0.5 border-0 border-b border-border p-0"
				style={{ height }}
				onMouseLeave={() => setActive(null)}
			>
				{bars.map((bar, i) => {
					const pct = (bar.value / max) * 100;
					return (
						<button
							key={bar.key}
							type="button"
							aria-describedby={active === i ? `${id}-tip` : undefined}
							aria-label={describeBar(bar, format)}
							onMouseEnter={() => setActive(i)}
							onFocus={() => setActive(i)}
							onBlur={() => setActive(null)}
							className="group relative flex h-full min-w-0 flex-1 cursor-default items-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
						>
							<span
								className={cn(
									"block w-full rounded-t-[4px] transition-colors",
									bar.partial
										? "border border-b-0 border-dashed border-primary bg-primary/25"
										: "bg-primary/80 group-hover:bg-primary",
									active === i && "bg-primary",
								)}
								// A zero still shows a hairline on the baseline.
								style={{ height: bar.value > 0 ? `max(${pct}%, 3px)` : 1 }}
							/>
						</button>
					);
				})}
			</fieldset>
			{/* The ends, plus the highlighted column under its bar: full labels, never squeezed. */}
			<div className="relative mt-1 h-3.5 text-[10px] leading-none text-muted-foreground tabular-nums">
				{bars.map((bar, i) => {
					const end = i === 0 || i === bars.length - 1;
					const crowded =
						end && active !== null && active !== i && Math.abs(active - i) < 4;
					if (!(end || active === i) || crowded) return null;
					const anchor =
						i === 0
							? { left: 0 }
							: i === bars.length - 1
								? { right: 0 }
								: {
										left: `${((i + 0.5) / bars.length) * 100}%`,
										transform: "translateX(-50%)",
									};
					return (
						<span
							key={bar.key}
							className="absolute top-0 whitespace-nowrap"
							style={anchor}
						>
							{bar.label}
						</span>
					);
				})}
			</div>
			<figcaption
				id={`${id}-tip`}
				aria-live="polite"
				className="h-4 text-xs text-muted-foreground tabular-nums"
			>
				{shown ? describeBar(shown, format) : ""}
			</figcaption>
		</figure>
	);
}

import { cn } from "@dashboard/ui/lib/utils";
import { useState } from "react";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Opacity steps of the one hue, light → dark (0 = empty cell). */
const STEPS = [
	"bg-primary/15",
	"bg-primary/35",
	"bg-primary/55",
	"bg-primary/75",
	"bg-primary",
];

/** Pure: the step (0–5) of a value, 0 for nothing, by its share of the max. */
export function heatStep(value: number, max: number): number {
	if (value <= 0 || max <= 0) return 0;
	return Math.min(STEPS.length, Math.ceil((value / max) * STEPS.length));
}

/** Pure: the hours to show: those with data, widened to `minFrom`–`minTo`. */
export function visibleHours(
	grid: readonly (readonly number[])[],
	minFrom: number,
	minTo: number,
): number[] {
	let from = minFrom;
	let to = minTo;
	for (const row of grid)
		row.forEach((v, h) => {
			if (v > 0) {
				from = Math.min(from, h);
				to = Math.max(to, h + 1);
			}
		});
	return Array.from({ length: to - from }, (_, i) => from + i);
}

/**
 * Weekday × hour heatmap (Monday first): one sequential hue, darker = more.
 * A real table, so screen readers read every cell; hovering or focusing a
 * cell shows its value below.
 */
export function HourHeatmap({
	grid,
	label,
	format,
	hours: [minFrom, minTo] = [8, 18],
}: {
	/** 7 rows (Monday first) × 24 hours. */
	grid: readonly (readonly number[])[];
	label: string;
	format: (value: number) => string;
	/** Hours always shown, even when empty (your workday). */
	hours?: [number, number];
}) {
	const [active, setActive] = useState<{ day: number; hour: number } | null>(
		null,
	);
	const max = Math.max(0, ...grid.flat());
	const hours = visibleHours(grid, minFrom, minTo);
	const describe = (day: number, hour: number) =>
		`${DAYS[day]} ${String(hour).padStart(2, "0")}:00–${String(hour + 1).padStart(2, "0")}:00: ${format(grid[day]?.[hour] ?? 0)}`;
	// Weekend rows only when something happened on them.
	const days = DAYS.map((_, i) => i).filter(
		(i) => i < 5 || (grid[i] ?? []).some((v) => v > 0),
	);

	return (
		<figure className="m-0 min-w-0">
			<div className="overflow-x-auto">
				<table
					aria-label={label}
					className="border-separate border-spacing-[2px] text-[10px] text-muted-foreground tabular-nums"
					onMouseLeave={() => setActive(null)}
				>
					<thead>
						<tr>
							<th scope="col" className="sr-only">
								Day
							</th>
							{hours.map((h) => (
								<th
									key={h}
									scope="col"
									className="h-4 w-5 min-w-5 p-0 text-left font-normal"
								>
									{h % 3 === 0 ? String(h).padStart(2, "0") : ""}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{days.map((day) => (
							<tr key={day}>
								<th scope="row" className="pr-1.5 text-left font-normal">
									{DAYS[day]}
								</th>
								{hours.map((hour) => {
									const value = grid[day]?.[hour] ?? 0;
									const step = heatStep(value, max);
									const on = active?.day === day && active.hour === hour;
									return (
										<td
											key={hour}
											// biome-ignore lint/a11y/noNoninteractiveTabindex: focus shows the value
											tabIndex={0}
											aria-label={describe(day, hour)}
											onMouseEnter={() => setActive({ day, hour })}
											onFocus={() => setActive({ day, hour })}
											className={cn(
												"h-5 w-5 min-w-5 rounded-[3px] p-0 outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
												step === 0 ? "bg-muted/60" : STEPS[step - 1],
												on && "ring-2 ring-foreground/70",
											)}
										/>
									);
								})}
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<figcaption className="mt-1 flex items-center justify-between gap-3 text-xs text-muted-foreground tabular-nums">
				<span aria-live="polite" className="h-4 truncate">
					{active ? describe(active.day, active.hour) : ""}
				</span>
				<span className="flex shrink-0 items-center gap-1" aria-hidden>
					Less
					<span className="size-2.5 rounded-[2px] bg-muted/60" />
					{STEPS.map((s) => (
						<span key={s} className={cn("size-2.5 rounded-[2px]", s)} />
					))}
					More
				</span>
			</figcaption>
		</figure>
	);
}

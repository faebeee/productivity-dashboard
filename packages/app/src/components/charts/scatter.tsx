import { useId, useState } from "react";

export interface ScatterPoint {
	key: string;
	x: number;
	y: number;
	/** Shown in the tooltip line. */
	label: string;
	href?: string;
}

/** Pure: a log10 scale from [min, max] to [0, 1] (values below 1 sit at 1). */
export function logScale(min: number, max: number) {
	const lo = Math.log10(Math.max(1, min));
	const hi = Math.max(lo + 1, Math.log10(Math.max(1, max)));
	return (v: number) => (Math.log10(Math.max(1, v)) - lo) / (hi - lo);
}

/** Pure: the ticks (powers of ten, or given ones) inside [min, max]. */
export function logTicks(
	min: number,
	max: number,
	candidates: readonly number[],
): number[] {
	return candidates.filter(
		(t) => t >= Math.max(1, min) && t <= Math.max(1, max) * 1.0001,
	);
}

const W = 560;
const H = 220;
const PAD = { left: 40, right: 12, top: 10, bottom: 22 };

/**
 * One series of points on log–log axes. 8px dots with a 2px surface ring;
 * hovering anywhere picks the nearest point (no pinpoint targets), and its
 * label shows below. Points are links when they have an `href`.
 */
export function Scatter({
	points,
	label,
	x,
	y,
}: {
	points: readonly ScatterPoint[];
	label: string;
	x: { label: string; ticks: readonly number[]; format: (v: number) => string };
	y: { label: string; ticks: readonly number[]; format: (v: number) => string };
}) {
	const id = useId();
	const [active, setActive] = useState<number | null>(null);
	const xs = points.map((p) => p.x);
	const ys = points.map((p) => p.y);
	const xMin = Math.min(...xs);
	const xMax = Math.max(...xs, 10);
	const yMin = Math.min(...ys);
	const yMax = Math.max(...ys, 10);
	const sx = logScale(xMin, xMax);
	const sy = logScale(yMin, yMax);
	const px = (v: number) => PAD.left + sx(v) * (W - PAD.left - PAD.right);
	const py = (v: number) => H - PAD.bottom - sy(v) * (H - PAD.top - PAD.bottom);

	const nearest = (clientX: number, clientY: number, svg: SVGSVGElement) => {
		const box = svg.getBoundingClientRect();
		const mx = ((clientX - box.left) / box.width) * W;
		const my = ((clientY - box.top) / box.height) * H;
		let best: number | null = null;
		let bestDist = 24 ** 2;
		points.forEach((p, i) => {
			const d = (px(p.x) - mx) ** 2 + (py(p.y) - my) ** 2;
			if (d < bestDist) {
				best = i;
				bestDist = d;
			}
		});
		return best;
	};
	const shown = active === null ? null : points[active];

	return (
		<figure className="m-0 min-w-0">
			<svg
				viewBox={`0 0 ${W} ${H}`}
				className="h-auto w-full text-muted-foreground"
				role="img"
				aria-labelledby={`${id}-title`}
				onMouseMove={(e) =>
					setActive(nearest(e.clientX, e.clientY, e.currentTarget))
				}
				onMouseLeave={() => setActive(null)}
			>
				<title id={`${id}-title`}>{label}</title>
				{logTicks(yMin, yMax, y.ticks).map((t) => (
					<g key={`y${t}`}>
						<line
							x1={PAD.left}
							x2={W - PAD.right}
							y1={py(t)}
							y2={py(t)}
							className="stroke-border"
							strokeWidth={1}
						/>
						<text
							x={PAD.left - 6}
							y={py(t)}
							dy="0.32em"
							textAnchor="end"
							className="fill-current text-[10px]"
						>
							{y.format(t)}
						</text>
					</g>
				))}
				{logTicks(xMin, xMax, x.ticks).map((t) => (
					<text
						key={`x${t}`}
						x={px(t)}
						y={H - 6}
						textAnchor="middle"
						className="fill-current text-[10px]"
					>
						{x.format(t)}
					</text>
				))}
				{points.map((p, i) => (
					<circle
						key={p.key}
						cx={px(p.x)}
						cy={py(p.y)}
						r={active === i ? 5.5 : 4}
						className={
							active === i
								? "fill-primary stroke-card"
								: "fill-primary/70 stroke-card"
						}
						strokeWidth={2}
					/>
				))}
			</svg>
			<figcaption className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
				<span aria-live="polite" className="min-h-4 min-w-0 truncate">
					{shown
						? `${shown.label}: ${x.format(shown.x)}, ${y.format(shown.y)}`
						: ""}
				</span>
				<span className="shrink-0">
					{x.label} → · {y.label} ↑
				</span>
			</figcaption>
		</figure>
	);
}

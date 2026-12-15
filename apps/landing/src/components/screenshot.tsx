import { cn } from "@dashboard/ui/lib/utils";
import type { Screen } from "../content";

/** The captures are 2400×1500 (a 1440×900 window at 2x, scaled). */
const WIDTH = 2400;
const HEIGHT = 1500;

/**
 * A screenshot of the app in this page's colour mode: both are in the page,
 * the other one is hidden (and, being lazy, never downloaded).
 */
export function Screenshot({
	screen,
	priority = false,
	className,
}: {
	screen: Screen;
	/** The first picture on the page: load it right away. */
	priority?: boolean;
	className?: string;
}) {
	const loading = priority ? "eager" : "lazy";
	const fetchPriority = priority ? "high" : "auto";
	return (
		<div
			className={cn(
				"overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04),0_24px_48px_-24px_rgb(0_0_0/0.25)]",
				className,
			)}
		>
			<img
				src={`/screens/light/${screen.name}.webp`}
				alt={screen.alt}
				width={WIDTH}
				height={HEIGHT}
				loading={loading}
				fetchPriority={fetchPriority}
				decoding="async"
				className="block h-auto w-full dark:hidden"
			/>
			<img
				src={`/screens/dark/${screen.name}.webp`}
				alt={screen.alt}
				width={WIDTH}
				height={HEIGHT}
				loading={loading}
				fetchPriority={fetchPriority}
				decoding="async"
				className="hidden h-auto w-full dark:block"
			/>
		</div>
	);
}

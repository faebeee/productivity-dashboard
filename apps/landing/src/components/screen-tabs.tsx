import { cn } from "@dashboard/ui/lib/utils";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import type { DayTab } from "../content";
import { Screenshot } from "./screenshot";

/** Tabs that switch a text and its screenshot (arrow keys move between them). */
export function ScreenTabs({ tabs, label }: { tabs: DayTab[]; label: string }) {
	const [active, setActive] = useState(0);
	const id = useId();
	const buttons = useRef<(HTMLButtonElement | null)[]>([]);
	const current = tabs[active] ?? tabs[0];
	if (!current) return null;

	const onKeyDown = (event: KeyboardEvent) => {
		const step =
			event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
		if (!step) return;
		event.preventDefault();
		const next = (active + step + tabs.length) % tabs.length;
		setActive(next);
		buttons.current[next]?.focus();
	};

	return (
		<div>
			<div
				role="tablist"
				aria-label={label}
				onKeyDown={onKeyDown}
				className="inline-flex rounded-lg border bg-muted/50 p-0.5"
			>
				{tabs.map((tab, i) => (
					<button
						key={tab.label}
						ref={(el) => {
							buttons.current[i] = el;
						}}
						type="button"
						role="tab"
						id={`${id}-tab-${i}`}
						aria-selected={i === active}
						aria-controls={`${id}-panel`}
						tabIndex={i === active ? 0 : -1}
						onClick={() => setActive(i)}
						className={cn(
							"rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
							i === active
								? "bg-background font-medium text-foreground shadow-xs"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						{tab.label}
					</button>
				))}
			</div>
			<div
				role="tabpanel"
				id={`${id}-panel`}
				aria-labelledby={`${id}-tab-${active}`}
				className="mt-4"
			>
				<p className="max-w-xl text-pretty text-muted-foreground">
					{current.body}
				</p>
				<Screenshot screen={current.screen} className="mt-6" />
			</div>
		</div>
	);
}

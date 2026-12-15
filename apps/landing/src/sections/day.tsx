import { Check } from "lucide-react";
import { ScreenTabs } from "../components/screen-tabs";
import { Screenshot } from "../components/screenshot";
import { DAY } from "../content";

/**
 * The working day as a timeline, like the app's own "Your day": the time on
 * the left, a line with a dot per stop, the stop beside it.
 */
export function Day() {
	return (
		<section id="day" className="px-6 py-20 md:py-28">
			<div className="mx-auto max-w-6xl">
				<h2 className="mb-14 max-w-2xl font-display text-3xl font-semibold tracking-tight text-balance md:text-4xl">
					A working day with it
				</h2>
				<ol>
					{DAY.map((stop, index) => (
						<li
							key={stop.time}
							className="grid gap-x-10 md:grid-cols-[7.5rem_minmax(0,1fr)]"
						>
							<p className="pb-2 font-display text-xl font-semibold tabular-nums md:pt-0.5 md:pb-0 md:text-right md:text-2xl">
								<time>{stop.time}</time>
							</p>
							<div
								className={
									index === DAY.length - 1
										? "relative border-l border-transparent pb-2 pl-8 md:pl-10"
										: "relative border-l pb-16 pl-8 md:pb-20 md:pl-10"
								}
							>
								<span
									aria-hidden
									className="absolute top-2 -left-[6px] size-[11px] rounded-full bg-primary ring-4 ring-background"
								/>
								<h3 className="text-xl font-semibold tracking-tight text-balance md:text-2xl">
									{stop.title}
								</h3>
								{stop.body && (
									<p className="mt-3 max-w-xl text-pretty text-muted-foreground">
										{stop.body}
									</p>
								)}
								{stop.points && (
									<ul className="mt-5 max-w-xl space-y-2.5">
										{stop.points.map((point) => (
											<li key={point} className="flex gap-3 text-sm">
												<Check className="mt-0.5 size-4 shrink-0 text-primary" />
												{point}
											</li>
										))}
									</ul>
								)}
								{stop.screen && (
									<Screenshot screen={stop.screen} className="mt-8" />
								)}
								{stop.tabs && (
									<div className={stop.body ? "mt-6" : "mt-4"}>
										<ScreenTabs tabs={stop.tabs} label={stop.title} />
									</div>
								)}
							</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}

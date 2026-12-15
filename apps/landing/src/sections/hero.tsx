import { buttonVariants } from "@dashboard/ui/components/button";
import { Download } from "lucide-react";
import { Screenshot } from "../components/screenshot";
import { DOWNLOAD_URL, SOURCES, TODAY_SCREEN, VERSION } from "../content";

export function Hero() {
	return (
		<section id="top" className="px-6 pt-16 pb-12 md:pt-24">
			<div className="mx-auto max-w-6xl">
				<h1 className="max-w-3xl font-display text-4xl font-semibold tracking-tight text-balance md:text-6xl md:leading-[1.05]">
					All your work on one calm page
				</h1>
				<p className="mt-6 max-w-2xl text-lg text-pretty text-muted-foreground md:text-xl">
					Pull requests, tickets, mail, meetings, errors and outages from nine
					tools, in one desktop app. It shows what needs you now, plans your day
					around your meetings and writes your standup.
				</p>
				<div className="mt-9 flex flex-wrap items-center gap-3">
					<a href={DOWNLOAD_URL} className={buttonVariants({ size: "lg" })}>
						<Download />
						Download for macOS
					</a>
					<a
						href="#get-started"
						className={buttonVariants({ size: "lg", variant: "outline" })}
					>
						Build it yourself
					</a>
					<span className="text-sm text-muted-foreground">
						Version {VERSION}, for Apple silicon and Intel
					</span>
				</div>
			</div>
			<div className="mx-auto mt-14 max-w-7xl">
				<Screenshot screen={TODAY_SCREEN} priority />
				<ul
					aria-label="Works with"
					className="mt-8 flex flex-wrap justify-center gap-x-7 gap-y-3 text-sm text-muted-foreground"
				>
					{SOURCES.map(({ name, icon: Icon, what }) => (
						<li key={name} className="flex items-center gap-1.5" title={what}>
							<Icon className="size-4" />
							{name}
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}

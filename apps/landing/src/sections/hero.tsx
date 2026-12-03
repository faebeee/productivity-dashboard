import { buttonVariants } from "@dashboard/ui/components/button";
import { ArrowRight } from "lucide-react";
import { AppPreview } from "../components/app-preview";
import { SOURCES } from "../content";

export function Hero() {
	return (
		<section
			id="top"
			className="relative overflow-hidden px-6 pt-20 pb-16 md:pt-28"
		>
			{/* Soft glow in the theme's main colour. */}
			<div
				aria-hidden
				className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-96 max-w-3xl rounded-full bg-primary/15 blur-3xl"
			/>
			<div className="relative mx-auto max-w-6xl text-center">
				<p className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground shadow-xs">
					<span className="size-1.5 rounded-full bg-primary" />
					Local-first desktop app for macOS, Windows and Linux
				</p>
				<h1 className="mx-auto max-w-4xl font-display text-4xl font-semibold tracking-tight text-balance md:text-6xl">
					All your work on one calm page
				</h1>
				<p className="mx-auto mt-6 max-w-2xl text-lg text-pretty text-muted-foreground md:text-xl">
					Pull requests, tickets, mail, meetings and errors from six tools, in
					one place. And a single view that shows only what needs you soon.
				</p>
				<div className="mt-9 flex flex-wrap justify-center gap-3">
					<a href="#get-started" className={buttonVariants({ size: "lg" })}>
						Get started
						<ArrowRight />
					</a>
					<a
						href="#features"
						className={buttonVariants({ size: "lg", variant: "outline" })}
					>
						See what it does
					</a>
				</div>
				<ul
					aria-label="Works with"
					className="mt-10 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground"
				>
					{SOURCES.map(({ name, icon: Icon }) => (
						<li key={name} className="flex items-center gap-1.5">
							<Icon className="size-4" />
							{name}
						</li>
					))}
				</ul>
				<AppPreview className="mx-auto mt-16 max-w-5xl" />
				<p className="mt-3 text-xs text-muted-foreground">
					Illustration with sample data. Switch the theme at the top to see it
					change.
				</p>
			</div>
		</section>
	);
}

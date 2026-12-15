import { Screenshot } from "../components/screenshot";
import { MORE_FEATURES, PALETTE_SCREEN } from "../content";

export function More() {
	return (
		<section className="border-y bg-muted/40 px-6 py-20 md:py-28">
			<div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:items-start">
				<div>
					<h2 className="font-display text-3xl font-semibold tracking-tight text-balance md:text-4xl">
						Everything is a keystroke away
					</h2>
					<p className="mt-4 max-w-xl text-lg text-pretty text-muted-foreground">
						⌘K searches pages, urgent items, your work and releases, and runs
						actions: join the next call, snooze everything for an hour, add a
						note to Today. ⌃⌥Space captures a thought from anywhere, even with
						the app in the background.
					</p>
					<dl className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2">
						{MORE_FEATURES.map(({ icon: Icon, title, body }) => (
							<div key={title}>
								<dt className="flex items-center gap-2 font-semibold">
									<Icon className="size-4 text-primary" />
									{title}
								</dt>
								<dd className="mt-1.5 text-sm text-pretty text-muted-foreground">
									{body}
								</dd>
							</div>
						))}
					</dl>
				</div>
				<Screenshot screen={PALETTE_SCREEN} className="lg:sticky lg:top-24" />
			</div>
		</section>
	);
}

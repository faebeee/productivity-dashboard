import { Siren } from "lucide-react";
import { Section } from "../components/section";
import { SOURCES, URGENT_RULES } from "../content";

export function Urgent() {
	return (
		<Section
			id="urgent"
			eyebrow="Urgent"
			title="Only what needs you soon"
			lead="Every source knows when something can't wait. Those items land in one list, with a live count in the sidebar, the menu bar and on the Dock. Done or snooze them, and they stay quiet until they escalate."
		>
			<div className="grid gap-10 lg:grid-cols-2 lg:items-start">
				<ol className="space-y-3">
					{URGENT_RULES.map((rule) => (
						<li
							key={rule.source}
							className="flex gap-4 rounded-xl border bg-card p-4 shadow-xs"
						>
							<span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive dark:text-destructive-foreground">
								<Siren className="size-4" />
							</span>
							<div>
								<p className="font-semibold">{rule.source}</p>
								<p className="text-sm text-muted-foreground">{rule.when}</p>
							</div>
						</li>
					))}
				</ol>
				<div className="rounded-xl border bg-card p-6 shadow-xs">
					<h3 className="font-semibold">Connected in minutes</h3>
					<p className="mt-1.5 text-sm text-muted-foreground">
						A guided setup walks you through each provider, with links and
						values to copy. You sign in through your normal browser.
					</p>
					<ul className="mt-5 divide-y">
						{SOURCES.map(({ name, icon: Icon, what }) => (
							<li key={name} className="flex items-center gap-3 py-2.5">
								<Icon className="size-4 text-primary" />
								<span className="text-sm font-medium">{name}</span>
								<span className="ml-auto text-right text-xs text-muted-foreground">
									{what}
								</span>
							</li>
						))}
					</ul>
					<p className="mt-4 text-xs text-muted-foreground">
						The rules are yours to change in Preferences.
					</p>
				</div>
			</div>
		</Section>
	);
}

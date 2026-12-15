import { Section } from "../components/section";
import { PRIVACY_POINTS } from "../content";

export function Privacy() {
	return (
		<Section
			id="privacy"
			title="Your data stays on your computer"
			lead="Local-first and read-only: the app is a window onto your tools, not another place your work is copied to."
			className="border-t"
		>
			<ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
				{PRIVACY_POINTS.map(({ icon: Icon, title, body }) => (
					<li key={title} className="border-t pt-5">
						<Icon className="size-5 text-primary" />
						<h3 className="mt-3 font-semibold">{title}</h3>
						<p className="mt-1.5 text-sm text-pretty text-muted-foreground">
							{body}
						</p>
					</li>
				))}
			</ul>
		</Section>
	);
}

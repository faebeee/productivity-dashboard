import { Sparkles } from "lucide-react";
import { Section } from "../components/section";
import { AI_FEATURES, AI_PROVIDERS } from "../content";

export function Ai() {
	return (
		<Section
			id="ai"
			eyebrow="AI, optional"
			title="Help with the writing, on your terms"
			lead="Pick a model, or none at all. Each feature sends only what its page shows, only when you press its button, and keeps the result until your input changes."
		>
			<div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
				<div className="grid gap-4 sm:grid-cols-2">
					{AI_FEATURES.map((feature) => (
						<article
							key={feature.title}
							className="rounded-xl border bg-card p-5 shadow-xs"
						>
							<Sparkles className="mb-3 size-4 text-primary" />
							<h3 className="font-semibold">{feature.title}</h3>
							<p className="mt-1.5 text-sm text-muted-foreground">
								{feature.body}
							</p>
						</article>
					))}
				</div>
				<aside className="rounded-xl border bg-card p-5 shadow-xs">
					<h3 className="font-semibold">Bring your own model</h3>
					<ul className="mt-4 space-y-3">
						{AI_PROVIDERS.map((provider) => (
							<li key={provider.name} className="text-sm">
								<span className="font-medium">{provider.name}</span>
								<span className="block text-muted-foreground">
									{provider.note}
								</span>
							</li>
						))}
					</ul>
					<p className="mt-5 border-t pt-4 text-xs text-muted-foreground">
						Answers are shown as plain text and never trigger actions. Still
						read them before you share them.
					</p>
				</aside>
			</div>
		</Section>
	);
}

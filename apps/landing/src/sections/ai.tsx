import { Screenshot } from "../components/screenshot";
import { Section } from "../components/section";
import { AI_FEATURES, AI_PROVIDERS, AI_USAGE_SCREEN } from "../content";

export function Ai() {
	return (
		<Section
			id="ai"
			title="AI when you want it, on your terms"
			lead="Pick a model, or none at all. Each feature sends only what its page shows, only when you press its button, and keeps the result until your input changes."
		>
			<div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_18rem]">
				<dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
					{AI_FEATURES.map((feature) => (
						<div key={feature.title} className="border-t pt-5">
							<dt className="font-semibold">{feature.title}</dt>
							<dd className="mt-1.5 text-sm text-pretty text-muted-foreground">
								{feature.body}
							</dd>
						</div>
					))}
				</dl>
				<aside className="border-t pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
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
					<p className="mt-5 text-xs text-muted-foreground">
						Answers are shown as plain text and never trigger actions. Read them
						before you share them.
					</p>
				</aside>
			</div>

			<div className="mt-20 grid gap-10 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
				<div>
					<h3 className="text-xl font-semibold tracking-tight md:text-2xl">
						See what your AI accounts use
					</h3>
					<p className="mt-3 text-pretty text-muted-foreground">
						Follow Claude, Ollama Cloud and GitHub Copilot accounts, as many as
						you have: cost, tokens and requests per day and model, and what's
						left of your plan. Read straight from each provider, with its own
						read-only key.
					</p>
				</div>
				<Screenshot screen={AI_USAGE_SCREEN} />
			</div>
		</Section>
	);
}

import { FeatureCard, Section } from "../components/section";
import { FEATURES } from "../content";

export function Features() {
	return (
		<Section
			id="features"
			eyebrow="Features"
			title="Plan the day, review it, move on"
			lead="Built around the rhythm of a working day: a briefing in the morning, a clear list while you work, and a standup that writes itself."
			className="bg-muted/40"
		>
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{FEATURES.map((feature) => (
					<FeatureCard key={feature.title} {...feature} />
				))}
			</div>
		</Section>
	);
}

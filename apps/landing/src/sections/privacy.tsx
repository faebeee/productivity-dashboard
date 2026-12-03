import { FeatureCard, Section } from "../components/section";
import { PRIVACY_POINTS } from "../content";

export function Privacy() {
	return (
		<Section
			id="privacy"
			eyebrow="Privacy"
			title="Your work stays on your computer"
			lead="There is no cloud service behind the app. Your data goes straight from each provider to your machine, and stays there."
			className="bg-muted/40"
		>
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{PRIVACY_POINTS.map((point) => (
					<FeatureCard key={point.title} {...point} />
				))}
			</div>
		</Section>
	);
}

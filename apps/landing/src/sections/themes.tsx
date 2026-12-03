import { ThemePicker } from "@dashboard/ui/appearance/theme-picker";
import { THEMES } from "@dashboard/ui/appearance/themes";
import { Section } from "../components/section";

export function Themes() {
	return (
		<Section
			id="themes"
			eyebrow="Themes"
			title={`${THEMES.length} looks, each in light and dark`}
			lead="From quiet and neutral to neon. Pick one below: this page switches with it, just like the app does."
		>
			<ThemePicker />
		</Section>
	);
}

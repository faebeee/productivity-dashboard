import { ThemePicker } from "@dashboard/ui/appearance/theme-picker";
import { THEMES } from "@dashboard/ui/appearance/themes";
import { Section } from "../components/section";

export function Themes() {
	return (
		<Section
			id="themes"
			title={`${THEMES.length} looks, each in light and dark`}
			lead="From quiet and neutral to neon. Pick one: this page switches with it, just like the app. The screenshots show the default look in your colour mode."
			className="border-t"
		>
			<ThemePicker />
		</Section>
	);
}

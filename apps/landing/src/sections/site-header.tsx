import {
	appearance,
	type ColorMode,
	useAppearance,
} from "@dashboard/ui/appearance/appearance";
import { THEMES } from "@dashboard/ui/appearance/themes";
import { buttonVariants } from "@dashboard/ui/components/button";
import { cn } from "@dashboard/ui/lib/utils";
import { Monitor, Moon, Sun } from "lucide-react";
import { NAV_LINKS, PRODUCT } from "../content";

const MODE_ICONS: Record<ColorMode, typeof Sun> = {
	system: Monitor,
	light: Sun,
	dark: Moon,
};
const NEXT_MODE: Record<ColorMode, ColorMode> = {
	system: "light",
	light: "dark",
	dark: "system",
};

export function SiteHeader() {
	const { theme, mode } = useAppearance();
	const ModeIcon = MODE_ICONS[mode];

	return (
		<header className="sticky top-0 z-50 border-b bg-background/75 backdrop-blur-md">
			<div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6">
				<a href="#top" className="flex items-center gap-2 font-semibold">
					<span className="grid size-7 place-items-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
						PD
					</span>
					<span className="hidden sm:inline">{PRODUCT}</span>
				</a>
				<nav aria-label="Sections" className="hidden gap-5 text-sm md:flex">
					{NAV_LINKS.map((link) => (
						<a
							key={link.href}
							href={link.href}
							className="text-muted-foreground transition-colors hover:text-foreground"
						>
							{link.label}
						</a>
					))}
				</nav>
				<div className="ml-auto flex items-center gap-2">
					<label className="sr-only" htmlFor="theme-select">
						Theme
					</label>
					<select
						id="theme-select"
						value={theme}
						onChange={(e) =>
							appearance.setTheme(e.target.value as typeof theme)
						}
						className="h-8 rounded-md border bg-background px-2 text-sm"
					>
						{THEMES.map((t) => (
							<option key={t.id} value={t.id}>
								{t.name}
							</option>
						))}
					</select>
					<button
						type="button"
						onClick={() => appearance.setMode(NEXT_MODE[mode])}
						className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
						aria-label={`Colour mode: ${mode}. Switch to ${NEXT_MODE[mode]}`}
						title={`Colour mode: ${mode}`}
					>
						<ModeIcon />
					</button>
					<a
						href="#get-started"
						className={cn(
							buttonVariants({ size: "sm" }),
							"hidden sm:inline-flex",
						)}
					>
						Download
					</a>
				</div>
			</div>
		</header>
	);
}

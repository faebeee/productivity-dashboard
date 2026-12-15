import { Ai } from "./sections/ai";
import { Day } from "./sections/day";
import { GetStarted } from "./sections/get-started";
import { Hero } from "./sections/hero";
import { More } from "./sections/more";
import { Privacy } from "./sections/privacy";
import { SiteFooter } from "./sections/site-footer";
import { SiteHeader } from "./sections/site-header";
import { Themes } from "./sections/themes";

/** The page, top to bottom. Each section is self-contained. */
export function App() {
	return (
		<>
			<SiteHeader />
			<main>
				<Hero />
				<Day />
				<More />
				<Ai />
				<Privacy />
				<Themes />
				<GetStarted />
			</main>
			<SiteFooter />
		</>
	);
}

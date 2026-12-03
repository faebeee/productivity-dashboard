import { Ai } from "./sections/ai";
import { Features } from "./sections/features";
import { GetStarted } from "./sections/get-started";
import { Hero } from "./sections/hero";
import { Privacy } from "./sections/privacy";
import { SiteFooter } from "./sections/site-footer";
import { SiteHeader } from "./sections/site-header";
import { Themes } from "./sections/themes";
import { Urgent } from "./sections/urgent";

/** The page, top to bottom. Each section is self-contained. */
export function App() {
	return (
		<>
			<SiteHeader />
			<main>
				<Hero />
				<Urgent />
				<Features />
				<Ai />
				<Privacy />
				<Themes />
				<GetStarted />
			</main>
			<SiteFooter />
		</>
	);
}

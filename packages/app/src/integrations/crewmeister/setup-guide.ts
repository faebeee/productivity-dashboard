import type { SetupGuide } from "@dashboard/core/integration";

export const crewmeisterSetupGuide: SetupGuide = {
	steps: [
		{
			title: "How signing in works",
			text: "Crewmeister has no personal API tokens, so you sign in with the email and password you use for Crewmeister.\n\nYour password is sent once, straight to Crewmeister's sign-in endpoint, and is never stored. The app keeps only the session it gets back, encrypted on this computer. It reads your stamps, hours, balances and absences with it, and never clocks in or out or changes anything for you.",
			links: [{ label: "Crewmeister", url: "https://app.crewmeister.com" }],
		},
		{
			title: "Signing in with Google or Microsoft?",
			text: "If you sign in to Crewmeister through Google, Microsoft or another single sign-on, set a password first under your Crewmeister profile, then use it here.",
		},
	],
};

import type { SetupGuide } from "@dashboard/core/integration";

export const vercelSetupGuide: SetupGuide = {
	steps: [
		{
			title: "Create an access token",
			text: "In Vercel, open Account Settings → Tokens and create a token. Any name works.",
			links: [
				{
					label: "Vercel tokens",
					url: "https://vercel.com/account/settings/tokens",
				},
			],
			copy: [{ label: "Token name", value: "Productivity Dashboard" }],
		},
		{
			title: "Choose its scope and expiry",
			text: "Under Scope, pick the team your projects are in (your personal projects live in a team too, e.g. “yourname's projects”). Pick an expiry you're comfortable with; when it runs out, paste a new token here.\n\nVercel tokens can't be made read-only. The app only ever reads with it: the token vault sends it with GET requests to the account, teams, projects and deployments endpoints, and nowhere else.",
		},
		{
			title: "Copy the token",
			text: "Copy the token right away: Vercel shows it only once. You'll paste it in the next step; it's stored encrypted on this computer and never shown again.",
		},
	],
};

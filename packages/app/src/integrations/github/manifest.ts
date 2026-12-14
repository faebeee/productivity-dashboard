import type { IntegrationManifest } from "@dashboard/core/integration";
import {
	GitPullRequest,
	GitPullRequestDraft,
	PlayCircle,
	ShieldAlert,
} from "lucide-react";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { createWorkItemWidget } from "#/components/widget-kit/create-work-item-widget";
import { GITHUB_ID } from "./constants";
import { githubQueries } from "./queries";
import { githubSetupGuide } from "./setup-guide";

// Loaded when first shown: kept out of the app's startup code.
const DependabotWidget = lazyComponent(() =>
	import("./dependabot-view").then((m) => m.DependabotWidget),
);
const GitHubDetailView = lazyComponent(() =>
	import("./detail-view").then((m) => m.GitHubDetailView),
);
const GitHubOverview = lazyComponent(() =>
	import("./overview").then((m) => m.GitHubOverview),
);
const WorkflowRunsWidget = lazyComponent(() =>
	import("./workflow-runs-view").then((m) => m.WorkflowRunsWidget),
);

export const githubManifest: IntegrationManifest = {
	id: GITHUB_ID,
	name: "GitHub",
	description: "Pull requests waiting for your review and the ones you opened.",
	icon: GitPullRequest,
	accent: "#8250df",
	setup: {
		url: "https://github.com/settings/developers",
		label: "GitHub → Developer settings → OAuth Apps",
	},
	setupGuide: githubSetupGuide,
	details: { Component: GitHubDetailView },
	overview: { Component: GitHubOverview, scoped: true },
	widgets: [
		createWorkItemWidget({
			type: "github.review-requests",
			title: "Review requests",
			description: "Open PRs where your review is requested.",
			integrationId: GITHUB_ID,
			icon: GitPullRequest,
			query: githubQueries.reviewRequests,
			emptyMessage: "No reviews waiting on you.",
		}),
		createWorkItemWidget({
			type: "github.my-pull-requests",
			title: "My pull requests",
			description: "Open PRs you opened or are assigned to.",
			integrationId: GITHUB_ID,
			icon: GitPullRequestDraft,
			scoped: true,
			query: githubQueries.myPullRequests,
			emptyMessage: "No open pull requests for this filter.",
		}),
		{
			type: "github.dependabot",
			title: "Dependabot alerts",
			description:
				"Open security alerts across the repositories you can write to.",
			integrationId: GITHUB_ID,
			icon: ShieldAlert,
			defaultSize: { w: 4, h: 10 },
			minSize: { w: 3, h: 5 },
			Component: DependabotWidget,
		},
		{
			type: "github.workflow-runs",
			title: "Actions",
			description:
				"Currently running and recently completed GitHub Actions workflow runs across your watched repositories.",
			integrationId: GITHUB_ID,
			icon: PlayCircle,
			defaultSize: { w: 4, h: 10 },
			minSize: { w: 3, h: 5 },
			Component: WorkflowRunsWidget,
		},
	],
};

import type { WidgetDefinition } from "@dashboard/core/widget";
import { FolderGit2, GitCompareArrows } from "lucide-react";
import { lazyComponent } from "#/components/lazy/lazy-component";

/** Loaded when first shown, so the app starts with less code. */
const LocalReposWidget = lazyComponent(() =>
	import("./components/widgets").then((m) => m.LocalReposWidget),
);
const LocalChangesWidget = lazyComponent(() =>
	import("./components/widgets").then((m) => m.LocalChangesWidget),
);

/** Built-in widgets about the git repositories in your local folders. */
export function createLocalWidgets(): WidgetDefinition[] {
	return [
		{
			type: "local.repositories",
			title: "Local repositories",
			description:
				"The repositories in your local folders: which branch each is on, commits to push or pull, and whether it has uncommitted changes.",
			icon: FolderGit2,
			defaultSize: { w: 4, h: 8 },
			minSize: { w: 3, h: 4 },
			Component: LocalReposWidget,
		},
		{
			type: "local.changes",
			title: "Uncommitted changes",
			description:
				"Local repositories with open changes: files, lines added and removed, conflicts.",
			icon: GitCompareArrows,
			defaultSize: { w: 4, h: 8 },
			minSize: { w: 3, h: 4 },
			Component: LocalChangesWidget,
		},
	];
}

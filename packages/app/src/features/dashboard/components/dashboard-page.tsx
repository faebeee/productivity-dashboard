import type { WidgetDefinition } from "@dashboard/core/widget";
import type { WorkScope } from "@dashboard/core/work-scope";
import { expireCachedData } from "@dashboard/platform/services";
import { Button } from "@dashboard/ui/components/button";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Pencil, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { WorkScopeProvider } from "#/components/widget-kit/work-scope-context";
import { WorkScopeToggle } from "#/components/widget-kit/work-scope-toggle";
import { queryKeys } from "#/lib/query-keys";
import {
	addWidget,
	applyPositions,
	removeWidget,
	samePositions,
	type WidgetPlacement,
} from "../model";
import { useDashboardLayout } from "../use-dashboard-layout";
import { AddWidgetMenu } from "./add-widget-menu";
import { DashboardGrid } from "./dashboard-grid";
import { ResetLayoutButton } from "./reset-layout-button";
import { WidgetFrame } from "./widget-frame";

interface DashboardPageProps {
	/** Every widget type the user may place. Injected by the app layer. */
	catalog: readonly WidgetDefinition[];
	/** The default layout (new users, "Reset layout"). Injected by the app layer. */
	defaultPlacements?: readonly WidgetPlacement[];
	groupLabel: (integrationId: string | undefined) => string;
	/**
	 * Whether a widget belongs in this context's default layout (its
	 * integration is turned on here, connected or not).
	 */
	isAvailable?: (widget: WidgetDefinition) => boolean;
	/**
	 * Whether a widget can show data now (its integration is set up,
	 * connected and turned on). Others aren't rendered and can't be added;
	 * they stay in the saved layout and come back once it is.
	 */
	isReady?: (widget: WidgetDefinition) => boolean;
	/** Controlled so the app can keep it in the URL. */
	scope: WorkScope;
	onScopeChange: (scope: WorkScope) => void;
}

export function DashboardPage({
	catalog,
	defaultPlacements,
	groupLabel,
	isAvailable,
	isReady,
	scope,
	onScopeChange,
}: DashboardPageProps) {
	const available = useMemo(
		() => (isAvailable ? catalog.filter(isAvailable) : catalog),
		[catalog, isAvailable],
	);
	const { layout, defaultLayout, setLayout, resetLayout, isSaving } =
		useDashboardLayout(available, defaultPlacements);
	const [editing, setEditing] = useState(false);
	const queryClient = useQueryClient();

	const byType = useMemo(
		() => new Map(catalog.map((widget) => [widget.type, widget])),
		[catalog],
	);
	const addable = useMemo(
		() => (isReady ? available.filter(isReady) : available),
		[available, isReady],
	);
	// Unknown types still render (WidgetFrame offers to remove them).
	const visible = useMemo(
		() =>
			layout.filter((item) => {
				const widget = byType.get(item.type);
				return !widget || !isReady || isReady(widget);
			}),
		[layout, byType, isReady],
	);
	const hiddenCount = layout.length - visible.length;

	const refreshAll = async () => {
		await expireCachedData();
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: queryKeys.integrations }),
			queryClient.invalidateQueries({ queryKey: queryKeys.combined }),
		]);
	};

	return (
		<WorkScopeProvider scope={scope}>
			<div className="space-y-4">
				<div className="flex flex-wrap items-center gap-2">
					<WorkScopeToggle value={scope} onChange={onScopeChange} />
					<div className="ml-auto flex flex-wrap items-center gap-2">
						{isSaving && (
							<span className="text-xs text-muted-foreground">Saving…</span>
						)}
						<Button variant="ghost" size="sm" onClick={refreshAll}>
							<RefreshCw /> Refresh
						</Button>
						{editing && (
							<ResetLayoutButton
								disabled={samePositions(layout, defaultLayout)}
								onReset={resetLayout}
							/>
						)}
						{editing && (
							<AddWidgetMenu
								catalog={addable}
								groupLabel={groupLabel}
								onAdd={(widget) => setLayout(addWidget(layout, widget))}
							/>
						)}
						<Button
							variant={editing ? "default" : "outline"}
							size="sm"
							onClick={() => setEditing(!editing)}
						>
							{editing ? <Check /> : <Pencil />}
							{editing ? "Done" : "Edit layout"}
						</Button>
					</div>
				</div>

				{editing && hiddenCount > 0 && visible.length > 0 && (
					<p className="text-xs text-muted-foreground">
						{hiddenCount === 1
							? "1 widget is hidden: its integration isn't connected or is turned off in this context. It comes back once it is."
							: `${hiddenCount} widgets are hidden: their integrations aren't connected or are turned off in this context. They come back once they are.`}
					</p>
				)}

				{layout.length > 0 && visible.length === 0 ? (
					<div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
						Nothing to show yet. Connect your accounts on the{" "}
						<Link
							to="/settings/integrations"
							className="font-medium text-foreground underline underline-offset-2"
						>
							Integrations
						</Link>{" "}
						page, or turn them on for this context in{" "}
						<Link
							to="/settings/preferences/contexts"
							className="font-medium text-foreground underline underline-offset-2"
						>
							Contexts
						</Link>
						.
					</div>
				) : layout.length === 0 ? (
					<div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
						Your dashboard is empty. Click <strong>Edit layout</strong> and add
						a widget, or{" "}
						<button
							type="button"
							className="font-medium text-foreground underline underline-offset-2"
							onClick={resetLayout}
						>
							restore the default layout
						</button>
						.
					</div>
				) : (
					<DashboardGrid
						items={visible}
						editing={editing}
						minSizeOf={(item) => byType.get(item.type)?.minSize}
						onPositionsChange={(positions) => {
							const next = applyPositions(layout, positions);
							if (!samePositions(next, layout)) setLayout(next);
						}}
						renderItem={(item) => (
							<WidgetFrame
								definition={byType.get(item.type)}
								editing={editing}
								onRemove={() => setLayout(removeWidget(layout, item.i))}
							/>
						)}
					/>
				)}
			</div>
		</WorkScopeProvider>
	);
}

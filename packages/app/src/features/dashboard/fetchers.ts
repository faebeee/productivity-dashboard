import {
	type DashboardLayout,
	dashboardLayoutSchema,
} from "@dashboard/core/layout";
import { viewedContext } from "@dashboard/platform/preferences";
import { getServices } from "@dashboard/platform/services";

/**
 * One layout per context, keyed by its id ("all" for every context
 * combined). The first context's id is "default", the row used before
 * contexts existed.
 */
const layoutId = () => viewedContext().id;

export async function fetchDashboardLayout(): Promise<DashboardLayout | null> {
	return (await getServices()).layouts.get(layoutId());
}

/** `contextId`: the context it was edited in (a save may land after a switch). */
export async function saveDashboardLayout(
	layout: DashboardLayout,
	contextId: string = layoutId(),
): Promise<void> {
	await (await getServices()).layouts.save(
		contextId,
		dashboardLayoutSchema.parse(layout),
	);
}

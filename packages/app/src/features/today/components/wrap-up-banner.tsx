import { minutesOfDay, preferences } from "@dashboard/platform/preferences";
import { Button } from "@dashboard/ui/components/button";
import { Link } from "@tanstack/react-router";
import { MoonStar } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useMark, useMarksReady } from "#/lib/day-marks";
import { workdayOn } from "../briefing";
import { isWrapUpTime, WRAP_UP_MARK } from "../wrap-up";

/** On Today, near the end of your workday: an invitation to wrap it up. */
export function WrapUpBanner() {
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const wrapped = useMark(WRAP_UP_MARK);
	const ready = useMarksReady();
	const now = new Date();
	const workday = workdayOn(
		now,
		minutesOfDay(prefs.workdayStart),
		minutesOfDay(prefs.workdayEnd),
	);
	if (!ready || !isWrapUpTime(now, workday, wrapped)) return null;
	return (
		<div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
			<MoonStar className="size-5 text-primary" />
			<p className="min-w-0 flex-1 text-sm">
				Your workday ends at {prefs.workdayEnd}. Take two minutes to close it:
				finish or drop open items and look at tomorrow.
			</p>
			<Button asChild size="sm">
				<Link to="/wrap-up">Wrap up</Link>
			</Button>
		</div>
	);
}

import { getHost } from "@dashboard/platform/host";
import { Button } from "@dashboard/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { appUpdates, updateQueries, useCheckForUpdate } from "../queries";
import { UpdateDialog } from "./update-dialog";

/** Preferences: the running version, "Check now", and the update if any. */
export function UpdateSettings() {
	const { data: update } = useQuery(updateQueries.available());
	const check = useCheckForUpdate();
	const [open, setOpen] = useState(false);
	if (!appUpdates()) return null;

	const version = getHost().appVersion;
	const status = check.isPending
		? "Checking…"
		: check.error
			? `Couldn't check: ${check.error.message}`
			: update
				? `Version ${update.version} is available.`
				: check.isSuccess
					? "This is the newest version."
					: "Checked automatically every few hours.";

	return (
		<div className="flex items-start gap-4 p-4">
			<div className="min-w-0 flex-1">
				<p className="text-sm font-medium">Updates</p>
				<p className="mt-0.5 text-sm text-muted-foreground">
					You have version {version}. <span aria-live="polite">{status}</span>
				</p>
			</div>
			<div className="flex gap-2 pt-0.5">
				{update ? (
					<Button size="sm" onClick={() => setOpen(true)}>
						See what's new
					</Button>
				) : (
					<Button
						variant="outline"
						size="sm"
						disabled={check.isPending}
						onClick={() => check.mutate()}
					>
						Check now
					</Button>
				)}
			</div>
			{update && (
				<UpdateDialog update={update} open={open} onOpenChange={setOpen} />
			)}
		</div>
	);
}

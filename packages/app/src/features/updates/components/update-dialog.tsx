import type { AvailableUpdate } from "@dashboard/platform/host";
import { Button } from "@dashboard/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@dashboard/ui/components/dialog";
import { useInstallUpdate } from "../queries";

const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** What's new, and "Restart and update". */
export function UpdateDialog({
	update,
	open,
	onOpenChange,
}: {
	update: AvailableUpdate;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const install = useInstallUpdate();
	const percent =
		install.progress === null ? null : Math.round(install.progress * 100);

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				// Not while it's installing: the app restarts when it's done.
				if (!install.isPending) onOpenChange(next);
			}}
		>
			<DialogContent className="max-w-lg">
				<DialogTitle>Version {update.version} is available</DialogTitle>
				<DialogDescription>
					{update.date && <>Released {day.format(update.date)}. </>}
					The app restarts to finish; your data and connections are kept.
				</DialogDescription>
				{update.notes && (
					<section aria-label="What's new">
						<div className="max-h-72 overflow-y-auto rounded-md border bg-muted/40 p-3 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
							{update.notes}
						</div>
					</section>
				)}
				{install.error && (
					<p className="text-sm text-destructive" role="alert">
						The update couldn't be installed: {install.error.message}
					</p>
				)}
				<div className="mt-2 flex items-center justify-end gap-2">
					{install.isPending && (
						<span
							className="mr-auto text-xs text-muted-foreground tabular-nums"
							aria-live="polite"
						>
							{percent === null || percent >= 100
								? "Installing…"
								: `Downloading… ${percent}%`}
						</span>
					)}
					<Button
						variant="ghost"
						size="sm"
						disabled={install.isPending}
						onClick={() => onOpenChange(false)}
					>
						Later
					</Button>
					<Button
						size="sm"
						disabled={install.isPending}
						onClick={() => install.mutate()}
					>
						Restart and update
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}

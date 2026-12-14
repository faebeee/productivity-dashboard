import { useQuery } from "@tanstack/react-query";
import { CircleArrowUp } from "lucide-react";
import { useState } from "react";
import { updateQueries } from "../queries";
import { UpdateDialog } from "./update-dialog";

/** In the sidebar, only while a newer version is available. */
export function UpdateNotice() {
	const { data: update } = useQuery(updateQueries.available());
	const [open, setOpen] = useState(false);
	if (!update) return null;

	return (
		<>
			<button
				type="button"
				onClick={() => setOpen(true)}
				className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-primary hover:bg-sidebar-accent"
				title={`Version ${update.version} is available`}
			>
				<CircleArrowUp className="size-4 shrink-0" />
				<span className="hidden truncate md:inline">
					Update to {update.version}
				</span>
			</button>
			<UpdateDialog update={update} open={open} onOpenChange={setOpen} />
		</>
	);
}

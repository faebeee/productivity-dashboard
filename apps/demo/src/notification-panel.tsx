import { Bell, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import type { NotificationCenter } from "./host/notification-center";

const time = new Intl.DateTimeFormat(undefined, {
	hour: "2-digit",
	minute: "2-digit",
});

/**
 * What the OS would show: the notifications the app sent, newest first.
 * Clicking one opens its page; its buttons act like the desktop's.
 */
export function NotificationPanel({ center }: { center: NotificationCenter }) {
	const list = useSyncExternalStore(center.subscribe, center.list);
	// Closed by default, so it doesn't cover the page.
	const [open, setOpen] = useState(false);
	return (
		<aside
			aria-label="Demo notifications"
			className="fixed right-16 bottom-4 z-50 flex max-h-[60vh] w-80 flex-col gap-2 overflow-y-auto"
		>
			<button
				type="button"
				aria-expanded={open}
				onClick={() => setOpen((o) => !o)}
				className="flex items-center gap-1.5 self-end rounded-full border bg-background/90 px-2.5 py-1 text-xs text-muted-foreground shadow-sm hover:text-foreground"
			>
				<Bell className="size-3" /> Demo · {list.length} notification
				{list.length === 1 ? "" : "s"}
			</button>
			{open &&
				list.map((n) => (
					<article
						key={n.id}
						data-testid="demo-notification"
						className="relative rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
					>
						<button
							type="button"
							aria-label="Dismiss"
							onClick={() => center.dismiss(n.id)}
							className="absolute top-2 right-2 rounded p-0.5 text-muted-foreground hover:bg-muted"
						>
							<X className="size-3.5" />
						</button>
						<button
							type="button"
							onClick={() => center.open(n.id)}
							className="block w-full pr-5 text-left"
						>
							<span className="block font-medium">{n.title}</span>
							<span className="block text-muted-foreground">{n.body}</span>
							<span className="mt-1 block text-xs text-muted-foreground">
								{time.format(n.at)}
								{n.open ? ` · opens ${n.open}` : ""}
							</span>
						</button>
						{n.actions && n.actions.length > 0 && (
							<div className="mt-2 flex flex-wrap gap-1.5">
								{n.actions.map((action) => (
									<button
										key={action.id}
										type="button"
										onClick={() => center.act(n.id, action.id)}
										className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
									>
										{action.title}
									</button>
								))}
							</div>
						)}
					</article>
				))}
		</aside>
	);
}

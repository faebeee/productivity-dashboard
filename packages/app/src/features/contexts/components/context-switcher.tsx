import { ALL_CONTEXTS_ID } from "@dashboard/core/context";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuShortcut,
	DropdownMenuTrigger,
} from "@dashboard/ui/components/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { ChevronsUpDown, Layers, Settings2 } from "lucide-react";
import { useEffect } from "react";
import { useContexts, useSwitchContext } from "../use-contexts";

const isMac = /Mac/.test(navigator.userAgent);

/** Sidebar control: which context (Private, Business…) the app shows. */
export function ContextSwitcher() {
	const { contexts, viewed } = useContexts();
	const switchTo = useSwitchContext();
	const shortcut = (n: number) => `${isMac ? "⌃" : "Ctrl+"}${n}`;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className="flex shrink-0 items-center gap-2 rounded-md border bg-background/60 px-2 py-1.5 text-sm hover:bg-sidebar-accent md:mb-3"
				title="Switch context"
			>
				<Layers className="size-4 text-muted-foreground" />
				<span className="hidden min-w-0 flex-1 truncate text-left font-medium md:inline">
					{viewed.name}
				</span>
				<ChevronsUpDown className="hidden size-3.5 text-muted-foreground md:inline" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-56">
				<DropdownMenuLabel>Context</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={viewed.id} onValueChange={switchTo}>
					{contexts.map((context, index) => (
						<DropdownMenuRadioItem key={context.id} value={context.id}>
							<span className="truncate">{context.name}</span>
							{index < 9 && (
								<DropdownMenuShortcut>
									{shortcut(index + 1)}
								</DropdownMenuShortcut>
							)}
						</DropdownMenuRadioItem>
					))}
					{contexts.length > 1 && (
						<>
							<DropdownMenuSeparator />
							<DropdownMenuRadioItem value={ALL_CONTEXTS_ID}>
								<span className="truncate">All contexts</span>
								<DropdownMenuShortcut>{shortcut(0)}</DropdownMenuShortcut>
							</DropdownMenuRadioItem>
						</>
					)}
				</DropdownMenuRadioGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link to="/settings/preferences/contexts">
						<Settings2 /> Manage contexts…
					</Link>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * Headless: ⌃1…⌃9 (Ctrl+1…9) switch to the n-th context, ⌃0 shows all of
 * them combined, while the app is focused.
 */
export function ContextShortcuts() {
	const { contexts } = useContexts();
	const switchTo = useSwitchContext();

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
				return;
			const digit = Number(event.key);
			if (!Number.isInteger(digit) || digit < 0 || digit > 9) return;
			const target =
				digit === 0
					? contexts.length > 1
						? ALL_CONTEXTS_ID
						: undefined
					: contexts[digit - 1]?.id;
			if (!target) return;
			event.preventDefault();
			switchTo(target);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [contexts, switchTo]);

	return null;
}

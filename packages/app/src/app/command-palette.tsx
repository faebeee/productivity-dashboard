import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useState,
} from "react";
import { lazyComponent } from "#/components/lazy/lazy-component";

/**
 * ⌘K: the shortcut and the hook that opens the palette are part of the app
 * shell; the palette itself (command-palette-content.tsx) loads on first use.
 */
const loadPalette = () =>
	import("./command-palette-content").then((m) => m.CommandPalette);
const CommandPalette = lazyComponent(loadPalette);

const PaletteContext = createContext<() => void>(() => {});

export const useOpenCommandPalette = () => useContext(PaletteContext);

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const openPalette = useCallback(() => setOpen(true), []);
	const close = useCallback(() => setOpen(false), []);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
				event.preventDefault();
				setOpen((value) => !value);
			}
		};
		document.addEventListener("keydown", onKeyDown);
		// Fetched once the app is idle, so the first ⌘K opens at once.
		const idle = window.requestIdleCallback
			? window.requestIdleCallback(() => void loadPalette())
			: window.setTimeout(() => void loadPalette(), 2000);
		return () => {
			document.removeEventListener("keydown", onKeyDown);
			if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
			else window.clearTimeout(idle);
		};
	}, []);

	return (
		<PaletteContext.Provider value={openPalette}>
			{children}
			{open && <CommandPalette close={close} />}
		</PaletteContext.Provider>
	);
}

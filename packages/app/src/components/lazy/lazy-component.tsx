import { type ComponentType, lazy, Suspense } from "react";

/**
 * A component loaded when first shown (a page, an integration's overview or
 * detail view, a widget), so the app starts with less code:
 * `lazyComponent(() => import("…").then((m) => m.TrendsPage))`. React's
 * `lazy()` inside its own Suspense boundary: while the code loads only its
 * own area is empty; the rest of the screen stays. (TanStack's
 * `lazyRouteComponent` makes React 19 warn about conditional `use()`.)
 */
export function lazyComponent<P extends object>(
	load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
	const Page = lazy(async () => ({ default: await load() }));
	return function LazyComponent(props: P) {
		return (
			<Suspense fallback={null}>
				<Page {...props} />
			</Suspense>
		);
	};
}

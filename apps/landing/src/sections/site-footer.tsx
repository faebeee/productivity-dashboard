import { NAV_LINKS, PRODUCT } from "../content";

export function SiteFooter() {
	return (
		<footer className="border-t px-6 py-10">
			<div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row">
				<p>{PRODUCT}. Local-first, read-only, yours.</p>
				<nav aria-label="Footer" className="flex gap-5">
					{NAV_LINKS.map((link) => (
						<a
							key={link.href}
							href={link.href}
							className="hover:text-foreground"
						>
							{link.label}
						</a>
					))}
				</nav>
			</div>
		</footer>
	);
}

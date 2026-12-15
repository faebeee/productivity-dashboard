import { NAV_LINKS, PRODUCT, REPO_URL, VERSION } from "../content";

export function SiteFooter() {
	return (
		<footer className="border-t px-6 py-10">
			<div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 text-sm text-muted-foreground sm:flex-row sm:items-center">
				<p>
					{PRODUCT} {VERSION}. Local-first, read-only, yours.
				</p>
				<nav aria-label="Footer" className="flex flex-wrap gap-5">
					{NAV_LINKS.map((link) => (
						<a
							key={link.href}
							href={link.href}
							className="hover:text-foreground"
						>
							{link.label}
						</a>
					))}
					<a href={REPO_URL} className="hover:text-foreground">
						GitHub
					</a>
				</nav>
			</div>
		</footer>
	);
}

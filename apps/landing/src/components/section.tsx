import { cn } from "@dashboard/ui/lib/utils";
import type { ReactNode } from "react";

/** A page section with an optional eyebrow, title and lead paragraph. */
export function Section({
	id,
	eyebrow,
	title,
	lead,
	className,
	children,
}: {
	id?: string;
	eyebrow?: string;
	title: ReactNode;
	lead?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<section id={id} className={cn("px-6 py-20 md:py-28", className)}>
			<div className="mx-auto max-w-6xl">
				<header className="mx-auto mb-12 max-w-2xl text-center">
					{eyebrow && (
						<p className="mb-3 text-sm font-medium text-primary">{eyebrow}</p>
					)}
					<h2 className="font-display text-3xl font-semibold tracking-tight text-balance md:text-4xl">
						{title}
					</h2>
					{lead && (
						<p className="mt-4 text-lg text-pretty text-muted-foreground">
							{lead}
						</p>
					)}
				</header>
				{children}
			</div>
		</section>
	);
}

/** Small card used by the feature and privacy grids. */
export function FeatureCard({
	icon: Icon,
	title,
	body,
}: {
	icon: React.ComponentType<{ className?: string }>;
	title: string;
	body: string;
}) {
	return (
		<article className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs">
			<span className="mb-4 grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
				<Icon className="size-4.5" />
			</span>
			<h3 className="font-semibold">{title}</h3>
			<p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
		</article>
	);
}

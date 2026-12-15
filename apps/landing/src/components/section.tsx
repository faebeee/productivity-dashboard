import { cn } from "@dashboard/ui/lib/utils";
import type { ReactNode } from "react";

/** A page section: a heading, an optional lead, then its content. */
export function Section({
	id,
	title,
	lead,
	className,
	children,
}: {
	id?: string;
	title: ReactNode;
	lead?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<section id={id} className={cn("px-6 py-20 md:py-28", className)}>
			<div className="mx-auto max-w-6xl">
				<header className="mb-12 max-w-2xl">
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

import type { Result } from "@dashboard/core/result";
import { Skeleton } from "@dashboard/ui/components/skeleton";
import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Info } from "lucide-react";
import type { ComponentType, ReactNode } from "react";

/** A titled panel of a Trends section. */
export function Panel({
	title,
	icon: Icon,
	hint,
	children,
	className,
}: {
	title: string;
	icon: ComponentType<{ className?: string }>;
	hint?: string;
	children: ReactNode;
	className?: string;
}) {
	return (
		<section
			aria-label={title}
			className={`min-w-0 rounded-xl border bg-card shadow-xs ${className ?? ""}`}
		>
			<header className="flex items-center gap-2 border-b px-4 py-2.5">
				<Icon className="size-4 text-muted-foreground" />
				<h2 className="text-sm font-semibold">{title}</h2>
				{hint && (
					<span className="min-w-0 truncate text-xs text-muted-foreground">
						{hint}
					</span>
				)}
			</header>
			<div className="px-4 py-3">{children}</div>
		</section>
	);
}

export interface Tile {
	label: string;
	value: string;
	/** One line under the value. */
	note?: string;
}

/** A row of headline numbers. */
export function StatTiles({
	tiles,
	loading,
}: {
	tiles: Tile[];
	loading?: boolean;
}) {
	return (
		<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
			{tiles.map((tile) => (
				<div
					key={tile.label}
					className="min-w-0 rounded-xl border bg-card p-4 shadow-xs"
				>
					<p className="truncate text-xs font-medium text-muted-foreground">
						{tile.label}
					</p>
					{loading ? (
						<Skeleton className="mt-2 h-8 w-16" />
					) : (
						<p className="mt-2 truncate font-display text-2xl font-semibold tracking-tight">
							{tile.value}
						</p>
					)}
					{tile.note && !loading && (
						<p className="mt-0.5 truncate text-xs text-muted-foreground">
							{tile.note}
						</p>
					)}
				</div>
			))}
		</div>
	);
}

/** The value of a Result query, or undefined while loading or failed. */
export const resultValue = <T,>(
	query: UseQueryResult<Result<T>>,
): T | undefined => (query.data?.ok ? query.data.value : undefined);

/**
 * Why a source's part is missing: not connected, turned off in this
 * context, or an error. Nothing while it loads or when it worked.
 */
export function SourceNote({
	query,
	name,
	what,
}: {
	query: UseQueryResult<Result<unknown>>;
	/** "Vercel" */
	name: string;
	/** "deploys" */
	what: string;
}) {
	const error = query.data && !query.data.ok ? query.data.error : query.error;
	if (!error) return null;
	const kind = "kind" in error ? error.kind : "unknown";
	const text =
		kind === "not_connected" || kind === "not_configured"
			? `Connect ${name} to see ${what}.`
			: kind === "disabled"
				? `${name} is turned off in this context, so ${what} are left out.`
				: `${name} couldn't be read: ${error.message}`;
	return (
		<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
			<Info className="size-3.5 shrink-0" />
			<span>
				{text}
				{(kind === "not_connected" || kind === "not_configured") && (
					<>
						{" "}
						<Link to="/settings/integrations" className="underline">
							Integrations
						</Link>
					</>
				)}
			</span>
		</p>
	);
}

/** "12%" */
export const percent = (share: number | undefined) =>
	share === undefined ? "–" : `${Math.round(share * 100)}%`;

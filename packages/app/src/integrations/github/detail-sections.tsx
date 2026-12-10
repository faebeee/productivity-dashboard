import { Button } from "@dashboard/ui/components/button";
import { cn } from "@dashboard/ui/lib/utils";
import { CircleCheck, CircleDashed, CircleMinus, CircleX } from "lucide-react";
import { useState } from "react";
import { DetailSection } from "#/components/item-detail/detail-kit";
import type { Check, CheckState, PullRequestDetail } from "./detail";

/** Sections shared by the pull request and commit detail views. */

const CHECK: Record<
	CheckState,
	{ label: string; icon: typeof CircleCheck; className: string }
> = {
	success: {
		label: "passed",
		icon: CircleCheck,
		className: "text-emerald-600 dark:text-emerald-400",
	},
	failure: { label: "failed", icon: CircleX, className: "text-destructive" },
	pending: {
		label: "running",
		icon: CircleDashed,
		className: "text-amber-600 dark:text-amber-400",
	},
	neutral: {
		label: "skipped",
		icon: CircleMinus,
		className: "text-muted-foreground",
	},
};

/** CI results: counts, problems listed, passing checks on request. */
export function ChecksSection({ checks }: { checks: Check[] }) {
	const [allChecks, setAllChecks] = useState(false);
	const counts = (["failure", "pending", "success", "neutral"] as const).map(
		(state) => ({
			state,
			count: checks.filter((c) => c.state === state).length,
		}),
	);
	// Check names can repeat (matrix builds): position is part of identity.
	const keyed = checks.map((check, position) => ({
		...check,
		key: `${position}:${check.name}`,
	}));
	const shownChecks = allChecks
		? keyed
		: keyed.filter((c) => c.state === "failure" || c.state === "pending");

	return (
		<DetailSection title="Checks">
			{checks.length === 0 ? (
				<p className="text-sm text-muted-foreground italic">
					No checks reported.
				</p>
			) : (
				<div className="space-y-2">
					<p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
						{counts
							.filter((c) => c.count > 0)
							.map(({ state, count }) => {
								const check = CHECK[state];
								return (
									<span
										key={state}
										className={cn(
											"inline-flex items-center gap-1",
											check.className,
										)}
									>
										<check.icon className="size-4" /> {count} {check.label}
									</span>
								);
							})}
					</p>
					{shownChecks.length > 0 && (
						<ul className="space-y-1">
							{shownChecks.map((check) => {
								const meta = CHECK[check.state];
								return (
									<li
										key={check.key}
										className="flex items-center gap-2 text-sm"
									>
										<meta.icon
											className={cn("size-4 shrink-0", meta.className)}
										/>
										{check.url ? (
											<a
												href={check.url}
												target="_blank"
												rel="noreferrer"
												className="truncate"
											>
												{check.name}
											</a>
										) : (
											<span className="truncate">{check.name}</span>
										)}
									</li>
								);
							})}
						</ul>
					)}
					{shownChecks.length < checks.length && (
						<Button
							variant="ghost"
							size="sm"
							className="h-7 px-2"
							onClick={() => setAllChecks(true)}
						>
							Show all {checks.length} checks
						</Button>
					)}
				</div>
			)}
		</DetailSection>
	);
}

const FILE_LIMIT = 50;

/** Changed files with their line counts; `total` when the list is cut short. */
export function FilesSection({
	files,
	total = files.length,
}: {
	files: PullRequestDetail["files"];
	total?: number;
}) {
	return (
		<DetailSection
			title={
				files.length > FILE_LIMIT
					? `Files (first ${FILE_LIMIT} of ${total})`
					: `Files (${files.length})`
			}
		>
			{files.length === 0 ? (
				<p className="text-sm text-muted-foreground italic">No file changes.</p>
			) : (
				<ul className="space-y-0.5 font-mono text-xs">
					{files.slice(0, FILE_LIMIT).map((file) => (
						<li key={file.path} className="flex items-center gap-2">
							<span className="min-w-0 flex-1 truncate" title={file.path}>
								{file.path}
							</span>
							{file.status !== "modified" && (
								<span className="text-muted-foreground">{file.status}</span>
							)}
							<span className="shrink-0 tabular-nums text-emerald-600 dark:text-emerald-400">
								+{file.additions}
							</span>
							<span className="shrink-0 tabular-nums text-destructive">
								−{file.deletions}
							</span>
						</li>
					))}
				</ul>
			)}
		</DetailSection>
	);
}

import { Badge } from "@dashboard/ui/components/badge";
import { cn } from "@dashboard/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
	CircleCheck,
	CircleDashed,
	CircleX,
	GitBranch,
	MessageSquare,
} from "lucide-react";
import {
	DetailSection,
	Meta,
	MetaGrid,
	PersonChip,
} from "#/components/item-detail/detail-kit";
import { SafeHtmlFrame } from "#/components/item-detail/safe-html-frame";
import { QueryState } from "#/components/widget-kit/query-state";
import { formatRelative } from "#/lib/time";
import type { PullRequestDetail, ReviewVerdict } from "./detail";
import { ChecksSection, FilesSection } from "./detail-sections";
import { githubQueries } from "./queries";

/** Detail modal body for a pull request (`detailRef` = "owner/repo#123"). */
export function PullRequestDetailView({ detailRef }: { detailRef: string }) {
	const query = useQuery(githubQueries.pullRequest(detailRef));
	return (
		<QueryState query={query}>{(pr) => <PullRequest pr={pr} />}</QueryState>
	);
}

const STATE_LABEL: Record<PullRequestDetail["state"], string> = {
	open: "Open",
	draft: "Draft",
	merged: "Merged",
	closed: "Closed",
};

const VERDICT: Record<
	ReviewVerdict,
	{ label: string; icon: typeof CircleCheck; className: string }
> = {
	approved: {
		label: "Approved",
		icon: CircleCheck,
		className: "text-emerald-600 dark:text-emerald-400",
	},
	changes_requested: {
		label: "Changes requested",
		icon: CircleX,
		className: "text-destructive",
	},
	commented: {
		label: "Commented",
		icon: MessageSquare,
		className: "text-muted-foreground",
	},
	pending: {
		label: "Review pending",
		icon: CircleDashed,
		className: "text-amber-600 dark:text-amber-400",
	},
};

function PullRequest({ pr }: { pr: PullRequestDetail }) {
	return (
		<div>
			<div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
				<span className="font-mono text-muted-foreground">
					{pr.repo} #{pr.number}
				</span>
				<Badge variant={pr.state === "open" ? "default" : "secondary"}>
					{STATE_LABEL[pr.state]}
				</Badge>
				{pr.labels.map((label) => (
					<Badge key={label} variant="outline">
						{label}
					</Badge>
				))}
			</div>

			<MetaGrid>
				<Meta label="Author">
					<PersonChip person={pr.author} />
				</Meta>
				<Meta label="Updated">
					<time dateTime={pr.updatedAt} title={pr.updatedAt}>
						{formatRelative(pr.updatedAt)}
					</time>
				</Meta>
				<Meta label="Branch">
					<span className="inline-flex max-w-full items-center gap-1 font-mono text-xs">
						<GitBranch className="size-3.5 shrink-0" />
						<span className="truncate">
							{pr.branch.head} → {pr.branch.base}
						</span>
					</span>
				</Meta>
				<Meta label="Changes">
					<span className="tabular-nums">
						{pr.changedFiles} file{pr.changedFiles === 1 ? "" : "s"} ·{" "}
						<span className="text-emerald-600 dark:text-emerald-400">
							+{pr.additions}
						</span>{" "}
						<span className="text-destructive">−{pr.deletions}</span>
					</span>
				</Meta>
			</MetaGrid>

			<DetailSection title="Reviews">
				{pr.reviewers.length === 0 ? (
					<p className="text-sm text-muted-foreground italic">
						No reviews or requests yet.
					</p>
				) : (
					<ul className="space-y-1.5">
						{pr.reviewers.map((reviewer) => {
							const verdict = VERDICT[reviewer.verdict];
							return (
								<li
									key={reviewer.name}
									className="flex items-center gap-2 text-sm"
								>
									<PersonChip person={reviewer} />
									<span
										className={cn(
											"ml-auto inline-flex items-center gap-1 text-xs",
											verdict.className,
										)}
									>
										<verdict.icon className="size-3.5" />
										{verdict.label}
										{reviewer.at && (
											<span className="text-muted-foreground">
												{" "}
												· {formatRelative(reviewer.at)}
											</span>
										)}
									</span>
								</li>
							);
						})}
					</ul>
				)}
			</DetailSection>

			<ChecksSection checks={pr.checks} />

			<DetailSection title="Description">
				{pr.bodyHtml ? (
					<SafeHtmlFrame
						title={`${pr.repo} #${pr.number} description`}
						html={pr.bodyHtml}
						baseUrl="https://github.com/"
						allowRemoteImages
					/>
				) : (
					<p className="text-sm text-muted-foreground italic">
						No description.
					</p>
				)}
			</DetailSection>

			<FilesSection files={pr.files} total={pr.changedFiles} />
		</div>
	);
}

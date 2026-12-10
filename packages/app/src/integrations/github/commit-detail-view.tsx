import { Badge } from "@dashboard/ui/components/badge";
import { useQuery } from "@tanstack/react-query";
import { GitMerge, GitPullRequest } from "lucide-react";
import {
	DetailSection,
	Meta,
	MetaGrid,
	PersonChip,
} from "#/components/item-detail/detail-kit";
import { useItemClick } from "#/components/item-detail/item-detail-provider";
import { QueryState } from "#/components/widget-kit/query-state";
import { formatRelative } from "#/lib/time";
import { GITHUB_ID } from "./constants";
import type { CommitDetail } from "./detail";
import { ChecksSection, FilesSection } from "./detail-sections";
import { githubQueries } from "./queries";

/** Detail modal body for a commit (`detailRef` = "owner/repo@sha"). */
export function CommitDetailView({ detailRef }: { detailRef: string }) {
	const query = useQuery(githubQueries.commit(detailRef));
	return (
		<QueryState query={query}>
			{(commit) => <Commit commit={commit} />}
		</QueryState>
	);
}

const PR_STATE: Record<CommitDetail["pullRequests"][number]["state"], string> =
	{ open: "Open", draft: "Draft", merged: "Merged", closed: "Closed" };

function Commit({ commit }: { commit: CommitDetail }) {
	return (
		<div>
			<div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
				<span className="font-mono text-muted-foreground">
					{commit.repo}@{commit.shortSha}
				</span>
				{commit.isMerge && (
					<Badge variant="secondary">
						<GitMerge /> Merge commit
					</Badge>
				)}
			</div>

			<MetaGrid>
				<Meta label="Author">
					<PersonChip person={commit.author} />
				</Meta>
				<Meta label="Authored">
					{commit.authoredAt ? (
						<time dateTime={commit.authoredAt} title={commit.authoredAt}>
							{formatRelative(commit.authoredAt)}
						</time>
					) : (
						"—"
					)}
				</Meta>
				{commit.committer && (
					<Meta label="Committed by">
						<PersonChip person={commit.committer} />
						{commit.committer.at && (
							<span className="block text-xs text-muted-foreground">
								{formatRelative(commit.committer.at)}
							</span>
						)}
					</Meta>
				)}
				<Meta label="Changes">
					<span className="tabular-nums">
						{commit.files.length} file{commit.files.length === 1 ? "" : "s"} ·{" "}
						<span className="text-emerald-600 dark:text-emerald-400">
							+{commit.additions}
						</span>{" "}
						<span className="text-destructive">−{commit.deletions}</span>
					</span>
				</Meta>
			</MetaGrid>

			{commit.body && (
				<DetailSection title="Message">
					<pre className="font-sans text-sm whitespace-pre-wrap break-words">
						{commit.body}
					</pre>
				</DetailSection>
			)}

			<DetailSection title="Pull requests">
				{commit.pullRequests.length === 0 ? (
					<p className="text-sm text-muted-foreground italic">
						Not part of a pull request.
					</p>
				) : (
					<ul className="space-y-0.5">
						{commit.pullRequests.map((pr) => (
							<li key={pr.number}>
								<PullRequestLink pr={pr} />
							</li>
						))}
					</ul>
				)}
			</DetailSection>

			<ChecksSection checks={commit.checks} />

			<FilesSection files={commit.files} />
		</div>
	);
}

/** Opens the PR's own detail view (modifier clicks: the browser). */
function PullRequestLink({ pr }: { pr: CommitDetail["pullRequests"][number] }) {
	const onClick = useItemClick({
		source: GITHUB_ID,
		title: pr.title,
		url: pr.url,
		detailRef: pr.detailRef,
	});
	return (
		<a
			href={pr.url}
			target="_blank"
			rel="noreferrer"
			onClick={onClick}
			className="flex items-center gap-2 rounded-md px-1 py-1 text-sm text-inherit no-underline hover:bg-accent/60"
		>
			<GitPullRequest className="size-4 shrink-0 text-muted-foreground" />
			<span className="shrink-0 font-mono text-xs text-muted-foreground">
				#{pr.number}
			</span>
			<span className="min-w-0 flex-1 truncate">{pr.title}</span>
			<Badge
				variant={pr.state === "open" ? "default" : "secondary"}
				className="shrink-0"
			>
				{PR_STATE[pr.state]}
			</Badge>
		</a>
	);
}

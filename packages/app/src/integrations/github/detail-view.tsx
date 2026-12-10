import { CommitDetailView } from "./commit-detail-view";
import { parseCommitDetailRef } from "./detail";
import { PullRequestDetailView } from "./pull-request-detail-view";

/**
 * Detail modal body for anything GitHub: commits ("owner/repo@sha") and
 * pull requests ("owner/repo#123").
 */
export function GitHubDetailView({ detailRef }: { detailRef: string }) {
	return parseCommitDetailRef(detailRef) ? (
		<CommitDetailView detailRef={detailRef} />
	) : (
		<PullRequestDetailView detailRef={detailRef} />
	);
}

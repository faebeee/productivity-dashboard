import { cn } from "@dashboard/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { type ChangedFile, type DiffLineKind, parseDiff } from "../git";
import { localQueries } from "../queries";

const LINE_CLASS: Record<DiffLineKind, string> = {
	add: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
	remove: "bg-red-500/10 text-red-800 dark:text-red-300",
	hunk: "bg-sky-500/10 text-sky-800 dark:text-sky-300",
	meta: "text-muted-foreground",
	context: "",
};

/** The diff of one changed file against HEAD, read when it's opened. */
export function DiffView({ repo, file }: { repo: string; file: ChangedFile }) {
	const diff = useQuery(localQueries.fileDiff(repo, file));
	if (diff.isPending)
		return (
			<p className="px-3 py-2 text-xs text-muted-foreground">
				Reading the diff…
			</p>
		);
	if (diff.isError)
		return (
			<p className="px-3 py-2 text-xs text-destructive">{diff.error.message}</p>
		);
	if (file.binary || diff.data.text.includes("\nBinary files "))
		return (
			<p className="px-3 py-2 text-xs text-muted-foreground">Binary file.</p>
		);
	if (!diff.data.text.trim())
		return (
			<p className="px-3 py-2 text-xs text-muted-foreground">
				No changes to show (only the mode or a staged rename changed).
			</p>
		);
	const lines = parseDiff(diff.data.text).filter(
		// The "diff --git", "index", "---" and "+++" headers repeat the file name.
		(line) =>
			line.kind !== "meta" ||
			/^(new|deleted|old|similarity|rename)/.test(line.text),
	);
	return (
		<div className="max-h-[28rem] overflow-auto border-t bg-muted/30">
			<pre className="min-w-fit font-mono text-[11px] leading-relaxed">
				{lines.map((line, i) => (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: lines can repeat
						key={i}
						className={cn("px-3 whitespace-pre", LINE_CLASS[line.kind])}
					>
						{line.text || " "}
					</div>
				))}
			</pre>
			{diff.data.truncated && (
				<p className="px-3 py-2 text-xs text-muted-foreground">
					The diff is too long to show in full.
				</p>
			)}
		</div>
	);
}

import { Button } from "@dashboard/ui/components/button";
import { Compass, NotebookPen, Sparkles, Video } from "lucide-react";
import { useItemClick } from "#/components/item-detail/item-detail-provider";
import {
	ITEM_KINDS,
	ItemIcon,
	type ItemKind,
} from "#/components/source-kit/item-icon";
import { useSources } from "#/components/source-kit/source-context";
import {
	AiSummaryActions,
	AiSummaryBody,
} from "#/features/ai-summary/components/ai-summary-parts";
import { useAiSummary } from "#/features/ai-summary/use-ai-summary";
import {
	NEXT_UP_SYSTEM_PROMPT,
	nextUpPrompt,
	type Suggestion,
} from "./next-up";
import { useNextUp } from "./use-next-up";

const isItemKind = (kind: string): kind is ItemKind => kind in ITEM_KINDS;

/**
 * "Up next" on Today: the rule-based pick (always there), plus a button to
 * ask the AI for a reasoned one from the same material.
 */
export function NextUpCard() {
	const { input, suggestions, loading } = useNextUp();
	const sources = useSources();
	const ai = useAiSummary({
		scope: "next-up",
		system: NEXT_UP_SYSTEM_PROMPT,
		prompt: nextUpPrompt({
			...input,
			sourceName: (id) => sources[id]?.name ?? id,
		}),
		enabled: !loading,
	});

	return (
		<section
			className="min-w-0 rounded-xl border bg-card shadow-xs"
			aria-label="Up next"
		>
			<header className="flex items-center gap-2 border-b px-4 py-2.5">
				<Compass className="size-4 text-muted-foreground" />
				<h2 className="flex-1 text-sm font-semibold">Up next</h2>
				<AiSummaryActions state={ai} label="Ask AI" />
			</header>
			<div className="space-y-3 px-3 py-3">
				{loading ? (
					<p className="px-1 text-sm text-muted-foreground">
						Looking at your day…
					</p>
				) : suggestions.length === 0 ? (
					<p className="px-1 text-sm text-muted-foreground">
						Nothing urgent, planned or in progress. A good moment for deep work.
					</p>
				) : (
					<ol className="space-y-1">
						{suggestions.map((s, i) => (
							<li key={s.id}>
								<SuggestionRow suggestion={s} first={i === 0} />
							</li>
						))}
					</ol>
				)}
				{(ai.shown || ai.pending || ai.error) && (
					<div className="flex gap-2 px-1">
						<Sparkles className="mt-3 size-4 shrink-0 text-muted-foreground" />
						<div className="min-w-0 flex-1">
							<AiSummaryBody
								state={ai}
								pitch=""
								intro=""
								changed="Your day changed since this answer. Ask again to include the changes."
							/>
						</div>
					</div>
				)}
			</div>
		</section>
	);
}

function SuggestionRow({
	suggestion: s,
	first,
}: {
	suggestion: Suggestion;
	first: boolean;
}) {
	const onClick = useItemClick(
		s.open ?? { source: "", title: s.title, url: "" },
	);
	const Title = s.open ? (
		<a
			href={s.open.url}
			target="_blank"
			rel="noreferrer"
			onClick={onClick}
			className="block truncate text-inherit no-underline underline-offset-2 hover:underline"
		>
			{s.title}
		</a>
	) : (
		<span className="block truncate">{s.title}</span>
	);
	return (
		<div
			className={
				first
					? "flex items-center gap-3 rounded-md bg-primary/5 px-2 py-2"
					: "flex items-center gap-3 px-2 py-1.5"
			}
		>
			{s.icon && isItemKind(s.icon.kind) ? (
				<ItemIcon source={s.icon.source} kind={s.icon.kind} />
			) : (
				<span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
					<NotebookPen className="size-4" />
				</span>
			)}
			<div
				className={
					first
						? "min-w-0 flex-1 text-sm font-medium"
						: "min-w-0 flex-1 text-sm"
				}
			>
				{Title}
				<span className="block truncate text-xs font-normal text-muted-foreground">
					{s.why}
				</span>
			</div>
			{s.action && (
				<Button
					asChild
					size="sm"
					variant={first ? "default" : "outline"}
					className="h-7"
				>
					<a href={s.action.url} target="_blank" rel="noreferrer">
						<Video /> {s.action.label}
					</a>
				</Button>
			)}
		</div>
	);
}

import type { FlowPr, GivenReview } from "#/integrations/github/pr-flow";
import { type Week, weekIndexOf } from "#/lib/weeks";

/** Pure: numbers about how your pull requests flow. Times in hours. */

const hoursBetween = (from: string, to: string) =>
	Math.max(0, (Date.parse(to) - Date.parse(from)) / 3_600_000);

/** Pure: the median, undefined for none. */
export function median(values: readonly number[]): number | undefined {
	if (values.length === 0) return undefined;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2
		? sorted[mid]
		: ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export interface FlowSummary {
	merged: number;
	/** Opened → first review by someone else. */
	toFirstReview?: number;
	/** First review → merged. */
	reviewToMerge?: number;
	/** Opened → merged. */
	cycle?: number;
	/** Merged without anyone else's review. */
	unreviewed: number;
	/** Your turnaround: PR opened → your first review. */
	yourTurnaround?: number;
	reviewsGiven: number;
}

export function flowSummary(
	mine: readonly FlowPr[],
	given: readonly GivenReview[],
): FlowSummary {
	const merged = mine.filter((p) => p.mergedAt);
	return {
		merged: merged.length,
		toFirstReview: median(
			mine.flatMap((p) =>
				p.firstReviewAt ? [hoursBetween(p.createdAt, p.firstReviewAt)] : [],
			),
		),
		reviewToMerge: median(
			merged.flatMap((p) =>
				p.firstReviewAt && p.mergedAt
					? [hoursBetween(p.firstReviewAt, p.mergedAt)]
					: [],
			),
		),
		cycle: median(
			merged.map((p) => hoursBetween(p.createdAt, p.mergedAt ?? p.createdAt)),
		),
		unreviewed: merged.filter((p) => !p.firstReviewAt).length,
		yourTurnaround: median(
			given.map((g) => hoursBetween(g.createdAt, g.reviewedAt)),
		),
		reviewsGiven: given.length,
	};
}

/** Pure: the median cycle time of the PRs merged in each week (hours). */
export function weeklyCycle(
	mine: readonly FlowPr[],
	weeks: readonly Week[],
): (number | undefined)[] {
	const perWeek: number[][] = weeks.map(() => []);
	for (const pr of mine) {
		if (!pr.mergedAt) continue;
		const i = weekIndexOf(weeks, new Date(pr.mergedAt));
		if (i !== undefined)
			perWeek[i]?.push(hoursBetween(pr.createdAt, pr.mergedAt));
	}
	return perWeek.map(median);
}

export interface Counted {
	name: string;
	count: number;
}

const tally = (names: readonly string[]): Counted[] => {
	const counts = new Map<string, number>();
	for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
	return [...counts.entries()]
		.map(([name, count]) => ({ name, count }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

/** Pure: who reviewed your PRs (per PR), most first. */
export const reviewersOfMine = (mine: readonly FlowPr[]) =>
	tally(mine.flatMap((p) => p.reviewers));

/** Pure: whose PRs you reviewed, most first. */
export const authorsYouReviewed = (given: readonly GivenReview[]) =>
	tally(given.map((g) => g.author));

export interface SizeBucket {
	label: string;
	/** Lines changed, up to (exclusive); Infinity for the last. */
	below: number;
	count: number;
	/** Median hours opened → merged. */
	medianCycle?: number;
}

const BUCKETS: [string, number][] = [
	["< 50 lines", 50],
	["50–199", 200],
	["200–499", 500],
	["500–999", 1000],
	["1000+", Number.POSITIVE_INFINITY],
];

/** Pure: time to merge by PR size, the usual case for smaller PRs. */
export function cycleBySize(mine: readonly FlowPr[]): SizeBucket[] {
	return BUCKETS.map(([label, below], i) => {
		const above = i === 0 ? 0 : (BUCKETS[i - 1]?.[1] ?? 0);
		const inside = mine.filter((p) => {
			const lines = p.additions + p.deletions;
			return p.mergedAt && lines >= above && lines < below;
		});
		return {
			label,
			below,
			count: inside.length,
			medianCycle: median(
				inside.map((p) => hoursBetween(p.createdAt, p.mergedAt ?? p.createdAt)),
			),
		};
	});
}

export interface SizePoint {
	key: string;
	title: string;
	url: string;
	lines: number;
	hours: number;
}

/** Pure: merged PRs as points: size (lines changed) against hours to merge. */
export function sizePoints(mine: readonly FlowPr[]): SizePoint[] {
	return mine.flatMap((p) =>
		p.mergedAt
			? [
					{
						key: `${p.repo}#${p.number}`,
						title: `${p.repo} #${p.number} ${p.title}`,
						url: p.url,
						lines: p.additions + p.deletions,
						hours: hoursBetween(p.createdAt, p.mergedAt),
					},
				]
			: [],
	);
}

/** "35m", "5h", "2.5d": durations given in hours. */
export function formatHours(hours: number | undefined): string {
	if (hours === undefined) return "–";
	if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
	if (hours < 48)
		return `${hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours)}h`;
	const days = hours / 24;
	return `${days < 10 ? Math.round(days * 10) / 10 : Math.round(days)}d`;
}

/** Pure: a repeatable pseudo-random number in [0, 1) for a seed string. */
export function random(seed: string): number {
	let h = 2166136261;
	for (let i = 0; i < seed.length; i++) {
		h ^= seed.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	h ^= h >>> 13;
	h = Math.imul(h, 0x5bd1e995);
	h ^= h >>> 15;
	return (h >>> 0) / 4294967296;
}

/** Pure: a repeatable integer in [min, max]. */
export const randomInt = (seed: string, min: number, max: number) =>
	min + Math.floor(random(seed) * (max - min + 1));

const DAY_MS = 86_400_000;

/** 00:00 UTC, `days` from today's UTC day. */
export function utcDayStart(now: Date, days = 0): Date {
	return new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) +
			days * DAY_MS,
	);
}

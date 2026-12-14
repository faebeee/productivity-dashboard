/** A quick capture, possibly with a time box: "Write docs @14:00 45m". */
export interface ParsedCapture {
	title: string;
	box: { at: Date; minutes: number } | null;
}

/** Without a length, a time box lasts this long. */
export const DEFAULT_BOX_MINUTES = 30;

/**
 * Trailing "@14", "@14:30", optionally followed by a length: "45m",
 * "45min", "1h", "1h30", "1h30m", optionally after "for".
 */
const TIME_BOX =
	/\s@(\d{1,2})(?::(\d{2}))?(?:\s+(?:for\s+)?(?:(\d{1,2})h(?:(\d{1,2})m?)?|(\d{1,3})\s?m(?:in)?))?\s*$/i;

/**
 * Pure: splits a capture into its title and an optional time box today.
 * Text without a valid trailing "@time" stays as it is.
 */
export function parseCapture(text: string, now: Date): ParsedCapture {
	const match = TIME_BOX.exec(` ${text}`);
	const title = match ? ` ${text}`.slice(0, match.index).trim() : text.trim();
	if (!match || !title) return { title: text.trim(), box: null };
	const [, h, m, lenH, lenHm, lenM] = match;
	const hours = Number(h);
	const minutes = Number(m ?? 0);
	if (hours > 23 || minutes > 59) return { title: text.trim(), box: null };
	const length = lenH
		? Number(lenH) * 60 + Number(lenHm ?? 0)
		: lenM
			? Number(lenM)
			: DEFAULT_BOX_MINUTES;
	if (length <= 0 || length > 12 * 60) return { title: text.trim(), box: null };
	const at = new Date(now);
	at.setHours(hours, minutes, 0, 0);
	return { title, box: { at, minutes: length } };
}

/** Activity searches read at most this many pages (GitHub, Jira). */
export const INSIGHTS_MAX_PAGES = 5;

/**
 * Reads pages until one comes back short (or without a next page), up to
 * `maxPages`. `next` is the cursor of the following page (a page number or
 * a token); undefined ends the reading.
 */
export async function readPages<T, C>(
	first: C,
	fetchPage: (cursor: C) => Promise<{ items: T[]; next: C | undefined }>,
	maxPages = INSIGHTS_MAX_PAGES,
): Promise<T[]> {
	const all: T[] = [];
	let cursor: C | undefined = first;
	for (let page = 0; page < maxPages && cursor !== undefined; page++) {
		const { items, next } = await fetchPage(cursor);
		all.push(...items);
		cursor = items.length > 0 ? next : undefined;
	}
	return all;
}

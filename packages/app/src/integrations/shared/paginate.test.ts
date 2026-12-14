import { describe, expect, it, vi } from "vitest";
import { readPages } from "./paginate";

describe("readPages", () => {
	it("follows the cursor until a page is short", async () => {
		const fetchPage = vi.fn(async (page: number) => ({
			items: page < 3 ? [page, page] : [page],
			next: page < 3 ? page + 1 : undefined,
		}));
		expect(await readPages(1, fetchPage)).toEqual([1, 1, 2, 2, 3]);
		expect(fetchPage).toHaveBeenCalledTimes(3);
	});

	it("stops at the page limit and on an empty page", async () => {
		const endless = vi.fn(async (page: number) => ({
			items: [page],
			next: page + 1,
		}));
		expect(await readPages(1, endless, 2)).toEqual([1, 2]);
		const empty = vi.fn(async () => ({ items: [] as number[], next: "more" }));
		expect(await readPages("a", empty)).toEqual([]);
		expect(empty).toHaveBeenCalledTimes(1);
	});
});

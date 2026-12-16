import { describe, expect, it } from "vitest";
import { mapLimit } from "./map-limit";

describe("mapLimit", () => {
	it("keeps order and never runs more than the limit at once", async () => {
		let running = 0;
		let peak = 0;
		const result = await mapLimit([5, 1, 3, 2, 4], 2, async (n) => {
			running++;
			peak = Math.max(peak, running);
			await new Promise((r) => setTimeout(r, n));
			running--;
			return n * 10;
		});
		expect(result).toEqual([50, 10, 30, 20, 40]);
		expect(peak).toBe(2);
	});
});

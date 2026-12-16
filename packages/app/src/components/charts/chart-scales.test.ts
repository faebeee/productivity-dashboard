import { describe, expect, it } from "vitest";
import { heatStep, visibleHours } from "./heatmap";
import { logScale, logTicks } from "./scatter";

describe("heatmap helpers", () => {
	it("steps values by their share of the max", () => {
		expect(heatStep(0, 60)).toBe(0);
		expect(heatStep(1, 60)).toBe(1);
		expect(heatStep(60, 60)).toBe(5);
	});

	it("widens the hours to the ones with data", () => {
		const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
		grid[2][21] = 1;
		expect(visibleHours(grid, 9, 17)).toEqual([
			9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
		]);
	});
});

describe("scatter scales", () => {
	it("maps log values to 0–1 and keeps ticks inside", () => {
		const scale = logScale(1, 1000);
		expect(scale(1)).toBe(0);
		expect(scale(1000)).toBe(1);
		expect(scale(0.2)).toBe(0);
		expect(logTicks(5, 2000, [1, 10, 100, 1000, 10_000])).toEqual([
			10, 100, 1000,
		]);
	});
});

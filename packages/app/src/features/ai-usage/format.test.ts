import { describe, expect, it } from "vitest";
import {
	availableMetrics,
	describeLimit,
	formatRequests,
	formatTokens,
	formatUsd,
	tokensOf,
} from "./format";

describe("formatting usage", () => {
	it("abbreviates tokens and formats dollars", () => {
		expect(formatTokens(950)).toBe("950");
		expect(formatTokens(12_400)).toBe("12.4k");
		expect(formatTokens(3_000_000)).toBe("3M");
		expect(formatUsd(0.004)).toBe("<$0.01");
		expect(formatUsd(12.5)).toBe("$12.50");
		expect(formatUsd(1234.4)).toBe("$1,234");
		expect(formatRequests(12.25)).toBe("12.3");
	});

	it("offers only the metrics a provider reports", () => {
		expect(availableMetrics([{ requests: 3 }])).toEqual(["requests"]);
		expect(
			availableMetrics([{ requests: 3, inputTokens: 1, costUsd: 0 }]),
		).toEqual(["cost", "tokens", "requests"]);
		expect(tokensOf({ requests: 1 })).toBeUndefined();
		expect(tokensOf({ outputTokens: 5 })).toBe(5);
	});

	it("describes what's left", () => {
		expect(
			describeLimit({ label: "", unit: "usd", remaining: 72.5, total: 100 }),
		).toBe("$72.50 of $100.00 left");
		expect(describeLimit({ label: "", unit: "percent", remaining: 39.6 })).toBe(
			"40% left",
		);
	});
});

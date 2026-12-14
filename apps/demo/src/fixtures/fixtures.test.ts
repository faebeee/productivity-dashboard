import { describe, expect, it } from "vitest";
import { toSqlValue } from "../host/sqljs-driver";
import { sampleOf } from "./http";
import { random, utcDayStart } from "./random";

describe("demo fixtures", () => {
	it("answers a structured request with JSON matching the schema", () => {
		expect(
			sampleOf({
				type: "object",
				properties: {
					items: { type: "array", items: { type: "string" } },
					next: { enum: ["Reply", "Review"] },
					score: { type: "integer", minimum: 1 },
					ok: { type: "boolean" },
					choice: { anyOf: [{ type: "string" }, { type: "null" }] },
				},
			}),
		).toEqual({
			items: [],
			next: "Reply",
			score: 1,
			ok: false,
			choice: expect.any(String),
		});
	});

	it("is repeatable", () => {
		expect(random("a")).toBe(random("a"));
		expect(random("a")).not.toBe(random("b"));
		expect(
			utcDayStart(new Date("2026-12-14T23:30:00Z"), -1).toISOString(),
		).toBe("2026-12-13T00:00:00.000Z");
	});

	it("binds values sql.js accepts", () => {
		expect([true, false, undefined, null, 5, "x", 3n].map(toSqlValue)).toEqual([
			1,
			0,
			null,
			null,
			5,
			"x",
			3,
		]);
		expect(toSqlValue(new Date(1000))).toBe(1000);
	});
});

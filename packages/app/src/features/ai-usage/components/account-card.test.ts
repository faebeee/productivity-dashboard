import type { AiUsageReport } from "@dashboard/core/ai-usage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountCard } from "./account-card";

/** Renders a card with its report already loaded (no requests). */
function render(providerId: string, report: AiUsageReport) {
	const client = new QueryClient();
	const account = {
		id: "a1",
		providerId,
		name: "Work org",
		createdAt: new Date(0),
	};
	client.setQueryData(["ai-usage", "report", "a1"], report);
	return renderToStaticMarkup(
		createElement(
			QueryClientProvider,
			{ client },
			createElement(AccountCard, { account }),
		),
	);
}

describe("AccountCard", () => {
	it("shows cost first, limits, a daily chart and models", () => {
		const html = render("ollama-cloud", {
			periods: [
				{
					id: "today",
					label: "Today (UTC)",
					requests: 3,
					costUsd: 0.03,
					inputTokens: 3000,
					outputTokens: 300,
				},
				{ id: "30d", label: "Last 30 days", requests: 50, costUsd: 4.5 },
			],
			days: [
				{ day: "2026-12-13", requests: 2, costUsd: 0.02 },
				{ day: "2026-12-14", requests: 3, costUsd: 0.03 },
			],
			models: [{ model: "gpt-oss:120b", requests: 5, costUsd: 0.05 }],
			modelsPeriod: "Last 30 days",
			limits: [
				{ label: "Included credits", unit: "usd", remaining: 72.5, total: 100 },
			],
			notes: ["Days are UTC."],
		});
		expect(html).toContain("Work org");
		expect(html).toContain("Ollama Cloud");
		expect(html).toContain("$4.50");
		expect(html).toContain("3.3k tokens");
		expect(html).toContain("$72.50 of $100.00 left");
		expect(html).toContain("Cost per day");
		// No cost yet today still reads as money, like the other periods.
		expect(html).toContain("$0.03");
		expect(html).toContain("gpt-oss:120b");
		expect(html).toContain("Days are UTC.");
	});

	it("shows requests when there's no cost or daily data (Copilot)", () => {
		const html = render("github-copilot", {
			periods: [
				{ id: "today", label: "Today (UTC)", requests: 6, costUsd: 0 },
				{ id: "month", label: "December", requests: 320.5, costUsd: 1.2 },
			],
			models: [{ model: "Claude Opus 5.5", requests: 280, costUsd: 1.2 }],
			modelsPeriod: "December",
			limits: [],
			notes: [],
		});
		expect(html).toContain("GitHub Copilot");
		expect(html).toContain("320.5 requests");
		// Said once, by the models table: no chart to label.
		expect(html).toContain("Models, December");
		expect(html).not.toContain("Per model");
		expect(html).not.toContain("per day");
	});
});

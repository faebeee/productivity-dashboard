import type { AiUsageProviderDefinition } from "@dashboard/core/ai-usage";
import { anthropicUsageProvider } from "./providers/anthropic";
import { githubCopilotUsageProvider } from "./providers/github-copilot";
import { ollamaCloudUsageProvider } from "./providers/ollama-cloud";

/**
 * Providers whose usage you can follow on the AI usage page. Separate from
 * the LLM providers in `#/llm`: an account here only reads usage. Adding one
 * means writing its adapter in `providers/`, listing it here, and adding
 * its API URLs to `platform/http-allowlist.ts` and the Tauri capability.
 */
export const aiUsageProviders: readonly AiUsageProviderDefinition[] = [
	anthropicUsageProvider,
	ollamaCloudUsageProvider,
	githubCopilotUsageProvider,
];

export function getAiUsageProvider(
	id: string,
): AiUsageProviderDefinition | undefined {
	return aiUsageProviders.find((p) => p.id === id);
}

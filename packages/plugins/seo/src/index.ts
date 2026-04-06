/**
 * SEO Engine — EmDash CMS Plugin
 *
 * Content analysis, scoring, and extended structured data for EmDash.
 * Walks Portable Text trees for structurally perfect SEO analysis —
 * no HTML parsing, no regex guessing.
 *
 * @example
 * ```typescript
 * // live.config.ts
 * import { seoEngine } from "@dreams-engine/emdash-plugin-seo";
 *
 * export default defineConfig({
 *   plugins: [seoEngine()],
 * });
 * ```
 */

import type { PluginDescriptor, ResolvedPlugin } from "emdash";
import { definePlugin } from "emdash";

import { handleContentAfterSave } from "./handlers/content-save.js";
import { handleContentAudit, handleBrokenLinkCheck } from "./handlers/cron.js";
import { handlePageMetadata } from "./handlers/page-metadata.js";
import {
	analysisGetHandler,
	analysisRefreshHandler,
	setKeywordHandler,
} from "./routes/analysis.js";
import {
	dashboardStatsHandler,
	dashboardIssuesHandler,
	scoreDistributionHandler,
} from "./routes/dashboard.js";
import { hreflangGetHandler, hreflangSetHandler } from "./routes/hreflang.js";
import { brokenLinksHandler } from "./routes/link-check.js";
import {
	aiMetaDescriptionHandler,
	aiKeywordHandler,
	aiContentSuggestionsHandler,
	aiUsageHandler,
} from "./routes/ai.js";
import { auditTriggerHandler, auditStatusHandler } from "./routes/audit.js";
import { scoreHistoryHandler } from "./routes/history.js";
import { schemaGetHandler, schemaSetHandler } from "./routes/schema-config.js";
import {
	analysisGetSchema,
	analysisRefreshSchema,
	setKeywordSchema,
	dashboardIssuesSchema,
	schemaGetSchema,
	schemaSetSchema,
	hreflangGetSchema,
	hreflangSetSchema,
	brokenLinksSchema,
	scoreHistorySchema,
	aiSuggestSchema,
} from "./schemas.js";
import { SEO_STORAGE_CONFIG } from "./storage.js";

// ─── Plugin Descriptor (for live.config.ts) ──────────────────────

export function seoEngine(): PluginDescriptor {
	return {
		id: "seo-engine",
		version: "0.1.0",
		entrypoint: "@dreams-engine/emdash-plugin-seo",
		adminEntry: "@dreams-engine/emdash-plugin-seo/admin",
		capabilities: ["read:content", "page:inject", "network:fetch"],
		allowedHosts: ["*"],
		storage: {
			scores: {
				indexes: ["collection", "score", "updatedAt"],
			},
			linkChecks: {
				indexes: ["status", "lastCheckedAt", "contentId"],
			},
			scoreHistory: {
				indexes: ["contentId", "date"],
			},
		},
		adminPages: [
			{ path: "/", label: "SEO Dashboard", icon: "chart-bar" },
			{ path: "/broken-links", label: "Broken Links", icon: "link-break" },
			{ path: "/hreflang", label: "International", icon: "globe" },
		],
		adminWidgets: [{ id: "seo-health", title: "SEO Health", size: "half" }],
	};
}

// ─── Plugin Implementation ───────────────────────────────────────

export function createPlugin(): ResolvedPlugin {
	return definePlugin({
		id: "seo-engine",
		version: "0.1.0",
		capabilities: ["read:content", "page:inject", "network:fetch"],
		allowedHosts: ["*"],

		storage: SEO_STORAGE_CONFIG,

		hooks: {
			"plugin:activate": {
				handler: async (_event, ctx) => {
					if (ctx.cron) {
						await ctx.cron.schedule("link-check", { schedule: "@weekly" });
						await ctx.cron.schedule("audit", { schedule: "0 3 * * *" });
					}
				},
			},

			"content:afterSave": {
				handler: handleContentAfterSave,
			},

			"page:metadata": {
				handler: handlePageMetadata,
			},

			cron: {
				handler: async (event, ctx) => {
					if (event.name === "link-check") {
						await handleBrokenLinkCheck(ctx);
					} else if (event.name === "audit") {
						await handleContentAudit(ctx);
					}
				},
			},
		},

		routes: {
			// Required by admin framework even when using React (adminEntry)
			admin: {
				handler: async () => ({ blocks: [] }),
			},

			"analysis/get": {
				input: analysisGetSchema,
				handler: analysisGetHandler as never,
			},
			"analysis/refresh": {
				input: analysisRefreshSchema,
				handler: analysisRefreshHandler as never,
			},
			"analysis/set-keyword": {
				input: setKeywordSchema,
				handler: setKeywordHandler as never,
			},

			"dashboard/stats": {
				handler: dashboardStatsHandler,
			},
			"dashboard/issues": {
				input: dashboardIssuesSchema,
				handler: dashboardIssuesHandler as never,
			},
			"dashboard/distribution": {
				handler: scoreDistributionHandler,
			},

			"schema/get": {
				input: schemaGetSchema,
				handler: schemaGetHandler as never,
			},
			"schema/set": {
				input: schemaSetSchema,
				handler: schemaSetHandler as never,
			},

			"hreflang/get": {
				input: hreflangGetSchema,
				handler: hreflangGetHandler as never,
			},
			"hreflang/set": {
				input: hreflangSetSchema,
				handler: hreflangSetHandler as never,
			},

			"links/broken": {
				input: brokenLinksSchema,
				handler: brokenLinksHandler as never,
			},

			"audit/trigger": {
				handler: auditTriggerHandler,
			},
			"audit/status": {
				handler: auditStatusHandler,
			},

			"history/get": {
				input: scoreHistorySchema,
				handler: scoreHistoryHandler as never,
			},

			"ai/meta-descriptions": {
				input: aiSuggestSchema,
				handler: aiMetaDescriptionHandler as never,
			},
			"ai/keywords": {
				input: aiSuggestSchema,
				handler: aiKeywordHandler as never,
			},
			"ai/suggestions": {
				input: aiSuggestSchema,
				handler: aiContentSuggestionsHandler as never,
			},
			"ai/usage": {
				handler: aiUsageHandler,
			},
		},

		admin: {
			entry: "@dreams-engine/emdash-plugin-seo/admin",
			settingsSchema: {
				minWordCount: {
					type: "number",
					label: "Minimum Word Count",
					description: "Minimum words for a content item to score well",
					default: 300,
				},
				readabilityTarget: {
					type: "number",
					label: "Readability Target (Flesch-Kincaid)",
					description: "Target reading ease score (0-100, higher = easier)",
					default: 60,
				},
				focusKeywordRequired: {
					type: "boolean",
					label: "Require Focus Keyword",
					description: "Penalize content without a focus keyword",
					default: false,
				},
				defaultSchemaType: {
					type: "select",
					label: "Default Schema.org Type",
					options: [
						{ value: "BlogPosting", label: "BlogPosting (default)" },
						{ value: "Article", label: "Article" },
						{ value: "NewsArticle", label: "NewsArticle" },
						{ value: "FAQPage", label: "FAQ Page" },
						{ value: "HowTo", label: "How-To" },
						{ value: "LocalBusiness", label: "Local Business" },
						{ value: "Product", label: "Product" },
					],
					default: "BlogPosting",
				},
				aiProvider: {
					type: "select",
					label: "AI Provider",
					description: "Choose your LLM provider. Bring your own key — you control your costs.",
					options: [
						{ value: "anthropic", label: "Anthropic (Claude)" },
						{ value: "openai", label: "OpenAI (GPT)" },
						{ value: "google", label: "Google (Gemini)" },
						{ value: "custom", label: "Custom (OpenAI-compatible)" },
					],
					default: "anthropic",
				},
				aiApiKey: {
					type: "secret",
					label: "AI API Key",
					description: "API key for your selected provider",
				},
				aiModel: {
					type: "string",
					label: "Model ID",
					description: "Model to use (e.g. claude-haiku-4-5-20251001, gpt-4.1-mini, gemini-2.0-flash)",
					default: "claude-haiku-4-5-20251001",
				},
				aiCustomEndpoint: {
					type: "string",
					label: "Custom Endpoint URL",
					description: "Only for Custom provider (Ollama, LM Studio, vLLM, etc.)",
				},
				aiCustomModel: {
					type: "string",
					label: "Custom Model Name",
					description: "Model name for custom endpoint (e.g. llama3, qwen2.5)",
				},
				aiMaxRequestsPerHour: {
					type: "number",
					label: "AI Requests per Hour",
					description: "Rate limit for AI suggestions per hour",
					default: 20,
				},
				aiMaxTokensPerDay: {
					type: "number",
					label: "AI Daily Token Budget",
					description: "Maximum tokens used per day (across all AI features)",
					default: 50000,
				},
			},
			pages: [
				{ path: "/", label: "SEO Dashboard", icon: "chart-bar" },
				{ path: "/broken-links", label: "Broken Links", icon: "link-break" },
				{ path: "/hreflang", label: "International", icon: "globe" },
			],
			widgets: [{ id: "seo-health", title: "SEO Health", size: "half" }],
			editorPanels: [
				{ id: "analysis", label: "SEO Analysis" },
			],
		},
	});
}

export default createPlugin;

export type * from "./types.js";

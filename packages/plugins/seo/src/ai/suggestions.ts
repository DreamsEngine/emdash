/**
 * AI suggestion orchestrator.
 *
 * Provider-agnostic: works with Claude, OpenAI, Gemini, Qwen,
 * or any OpenAI-compatible endpoint (Ollama, LM Studio, vLLM).
 *
 * Combines rate limiting, prompt building, and API calls.
 * Each function returns suggestions or an error — never throws.
 */

import type { PluginContext } from "emdash";

import { callLLM, DEFAULT_PROVIDER, DEFAULT_MODEL } from "./client.js";
import {
	buildMetaDescriptionPrompt,
	buildKeywordSuggestionsPrompt,
	buildContentSuggestionsPrompt,
} from "./prompts.js";
import {
	checkRateLimit,
	recordUsage,
	DEFAULT_RATE_LIMITS,
} from "./rate-limiter.js";
import type { CheckResult } from "../types.js";

// ─── Types ──────────────────────────────────────────────────────

export interface MetaDescriptionSuggestion {
	descriptions: string[];
}

export interface KeywordSuggestion {
	keywords: Array<{ keyword: string; reason: string }>;
}

export interface ContentSuggestion {
	suggestions: Array<{
		category: "content" | "structure" | "meta" | "readability";
		suggestion: string;
		priority: "high" | "medium" | "low";
	}>;
}

export interface AiSuggestionResult<T> {
	data: T | null;
	error: string | null;
	rateLimited: boolean;
}

// ─── Output Validators ──────────────────────────────────────────
// Strict validation of AI responses. Never trust raw LLM output.

function validateDescriptions(data: unknown): MetaDescriptionSuggestion | null {
	if (!data || typeof data !== "object") return null;
	const obj = data as Record<string, unknown>;
	if (!Array.isArray(obj.descriptions)) return null;
	const valid = (obj.descriptions as unknown[])
		.filter((d): d is string => typeof d === "string" && d.length > 0)
		.slice(0, 5)
		.map((d) => d.slice(0, 300));
	return valid.length > 0 ? { descriptions: valid } : null;
}

function validateKeywords(data: unknown): KeywordSuggestion | null {
	if (!data || typeof data !== "object") return null;
	const obj = data as Record<string, unknown>;
	if (!Array.isArray(obj.keywords)) return null;
	const valid = (obj.keywords as unknown[])
		.filter((k): k is { keyword: string; reason: string } =>
			typeof k === "object" && k !== null &&
			typeof (k as Record<string, unknown>).keyword === "string" &&
			typeof (k as Record<string, unknown>).reason === "string",
		)
		.slice(0, 10)
		.map((k) => ({
			keyword: (k.keyword as string).slice(0, 100),
			reason: (k.reason as string).slice(0, 300),
		}));
	return valid.length > 0 ? { keywords: valid } : null;
}

function validateSuggestions(data: unknown): ContentSuggestion | null {
	if (!data || typeof data !== "object") return null;
	const obj = data as Record<string, unknown>;
	if (!Array.isArray(obj.suggestions)) return null;
	const validCategories = new Set(["content", "structure", "meta", "readability"]);
	const validPriorities = new Set(["high", "medium", "low"]);
	const valid = (obj.suggestions as unknown[])
		.filter((s): s is Record<string, unknown> =>
			typeof s === "object" && s !== null &&
			typeof (s as Record<string, unknown>).suggestion === "string",
		)
		.slice(0, 10)
		.map((s) => ({
			category: (validCategories.has(s.category as string) ? s.category : "content") as ContentSuggestion["suggestions"][number]["category"],
			suggestion: (s.suggestion as string).slice(0, 500),
			priority: (validPriorities.has(s.priority as string) ? s.priority : "medium") as ContentSuggestion["suggestions"][number]["priority"],
		}));
	return valid.length > 0 ? { suggestions: valid } : null;
}

// ─── Helpers ────────────────────────────────────────────────────

async function getAiConfig(ctx: PluginContext) {
	const apiKey = await ctx.kv.get<string>("settings:aiApiKey");
	const providerId = (await ctx.kv.get<string>("settings:aiProvider")) ?? DEFAULT_PROVIDER;
	const model = (await ctx.kv.get<string>("settings:aiModel")) ?? DEFAULT_MODEL;
	const customEndpoint = await ctx.kv.get<string>("settings:aiCustomEndpoint");
	const customModel = await ctx.kv.get<string>("settings:aiCustomModel");

	return { apiKey, providerId, model, customEndpoint, customModel };
}

async function getRateLimits(ctx: PluginContext) {
	const maxReqHour = await ctx.kv.get<number>("settings:aiMaxRequestsPerHour");
	const maxTokDay = await ctx.kv.get<number>("settings:aiMaxTokensPerDay");
	const maxTokMonth = await ctx.kv.get<number>("settings:aiMaxTokensPerMonth");

	return {
		maxRequestsPerHour: maxReqHour ?? DEFAULT_RATE_LIMITS.maxRequestsPerHour,
		maxTokensPerDay: maxTokDay ?? DEFAULT_RATE_LIMITS.maxTokensPerDay,
		maxTokensPerMonth: maxTokMonth ?? DEFAULT_RATE_LIMITS.maxTokensPerMonth,
	};
}

async function preflight(ctx: PluginContext): Promise<{
	ok: boolean;
	providerId?: string;
	apiKey?: string;
	model?: string;
	customEndpoint?: string;
	customModel?: string;
	error?: string;
	rateLimited?: boolean;
}> {
	const config = await getAiConfig(ctx);

	if (!config.apiKey) {
		return { ok: false, error: "No API key configured. Add it in plugin settings under AI Configuration." };
	}

	if (!ctx.http) {
		return { ok: false, error: "Network access not available (missing network:fetch capability)" };
	}

	if (config.providerId === "custom" && !config.customEndpoint) {
		return { ok: false, error: "Custom provider selected but no endpoint URL configured." };
	}

	const limits = await getRateLimits(ctx);
	const rateCheck = await checkRateLimit(ctx.kv, limits);
	if (!rateCheck.allowed) {
		return { ok: false, error: rateCheck.reason, rateLimited: true };
	}

	return {
		ok: true,
		providerId: config.providerId,
		apiKey: config.apiKey,
		model: config.model,
		customEndpoint: config.customEndpoint ?? undefined,
		customModel: config.customModel ?? undefined,
	};
}

async function callWithTracking<T>(
	ctx: PluginContext,
	prompt: string,
): Promise<AiSuggestionResult<T>> {
	const check = await preflight(ctx);
	if (!check.ok) {
		return { data: null, error: check.error!, rateLimited: !!check.rateLimited };
	}

	const result = await callLLM<T>(
		{
			providerId: check.providerId!,
			apiKey: check.apiKey!,
			model: check.model!,
			customEndpoint: check.customEndpoint,
			customModel: check.customModel,
			fetch: ctx.http!.fetch,
		},
		prompt,
	);

	if (result.tokensUsed > 0) {
		await recordUsage(ctx.kv, result.tokensUsed);
	}

	return { data: result.data, error: result.error, rateLimited: false };
}

// ─── Public API ─────────────────────────────────────────────────

export async function suggestMetaDescriptions(
	ctx: PluginContext,
	title: string,
	content: string,
	language: string = "en",
): Promise<AiSuggestionResult<MetaDescriptionSuggestion>> {
	const prompt = buildMetaDescriptionPrompt(title, content, language);
	const result = await callWithTracking<MetaDescriptionSuggestion>(ctx, prompt);
	if (result.data) {
		const validated = validateDescriptions(result.data);
		if (!validated) return { data: null, error: "AI returned invalid response structure", rateLimited: false };
		return { ...result, data: validated };
	}
	return result;
}

export async function suggestKeywords(
	ctx: PluginContext,
	title: string,
	content: string,
	language: string = "en",
): Promise<AiSuggestionResult<KeywordSuggestion>> {
	const prompt = buildKeywordSuggestionsPrompt(title, content, language);
	const result = await callWithTracking<KeywordSuggestion>(ctx, prompt);
	if (result.data) {
		const validated = validateKeywords(result.data);
		if (!validated) return { data: null, error: "AI returned invalid response structure", rateLimited: false };
		return { ...result, data: validated };
	}
	return result;
}

export async function suggestContentImprovements(
	ctx: PluginContext,
	title: string,
	content: string,
	checks: CheckResult[],
	language: string = "en",
): Promise<AiSuggestionResult<ContentSuggestion>> {
	const prompt = buildContentSuggestionsPrompt(title, content, checks, language);
	const result = await callWithTracking<ContentSuggestion>(ctx, prompt);
	if (result.data) {
		const validated = validateSuggestions(result.data);
		if (!validated) return { data: null, error: "AI returned invalid response structure", rateLimited: false };
		return { ...result, data: validated };
	}
	return result;
}

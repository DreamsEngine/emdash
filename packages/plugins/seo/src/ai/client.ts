/**
 * Provider-agnostic LLM client for SEO suggestions.
 *
 * Supports any provider that speaks OpenAI chat completions format
 * (OpenAI, Gemini, Qwen, Ollama, LM Studio, vLLM, etc.)
 * plus Anthropic's native format for Claude models.
 *
 * Users bring their own key, pick their provider and model.
 */

import { SYSTEM_PROMPT } from "./prompts.js";

const MAX_TOKENS = 1024;

// ─── Provider Definitions ───────────────────────────────────────

export interface ProviderConfig {
	id: string;
	label: string;
	apiUrl: string;
	format: "openai" | "anthropic";
	authHeader: string;
	authPrefix: string;
	models: ModelOption[];
}

export interface ModelOption {
	id: string;
	label: string;
}

export const PROVIDERS: ProviderConfig[] = [
	{
		id: "anthropic",
		label: "Anthropic (Claude)",
		apiUrl: "https://api.anthropic.com/v1/messages",
		format: "anthropic",
		authHeader: "x-api-key",
		authPrefix: "",
		models: [
			{ id: "claude-haiku-4-5-20251001", label: "Haiku 4.5 — fast, cheap" },
			{ id: "claude-sonnet-4-6", label: "Sonnet 4.6 — balanced" },
			{ id: "claude-opus-4-6", label: "Opus 4.6 — most capable" },
		],
	},
	{
		id: "openai",
		label: "OpenAI",
		apiUrl: "https://api.openai.com/v1/chat/completions",
		format: "openai",
		authHeader: "Authorization",
		authPrefix: "Bearer ",
		models: [
			{ id: "gpt-4.1-mini", label: "GPT-4.1 Mini — fast, cheap" },
			{ id: "gpt-4.1", label: "GPT-4.1 — balanced" },
			{ id: "o3-mini", label: "o3-mini — reasoning" },
		],
	},
	{
		id: "google",
		label: "Google (Gemini)",
		apiUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
		format: "openai",
		authHeader: "Authorization",
		authPrefix: "Bearer ",
		models: [
			{ id: "gemini-2.0-flash", label: "Gemini 2.0 Flash — fast" },
			{ id: "gemini-2.5-pro", label: "Gemini 2.5 Pro — capable" },
		],
	},
	{
		id: "custom",
		label: "Custom (OpenAI-compatible)",
		apiUrl: "",
		format: "openai",
		authHeader: "Authorization",
		authPrefix: "Bearer ",
		models: [],
	},
];

export const DEFAULT_PROVIDER = "anthropic";
export const DEFAULT_MODEL = "claude-haiku-4-5-20251001";

// ─── Client Interface ───────────────────────────────────────────

export interface AiClientConfig {
	providerId: string;
	apiKey: string;
	model: string;
	customEndpoint?: string;
	customModel?: string;
	fetch: (url: string, init?: RequestInit) => Promise<Response>;
}

export interface AiResponse<T> {
	data: T | null;
	tokensUsed: number;
	error: string | null;
}

// ─── Response Parsing ───────────────────────────────────────────

interface AnthropicResponse {
	content: Array<{ type: string; text?: string }>;
	usage?: { input_tokens?: number; output_tokens?: number };
}

interface OpenAiResponse {
	choices: Array<{ message?: { content?: string } }>;
	usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
}

function extractAnthropicText(body: AnthropicResponse): { text: string | null; tokens: number } {
	const textContent = body.content?.find((c) => c.type === "text");
	const tokens = (body.usage?.input_tokens ?? 0) + (body.usage?.output_tokens ?? 0);
	return { text: textContent?.text ?? null, tokens };
}

function extractOpenAiText(body: OpenAiResponse): { text: string | null; tokens: number } {
	const text = body.choices?.[0]?.message?.content ?? null;
	const tokens = body.usage?.total_tokens ?? 0;
	return { text, tokens };
}

function parseJsonResponse(text: string): unknown {
	let cleaned = text.trim();
	if (cleaned.startsWith("```")) {
		cleaned = cleaned.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
	}
	return JSON.parse(cleaned);
}

// ─── Request Building ───────────────────────────────────────────

function buildAnthropicRequest(model: string, userPrompt: string): string {
	return JSON.stringify({
		model,
		max_tokens: MAX_TOKENS,
		system: SYSTEM_PROMPT,
		messages: [{ role: "user", content: userPrompt }],
	});
}

function buildOpenAiRequest(model: string, userPrompt: string): string {
	return JSON.stringify({
		model,
		max_tokens: MAX_TOKENS,
		messages: [
			{ role: "system", content: SYSTEM_PROMPT },
			{ role: "user", content: userPrompt },
		],
	});
}

// ─── Main Client ────────────────────────────────────────────────

export async function callLLM<T>(
	config: AiClientConfig,
	userPrompt: string,
): Promise<AiResponse<T>> {
	const provider = PROVIDERS.find((p) => p.id === config.providerId);
	if (!provider) {
		return { data: null, tokensUsed: 0, error: `Unknown provider: ${config.providerId}` };
	}

	const apiUrl = config.providerId === "custom"
		? config.customEndpoint
		: provider.apiUrl;

	if (!apiUrl) {
		return { data: null, tokensUsed: 0, error: "No API endpoint configured" };
	}

	const model = config.providerId === "custom"
		? (config.customModel || config.model)
		: config.model;

	const headers: Record<string, string> = {
		"Content-Type": "application/json",
		[provider.authHeader]: provider.authPrefix + config.apiKey,
	};

	if (provider.format === "anthropic") {
		headers["anthropic-version"] = "2023-06-01";
	}

	const body = provider.format === "anthropic"
		? buildAnthropicRequest(model, userPrompt)
		: buildOpenAiRequest(model, userPrompt);

	try {
		const response = await config.fetch(apiUrl, {
			method: "POST",
			headers,
			body,
		});

		if (!response.ok) {
			const errorBody = await response.text().catch(() => "");
			return {
				data: null,
				tokensUsed: 0,
				error: `API error ${response.status}: ${errorBody.slice(0, 200)}`,
			};
		}

		const responseBody = await response.json();

		const { text, tokens } = provider.format === "anthropic"
			? extractAnthropicText(responseBody as AnthropicResponse)
			: extractOpenAiText(responseBody as OpenAiResponse);

		if (!text) {
			return { data: null, tokensUsed: tokens, error: "No text in API response" };
		}

		try {
			const parsed = parseJsonResponse(text) as T;
			return { data: parsed, tokensUsed: tokens, error: null };
		} catch {
			return { data: null, tokensUsed: tokens, error: "Failed to parse AI response as JSON" };
		}
	} catch (error) {
		return {
			data: null,
			tokensUsed: 0,
			error: error instanceof Error ? error.message : "Unknown error",
		};
	}
}

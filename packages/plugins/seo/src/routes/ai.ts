import type { z } from "astro/zod";
import type { RouteContext } from "emdash";

import {
	suggestMetaDescriptions,
	suggestKeywords,
	suggestContentImprovements,
	getUsageStats,
} from "../ai/index.js";
import {
	analyzePortableText,
	findPortableTextFields,
	runAllChecks,
	calculateTotalScore,
	scoreToGrade,
} from "../analysis/index.js";
import type { aiSuggestSchema } from "../schemas.js";
import { DEFAULT_SETTINGS } from "../types.js";

type AiSuggestInput = z.infer<typeof aiSuggestSchema>;

export async function aiMetaDescriptionHandler(ctx: RouteContext<AiSuggestInput>) {
	const { collection, contentId, language } = ctx.input;

	if (!ctx.content) {
		return { error: "Content access not available" };
	}

	const item = await ctx.content.get(collection, contentId);
	if (!item) return { error: "Content not found" };

	const content = item.data;
	const title = (content.title as string) ?? "";

	const ptFields = findPortableTextFields(content);
	const allBlocks = ptFields.flat();
	const analysis = analyzePortableText(allBlocks);

	const result = await suggestMetaDescriptions(ctx, title, analysis.plainText, language);
	return result;
}

export async function aiKeywordHandler(ctx: RouteContext<AiSuggestInput>) {
	const { collection, contentId, language } = ctx.input;

	if (!ctx.content) {
		return { error: "Content access not available" };
	}

	const item = await ctx.content.get(collection, contentId);
	if (!item) return { error: "Content not found" };

	const content = item.data;
	const title = (content.title as string) ?? "";

	const ptFields = findPortableTextFields(content);
	const allBlocks = ptFields.flat();
	const analysis = analyzePortableText(allBlocks);

	const result = await suggestKeywords(ctx, title, analysis.plainText, language);
	return result;
}

export async function aiContentSuggestionsHandler(ctx: RouteContext<AiSuggestInput>) {
	const { collection, contentId, language } = ctx.input;

	if (!ctx.content) {
		return { error: "Content access not available" };
	}

	const item = await ctx.content.get(collection, contentId);
	if (!item) return { error: "Content not found" };

	const content = item.data;
	const title = (content.title as string) ?? "";

	const ptFields = findPortableTextFields(content);
	const allBlocks = ptFields.flat();
	const analysis = analyzePortableText(allBlocks);

	const minWordCount =
		(await ctx.kv.get<number>("settings:minWordCount")) ?? DEFAULT_SETTINGS.minWordCount;
	const readabilityTarget =
		(await ctx.kv.get<number>("settings:readabilityTarget")) ?? DEFAULT_SETTINGS.readabilityTarget;
	const focusKeywordRequired =
		(await ctx.kv.get<boolean>("settings:focusKeywordRequired")) ?? DEFAULT_SETTINGS.focusKeywordRequired;
	const defaultSchemaType =
		(await ctx.kv.get<string>("settings:defaultSchemaType")) ?? DEFAULT_SETTINGS.defaultSchemaType;

	const settings = { minWordCount, readabilityTarget, focusKeywordRequired, defaultSchemaType };

	const focusKeyword = await ctx.kv.get<string>(`state:keyword:${collection}:${contentId}`);
	const meta = {
		title,
		slug: (content.slug as string) ?? "",
		seoTitle: (content.seoTitle as string) ?? null,
		seoDescription: (content.seoDescription as string) ?? null,
	};

	const checks = runAllChecks(analysis, meta, settings, focusKeyword);

	const result = await suggestContentImprovements(ctx, title, analysis.plainText, checks, language);
	return result;
}

export async function aiUsageHandler(ctx: RouteContext) {
	const stats = await getUsageStats(ctx.kv);
	return stats;
}

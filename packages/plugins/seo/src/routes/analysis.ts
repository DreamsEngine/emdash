import type { z } from "astro/zod";
import type { RouteContext } from "emdash";

import { sanitizeString } from "../sanitize.js";
import {
	analyzePortableText,
	findPortableTextFields,
	runAllChecks,
	calculateTotalScore,
	scoreToGrade,
	detectSchemaType,
} from "../analysis/index.js";
import type { analysisGetSchema, analysisRefreshSchema, setKeywordSchema } from "../schemas.js";
import type { StoredSeoScore, ContentMeta } from "../types.js";
import { DEFAULT_SETTINGS } from "../types.js";

type AnalysisGetInput = z.infer<typeof analysisGetSchema>;
type AnalysisRefreshInput = z.infer<typeof analysisRefreshSchema>;
type SetKeywordInput = z.infer<typeof setKeywordSchema>;

export async function analysisGetHandler(
	ctx: RouteContext<AnalysisGetInput>,
): Promise<StoredSeoScore | null> {
	const { collection, contentId } = ctx.input;
	return ctx.storage.scores!.get(`${collection}:${contentId}`) as Promise<StoredSeoScore | null>;
}

async function runAnalysis(
	ctx: RouteContext<AnalysisRefreshInput>,
): Promise<StoredSeoScore | null> {
	const { collection, contentId } = ctx.input;

	if (!ctx.content) {
		ctx.log.error("Content access not available (missing read:content capability)");
		return null;
	}

	const item = await ctx.content.get(collection, contentId);
	if (!item) return null;

	const content = item.data;
	const ptFields = findPortableTextFields(content);
	if (ptFields.length === 0) return null;

	const allBlocks = ptFields.flat();
	const analysis = analyzePortableText(allBlocks);

	const focusKeyword = await ctx.kv.get<string>(`state:keyword:${collection}:${contentId}`);

	const minWordCount =
		(await ctx.kv.get<number>("settings:minWordCount")) ?? DEFAULT_SETTINGS.minWordCount;
	const readabilityTarget =
		(await ctx.kv.get<number>("settings:readabilityTarget")) ?? DEFAULT_SETTINGS.readabilityTarget;
	const focusKeywordRequired =
		(await ctx.kv.get<boolean>("settings:focusKeywordRequired")) ??
		DEFAULT_SETTINGS.focusKeywordRequired;
	const defaultSchemaType =
		(await ctx.kv.get<string>("settings:defaultSchemaType")) ?? DEFAULT_SETTINGS.defaultSchemaType;

	const settings = { minWordCount, readabilityTarget, focusKeywordRequired, defaultSchemaType };

	const meta: ContentMeta = {
		title: (content.title as string) ?? "",
		slug: (content.slug as string) ?? "",
		seoTitle: (content.seoTitle as string) ?? null,
		seoDescription: (content.seoDescription as string) ?? null,
	};

	const checks = runAllChecks(analysis, meta, settings, focusKeyword);
	const score = calculateTotalScore(checks);
	const grade = scoreToGrade(score);

	const schemaResult = detectSchemaType(allBlocks, {
		wordCount: analysis.wordCount,
		publishedAt: (content.publishedAt as string) ?? undefined,
	});

	const stored: StoredSeoScore = {
		collection,
		contentId,
		contentTitle: meta.title,
		contentSlug: meta.slug,
		score,
		grade,
		focusKeyword: focusKeyword ?? null,
		checks,
		detectedSchema: schemaResult.detected,
		schemaConfidence: schemaResult.confidence,
		schemaSignals: schemaResult.signals,
		updatedAt: new Date().toISOString(),
	};

	await ctx.storage.scores!.put(`${collection}:${contentId}`, stored);
	return stored;
}

export async function analysisRefreshHandler(
	ctx: RouteContext<AnalysisRefreshInput>,
): Promise<StoredSeoScore | null> {
	return runAnalysis(ctx);
}

export async function setKeywordHandler(
	ctx: RouteContext<SetKeywordInput>,
): Promise<StoredSeoScore | null> {
	const { collection, contentId, keyword } = ctx.input;
	const sanitized = sanitizeString(keyword, 100);

	await ctx.kv.set(`state:keyword:${collection}:${contentId}`, sanitized);

	return runAnalysis(ctx as unknown as RouteContext<AnalysisRefreshInput>);
}

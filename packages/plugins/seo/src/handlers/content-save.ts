import type { ContentHookEvent, PluginContext } from "emdash";

import {
	analyzePortableText,
	findPortableTextFields,
	runAllChecks,
	calculateTotalScore,
	scoreToGrade,
	detectSchemaType,
} from "../analysis/index.js";
import { getSettings } from "../settings.js";
import type { StoredSeoScore, StoredScoreHistory, ContentMeta } from "../types.js";

// Simple string hash — fast, deterministic, sufficient for change detection
function hashContent(blocks: unknown[]): string {
	const json = JSON.stringify(blocks);
	let h = 0;
	for (let i = 0; i < json.length; i++) {
		h = ((h << 5) - h + json.charCodeAt(i)) | 0;
	}
	return h.toString(36);
}

export async function handleContentAfterSave(
	event: ContentHookEvent,
	ctx: PluginContext,
): Promise<void> {
	const { content, collection } = event;
	const contentId = content.id as string;

	const ptFields = findPortableTextFields(content);
	if (ptFields.length === 0) return;

	const allBlocks = ptFields.flat();

	// Skip analysis if content hasn't changed
	const currentHash = hashContent(allBlocks);
	const metaHash = `${(content.title as string) ?? ""}|${(content.seoTitle as string) ?? ""}|${(content.seoDescription as string) ?? ""}`;
	const fullHash = `${currentHash}:${metaHash}`;
	const previousHash = await ctx.kv.get<string>(`state:hash:${collection}:${contentId}`);

	if (previousHash === fullHash) {
		ctx.log.debug(`SEO: skipping analysis for ${collection}:${contentId} (content unchanged)`);
		return;
	}

	const analysis = analyzePortableText(allBlocks);

	const [focusKeyword, settings] = await Promise.all([
		ctx.kv.get<string>(`state:keyword:${collection}:${contentId}`),
		getSettings(ctx.kv),
	]);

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
	await ctx.kv.set(`state:hash:${collection}:${contentId}`, fullHash);

	const today = new Date().toISOString().split("T")[0]!;
	const history: StoredScoreHistory = {
		contentId,
		collection,
		score,
		grade,
		date: today,
	};
	await ctx.storage.scoreHistory!.put(`${contentId}:${today}`, history);

	ctx.log.debug(`SEO score updated: ${collection}:${contentId} = ${score} (${grade})`);
}

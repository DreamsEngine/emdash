import type { PluginContext } from "emdash";

import {
	analyzePortableText,
	findPortableTextFields,
	runAllChecks,
	calculateTotalScore,
	scoreToGrade,
	analyzeLinks,
} from "../analysis/index.js";
import { getSettings } from "../settings.js";
import type {
	StoredSeoScore,
	StoredLinkCheck,
	StoredScoreHistory,
	ContentMeta,
} from "../types.js";

const MAX_LINK_CHECKS_PER_RUN = 200;
const LINK_CHECK_TIMEOUT_MS = 5000;

function urlHash(url: string): string {
	let hash = 0;
	for (let i = 0; i < url.length; i++) {
		const char = url.charCodeAt(i);
		hash = ((hash << 5) - hash + char) | 0;
	}
	return Math.abs(hash).toString(36);
}

export async function handleBrokenLinkCheck(ctx: PluginContext): Promise<void> {
	if (!ctx.http) {
		ctx.log.warn("Broken link check skipped: network:fetch capability not available");
		return;
	}

	ctx.log.info("Starting broken link check");
	const externalUrls = new Map<string, { contentId: string; collection: string }>();

	if (ctx.content) {
		for (const collection of ["posts", "pages"]) {
			let contentCursor: string | undefined;
			do {
				let result;
				try {
					result = await ctx.content.list(collection, { limit: 50, cursor: contentCursor });
				} catch {
					break;
				}
				if (!result?.items) break;

				for (const item of result.items) {
					const content = item.data as Record<string, unknown>;
					const contentId = (item.id ?? content.id) as string;
					if (!contentId) continue;

					const urls = extractExternalUrlsFromContent(content);
					for (const url of urls) {
						if (!externalUrls.has(url)) {
							externalUrls.set(url, { contentId, collection });
						}
					}
				}
				contentCursor = result.cursor;
			} while (contentCursor);
		}
	}

	let checked = 0;
	for (const [url, ref] of externalUrls) {
		if (checked >= MAX_LINK_CHECKS_PER_RUN) break;

		const result = await checkUrl(url, ctx);
		const stored: StoredLinkCheck = {
			url,
			status: result.status,
			statusCode: result.statusCode,
			contentId: ref.contentId,
			collection: ref.collection,
			lastCheckedAt: new Date().toISOString(),
			errorMessage: result.errorMessage,
		};

		await ctx.storage.linkChecks!.put(urlHash(url), stored);
		checked++;
	}

	ctx.log.info(`Broken link check complete: ${checked} URLs checked`);
}

function extractExternalUrlsFromContent(content: Record<string, unknown>): string[] {
	const ptFields = findPortableTextFields(content);
	if (ptFields.length === 0) return [];

	const allBlocks = ptFields.flat();
	const analysis = analyzePortableText(allBlocks);
	const linkResult = analyzeLinks(analysis.links);
	return linkResult.externalUrls;
}

async function checkUrl(
	url: string,
	ctx: PluginContext,
): Promise<{ status: StoredLinkCheck["status"]; statusCode: number | null; errorMessage: string | null }> {
	try {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), LINK_CHECK_TIMEOUT_MS);

		const response = await ctx.http!.fetch(url, {
			method: "HEAD",
			signal: controller.signal,
			redirect: "follow",
		});

		clearTimeout(timeout);

		if (response.ok) {
			return { status: "ok", statusCode: response.status, errorMessage: null };
		}
		if (response.status >= 300 && response.status < 400) {
			return { status: "redirect", statusCode: response.status, errorMessage: null };
		}
		return { status: "broken", statusCode: response.status, errorMessage: response.statusText };
	} catch (error) {
		if (error instanceof Error && error.name === "AbortError") {
			return { status: "timeout", statusCode: null, errorMessage: "Request timed out" };
		}
		return {
			status: "error",
			statusCode: null,
			errorMessage: error instanceof Error ? error.message : "Unknown error",
		};
	}
}

export async function handleContentAudit(ctx: PluginContext): Promise<void> {
	if (!ctx.content) {
		ctx.log.warn("Content audit skipped: read:content capability not available");
		return;
	}

	const inProgress = await ctx.kv.get<boolean>("state:auditInProgress");
	if (inProgress) {
		ctx.log.info("Content audit already in progress, skipping");
		return;
	}

	await ctx.kv.set("state:auditInProgress", true);
	ctx.log.info("Starting content audit");

	const settings = await getSettings(ctx.kv);
	let totalAnalyzed = 0;
	const today = new Date().toISOString().split("T")[0]!;

	try {
		const collections = await ctx.content.list("_collections");
		const collectionSlugs: string[] = [];

		if (collections?.items) {
			for (const item of collections.items) {
				const data = item.data as Record<string, unknown>;
				if (typeof data.slug === "string") {
					collectionSlugs.push(data.slug);
				}
			}
		}

		if (collectionSlugs.length === 0) {
			collectionSlugs.push("posts", "pages");
		}

		for (const collection of collectionSlugs) {
			let contentCursor: string | undefined;

			do {
				let result;
				try {
					result = await ctx.content.list(collection, {
						limit: 50,
						cursor: contentCursor,
					});
				} catch {
					break;
				}

				if (!result?.items) break;

				for (const item of result.items) {
					const content = item.data as Record<string, unknown>;
					const contentId = (item.id ?? content.id) as string;
					if (!contentId) continue;

					const ptFields = findPortableTextFields(content);
					if (ptFields.length === 0) continue;

					const allBlocks = ptFields.flat();
					const analysis = analyzePortableText(allBlocks);

					const focusKeyword = await ctx.kv.get<string>(
						`state:keyword:${collection}:${contentId}`,
					);

					const meta: ContentMeta = {
						title: (content.title as string) ?? "",
						slug: (content.slug as string) ?? "",
						seoTitle: (content.seoTitle as string) ?? null,
						seoDescription: (content.seoDescription as string) ?? null,
					};

					const checks = runAllChecks(analysis, meta, settings, focusKeyword);
					const score = calculateTotalScore(checks);
					const grade = scoreToGrade(score);

					const stored: StoredSeoScore = {
						collection,
						contentId,
						contentTitle: meta.title,
						contentSlug: meta.slug,
						score,
						grade,
						focusKeyword: focusKeyword ?? null,
						checks,
						updatedAt: new Date().toISOString(),
					};

					await ctx.storage.scores!.put(`${collection}:${contentId}`, stored);

					const historyEntry: StoredScoreHistory = {
						contentId,
						collection,
						score,
						grade,
						date: today,
					};
					await ctx.storage.scoreHistory!.put(
						`${contentId}:${today}`,
						historyEntry,
					);

					totalAnalyzed++;
				}

				contentCursor = result.cursor;
			} while (contentCursor);
		}
	} finally {
		await ctx.kv.set("state:auditInProgress", false);
		await ctx.kv.set("state:lastAuditAt", new Date().toISOString());
	}

	ctx.log.info(`Content audit complete: ${totalAnalyzed} items analyzed`);
}

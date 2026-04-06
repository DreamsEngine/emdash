/**
 * Schema.org type auto-detection from Portable Text structure.
 *
 * Analyzes content patterns to suggest the most appropriate schema type.
 * Pure function — no side effects, no async.
 */

export type DetectedSchema =
	| "FAQPage"
	| "HowTo"
	| "NewsArticle"
	| "Article"
	| "BlogPosting";

export interface SchemaDetectionResult {
	detected: DetectedSchema;
	confidence: number;
	signals: string[];
}

interface BlockInfo {
	type: "heading" | "paragraph" | "list" | "image" | "code" | "other";
	style?: string;
	level?: number;
	text: string;
	listItem?: string;
}

const HEADING_RE = /^h(\d)$/;
const QUESTION_RE = /\?(\s|$)/;
const HOW_TO_HEADING_RE = /^(how to|step|steps|instructions|guide|tutorial|method)/i;
const NEWS_KEYWORDS_RE = /\b(breaking|update|report|announce|statement|official|today|yesterday|sources? say)\b/i;

function extractBlocks(rawBlocks: unknown[]): BlockInfo[] {
	const blocks: BlockInfo[] = [];

	for (const raw of rawBlocks) {
		const block = raw as Record<string, unknown>;
		const btype = block._type as string;

		if (btype === "image") {
			blocks.push({ type: "image", text: "" });
			continue;
		}

		if (btype === "code") {
			blocks.push({ type: "code", text: (block.code as string) ?? "" });
			continue;
		}

		if (btype !== "block") {
			blocks.push({ type: "other", text: "" });
			continue;
		}

		const style = (block.style as string) ?? "normal";
		const children = block.children as Array<{ _type: string; text: string }> | undefined;
		const text = children
			? children
					.filter((c) => c._type === "span")
					.map((c) => c.text)
					.join("")
			: "";
		const listItem = block.listItem as string | undefined;

		const headingMatch = HEADING_RE.exec(style);
		if (headingMatch) {
			blocks.push({
				type: "heading",
				style,
				level: parseInt(headingMatch[1]!, 10),
				text,
			});
		} else if (listItem) {
			blocks.push({
				type: "list",
				text,
				listItem,
			});
		} else {
			blocks.push({ type: "paragraph", text });
		}
	}

	return blocks;
}

function detectFAQ(blocks: BlockInfo[]): { score: number; signals: string[] } {
	const signals: string[] = [];
	let questionHeadings = 0;
	let qaPairs = 0;

	for (let i = 0; i < blocks.length; i++) {
		const block = blocks[i]!;
		if (block.type !== "heading") continue;

		if (QUESTION_RE.test(block.text)) {
			questionHeadings++;
			const next = blocks[i + 1];
			if (next && next.type === "paragraph" && next.text.trim().length > 20) {
				qaPairs++;
			}
		}
	}

	if (qaPairs >= 3) {
		signals.push(`${qaPairs} question-answer pairs detected`);
		return { score: 0.9, signals };
	}
	if (qaPairs >= 2) {
		signals.push(`${qaPairs} question-answer pairs detected`);
		return { score: 0.7, signals };
	}
	if (questionHeadings >= 3) {
		signals.push(`${questionHeadings} question headings without clear answers`);
		return { score: 0.5, signals };
	}

	return { score: 0, signals };
}

function detectHowTo(blocks: BlockInfo[]): { score: number; signals: string[] } {
	const signals: string[] = [];
	let howToHeading = false;
	let orderedListsAfterHeading = 0;
	let totalOrderedItems = 0;

	for (let i = 0; i < blocks.length; i++) {
		const block = blocks[i]!;

		if (block.type === "heading" && HOW_TO_HEADING_RE.test(block.text)) {
			howToHeading = true;
			signals.push(`How-to heading: "${block.text}"`);
		}

		if (block.type === "list" && block.listItem === "number") {
			totalOrderedItems++;
			const prev = blocks[i - 1];
			if (prev && prev.type === "heading") {
				orderedListsAfterHeading++;
			}
		}
	}

	if (howToHeading && totalOrderedItems >= 3) {
		signals.push(`${totalOrderedItems} numbered steps found`);
		return { score: 0.9, signals };
	}
	if (totalOrderedItems >= 5) {
		signals.push(`${totalOrderedItems} numbered items (possible steps)`);
		return { score: 0.6, signals };
	}
	if (howToHeading) {
		signals.push("How-to heading found but few numbered steps");
		return { score: 0.4, signals };
	}

	return { score: 0, signals };
}

function detectNews(
	blocks: BlockInfo[],
	meta: { publishedAt?: string; wordCount: number },
): { score: number; signals: string[] } {
	const signals: string[] = [];
	let score = 0;

	if (meta.publishedAt) {
		const published = new Date(meta.publishedAt);
		const now = new Date();
		const daysSince = (now.getTime() - published.getTime()) / (1000 * 60 * 60 * 24);

		if (daysSince <= 3) {
			score += 0.3;
			signals.push("Published within last 3 days");
		}
	}

	if (meta.wordCount > 0 && meta.wordCount < 800) {
		score += 0.2;
		signals.push("Short-form content (typical of news)");
	}

	const allText = blocks
		.filter((b) => b.type === "paragraph")
		.map((b) => b.text)
		.join(" ");

	if (NEWS_KEYWORDS_RE.test(allText)) {
		score += 0.3;
		signals.push("Contains news-style language");
	}

	const headings = blocks.filter((b) => b.type === "heading");
	if (headings.length <= 3 && meta.wordCount < 1000) {
		score += 0.1;
		signals.push("Few headings with short content (news structure)");
	}

	return { score: Math.min(score, 0.9), signals };
}

function detectArticleVsBlogPost(
	blocks: BlockInfo[],
	meta: { wordCount: number },
): { type: "Article" | "BlogPosting"; score: number; signals: string[] } {
	const signals: string[] = [];

	const headings = blocks.filter((b) => b.type === "heading");
	const images = blocks.filter((b) => b.type === "image");
	const hasCodeBlocks = blocks.some((b) => b.type === "code");

	if (meta.wordCount >= 2000 && headings.length >= 5) {
		signals.push("Long-form with structured headings (Article pattern)");
		return { type: "Article", score: 0.7, signals };
	}

	if (meta.wordCount >= 1500 && images.length >= 3) {
		signals.push("Long content with multiple images (Article pattern)");
		return { type: "Article", score: 0.6, signals };
	}

	if (hasCodeBlocks) {
		signals.push("Contains code blocks (technical blog post)");
		return { type: "BlogPosting", score: 0.8, signals };
	}

	signals.push("Default: standard blog post structure");
	return { type: "BlogPosting", score: 0.5, signals };
}

export function detectSchemaType(
	rawBlocks: unknown[],
	meta: { wordCount: number; publishedAt?: string } = { wordCount: 0 },
): SchemaDetectionResult {
	const blocks = extractBlocks(rawBlocks);

	const faq = detectFAQ(blocks);
	const howTo = detectHowTo(blocks);
	const news = detectNews(blocks, meta);

	const candidates: Array<{ type: DetectedSchema; score: number; signals: string[] }> = [
		{ type: "FAQPage", ...faq },
		{ type: "HowTo", ...howTo },
		{ type: "NewsArticle", ...news },
	];

	const best = candidates.reduce((a, b) => (b.score > a.score ? b : a));

	if (best.score >= 0.5) {
		return {
			detected: best.type,
			confidence: best.score,
			signals: best.signals,
		};
	}

	const articleResult = detectArticleVsBlogPost(blocks, meta);
	return {
		detected: articleResult.type,
		confidence: articleResult.score,
		signals: articleResult.signals,
	};
}

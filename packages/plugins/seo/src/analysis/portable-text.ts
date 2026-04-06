import type { PortableTextAnalysis } from "../types.js";
import { countWords, countSentences } from "./word-count.js";

interface PtBlock {
	_type: string;
	style?: string;
	children?: PtSpan[];
	markDefs?: PtMarkDef[];
	listItem?: string;
}

interface PtSpan {
	_type: string;
	text: string;
	marks?: string[];
}

interface PtMarkDef {
	_type: string;
	_key: string;
	href?: string;
}

const HEADING_PATTERN = /^h(\d)$/;

export function isPortableTextArray(value: unknown[]): boolean {
	return value.every(
		(item) =>
			typeof item === "object" &&
			item !== null &&
			"_type" in item &&
			typeof (item as Record<string, unknown>)._type === "string",
	);
}

export function findPortableTextFields(content: Record<string, unknown>): unknown[][] {
	const results: unknown[][] = [];

	for (const value of Object.values(content)) {
		if (Array.isArray(value) && value.length > 0 && isPortableTextArray(value)) {
			results.push(value);
		}
	}

	return results;
}

function extractBlockText(block: PtBlock): string {
	if (!block.children) return "";
	return block.children
		.filter((child) => child._type === "span")
		.map((child) => child.text)
		.join("");
}

function isInternalHref(href: string): boolean {
	if (href.startsWith("/") && !href.startsWith("//")) return true;
	if (href.startsWith("#")) return true;
	return false;
}

export function analyzePortableText(blocks: unknown[]): PortableTextAnalysis {
	const headings: PortableTextAnalysis["headings"] = [];
	const images: PortableTextAnalysis["images"] = [];
	const links: PortableTextAnalysis["links"] = [];
	const paragraphs: string[] = [];
	let firstParagraphText = "";

	for (const raw of blocks) {
		const block = raw as PtBlock;

		if (block._type === "image") {
			const img = raw as { alt?: string; caption?: string };
			const alt = img.alt ?? null;
			images.push({ hasAlt: !!alt, alt });
			continue;
		}

		if (block._type === "code") {
			continue;
		}

		if (block._type !== "block") continue;

		const text = extractBlockText(block);
		const style = block.style ?? "normal";

		const headingMatch = HEADING_PATTERN.exec(style);
		if (headingMatch) {
			headings.push({ level: parseInt(headingMatch[1]!, 10), text });
			continue;
		}

		if (style === "normal" || style === "blockquote") {
			if (text.trim()) {
				paragraphs.push(text);
				if (!firstParagraphText) {
					firstParagraphText = text;
				}
			}
		}

		if (block.markDefs && block.children) {
			const markDefMap = new Map<string, PtMarkDef>();
			for (const def of block.markDefs) {
				markDefMap.set(def._key, def);
			}

			for (const child of block.children) {
				if (!child.marks) continue;
				for (const markKey of child.marks) {
					const def = markDefMap.get(markKey);
					if (def?.href) {
						links.push({
							href: def.href,
							isInternal: isInternalHref(def.href),
							text: child.text,
						});
					}
				}
			}
		}
	}

	const plainText = paragraphs.join("\n\n");

	return {
		plainText,
		wordCount: countWords(plainText),
		sentenceCount: countSentences(plainText),
		paragraphCount: paragraphs.length,
		headings,
		images,
		links,
		firstParagraphText,
	};
}

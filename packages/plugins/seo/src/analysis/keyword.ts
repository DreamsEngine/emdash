import { countWords } from "./word-count.js";

const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;
const PARAGRAPH_BREAK = /\n\s*\n/;

function escapeRegex(str: string): string {
	return str.replace(REGEX_SPECIAL, "\\$&");
}

export function isKeywordInText(text: string, keyword: string): boolean {
	if (!text || !keyword) return false;
	const pattern = new RegExp(`\\b${escapeRegex(keyword)}\\b`, "i");
	return pattern.test(text);
}

export function analyzeKeyword(
	text: string,
	keyword: string,
): {
	density: number;
	count: number;
	inFirstParagraph: boolean;
} {
	if (!text || !keyword) {
		return { density: 0, count: 0, inFirstParagraph: false };
	}

	const pattern = new RegExp(`\\b${escapeRegex(keyword)}\\b`, "gi");
	const matches = text.match(pattern);
	const count = matches ? matches.length : 0;

	const totalWords = countWords(text);
	const density = totalWords > 0 ? (count / totalWords) * 100 : 0;

	const paragraphs = text.split(PARAGRAPH_BREAK);
	const firstParagraph = paragraphs[0] ?? "";
	const inFirstParagraph = isKeywordInText(firstParagraph, keyword);

	return { density, count, inFirstParagraph };
}

import { countWords, countSentences, countSyllables } from "./word-count.js";

const WHITESPACE = /\s+/;

export function fleschReadingEase(text: string): number {
	const words = countWords(text);
	if (words === 0) return 0;

	const sentences = countSentences(text);
	const trimmed = text.trim();
	const wordList = trimmed.split(WHITESPACE);

	let totalSyllables = 0;
	for (const word of wordList) {
		totalSyllables += countSyllables(word);
	}

	const score = 206.835 - 1.015 * (words / sentences) - 84.6 * (totalSyllables / words);

	return Math.max(0, Math.min(100, score));
}

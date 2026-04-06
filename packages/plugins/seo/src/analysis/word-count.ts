const WHITESPACE = /\s+/;
const SENTENCE_END = /[.!?]+/;
const NON_ALPHA = /[^a-z]/g;
const VOWELS = /[aeiouy]/;

export function countWords(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(WHITESPACE).length;
}

export function countSentences(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	const sentences = trimmed.split(SENTENCE_END).filter((s) => s.trim().length > 0);
	return Math.max(sentences.length, 1);
}

export function countSyllables(word: string): number {
	const w = word.toLowerCase().replace(NON_ALPHA, "");
	if (!w) return 1;

	let count = 0;
	let prevVowel = false;

	for (let i = 0; i < w.length; i++) {
		const isVowel = VOWELS.test(w[i]!);
		if (isVowel && !prevVowel) count++;
		prevVowel = isVowel;
	}

	if (w.endsWith("e") && count > 1) count--;

	if (w.length > 2 && w.endsWith("le") && !VOWELS.test(w[w.length - 3]!)) {
		count++;
	}

	return Math.max(count, 1);
}

import type { CheckResult, PortableTextAnalysis, ContentMeta, SeoSettings } from "../types.js";
import { analyzeHeadings } from "./heading-structure.js";
import { analyzeImages } from "./image-analysis.js";
import { analyzeKeyword, isKeywordInText } from "./keyword.js";
import { analyzeLinks } from "./link-analysis.js";
import { validateTitle, validateDescription } from "./meta-validation.js";
import { fleschReadingEase } from "./readability.js";

const WEIGHTS: Record<string, number> = {
	"word-count": 15,
	"heading-structure": 10,
	"keyword-in-title": 10,
	"keyword-density": 10,
	"keyword-in-h1": 5,
	"keyword-in-first-paragraph": 5,
	"title-length": 10,
	"description-length": 10,
	"image-alt-text": 10,
	"internal-links": 5,
	"external-links": 5,
	readability: 5,
};

function statusToScore(status: "pass" | "warning" | "fail"): number {
	if (status === "pass") return 100;
	if (status === "warning") return 50;
	return 0;
}

function check(
	id: string,
	name: string,
	status: "pass" | "warning" | "fail",
	message: string,
): CheckResult {
	return {
		id,
		name,
		status,
		score: statusToScore(status),
		weight: WEIGHTS[id]!,
		message,
	};
}

function checkWordCount(analysis: PortableTextAnalysis, settings: SeoSettings): CheckResult {
	const { wordCount } = analysis;
	const min = settings.minWordCount;

	if (wordCount >= min) {
		return check("word-count", "Word Count", "pass", `${wordCount} words (target: ${min}+)`);
	}
	if (wordCount >= min * 0.5) {
		return check(
			"word-count",
			"Word Count",
			"warning",
			`${wordCount} words is below target of ${min}`,
		);
	}
	return check("word-count", "Word Count", "fail", `Only ${wordCount} words (target: ${min}+)`);
}

function checkHeadingStructure(analysis: PortableTextAnalysis): CheckResult {
	const result = analyzeHeadings(analysis.headings);

	if (result.issues.length === 0 && analysis.headings.length > 0) {
		return check("heading-structure", "Heading Structure", "pass", "Headings are well-structured");
	}
	if (result.issues.length === 0 && analysis.headings.length === 0) {
		return check("heading-structure", "Heading Structure", "warning", "No headings found");
	}
	if (result.hasProperHierarchy && result.h1Count <= 1) {
		return check("heading-structure", "Heading Structure", "warning", result.issues[0]!);
	}
	return check("heading-structure", "Heading Structure", "fail", result.issues.join("; "));
}

function checkKeywordInTitle(
	meta: ContentMeta,
	keyword: string | null,
	required: boolean,
): CheckResult {
	if (!keyword) {
		if (required) {
			return check("keyword-in-title", "Keyword in Title", "fail", "No focus keyword set");
		}
		return check("keyword-in-title", "Keyword in Title", "pass", "No focus keyword set");
	}

	const title = meta.seoTitle ?? meta.title;
	if (isKeywordInText(title, keyword)) {
		return check("keyword-in-title", "Keyword in Title", "pass", `"${keyword}" found in title`);
	}
	return check("keyword-in-title", "Keyword in Title", "fail", `"${keyword}" not found in title`);
}

function checkKeywordDensity(
	analysis: PortableTextAnalysis,
	keyword: string | null,
	required: boolean,
): CheckResult {
	if (!keyword) {
		if (required) {
			return check("keyword-density", "Keyword Density", "fail", "No focus keyword set");
		}
		return check("keyword-density", "Keyword Density", "pass", "No focus keyword set");
	}

	const { density } = analyzeKeyword(analysis.plainText, keyword);

	if (density >= 0.5 && density <= 2.5) {
		return check(
			"keyword-density",
			"Keyword Density",
			"pass",
			`Keyword density: ${density.toFixed(1)}%`,
		);
	}
	if (density > 0 && density < 0.5) {
		return check(
			"keyword-density",
			"Keyword Density",
			"warning",
			`Keyword density too low: ${density.toFixed(1)}%`,
		);
	}
	if (density > 2.5 && density <= 4) {
		return check(
			"keyword-density",
			"Keyword Density",
			"warning",
			`Keyword density too high: ${density.toFixed(1)}%`,
		);
	}
	if (density === 0) {
		return check(
			"keyword-density",
			"Keyword Density",
			"fail",
			"Focus keyword not found in content",
		);
	}
	return check(
		"keyword-density",
		"Keyword Density",
		"fail",
		`Keyword stuffing detected: ${density.toFixed(1)}%`,
	);
}

function checkKeywordInH1(
	analysis: PortableTextAnalysis,
	keyword: string | null,
	required: boolean,
): CheckResult {
	if (!keyword) {
		if (required) {
			return check("keyword-in-h1", "Keyword in H1", "fail", "No focus keyword set");
		}
		return check("keyword-in-h1", "Keyword in H1", "pass", "No focus keyword set");
	}

	const h1 = analysis.headings.find((h) => h.level === 1);
	if (!h1) {
		return check("keyword-in-h1", "Keyword in H1", "warning", "No H1 heading found");
	}
	if (isKeywordInText(h1.text, keyword)) {
		return check("keyword-in-h1", "Keyword in H1", "pass", `"${keyword}" found in H1`);
	}
	return check("keyword-in-h1", "Keyword in H1", "fail", `"${keyword}" not found in H1`);
}

function checkKeywordInFirstParagraph(
	analysis: PortableTextAnalysis,
	keyword: string | null,
	required: boolean,
): CheckResult {
	if (!keyword) {
		if (required) {
			return check(
				"keyword-in-first-paragraph",
				"Keyword in First Paragraph",
				"fail",
				"No focus keyword set",
			);
		}
		return check(
			"keyword-in-first-paragraph",
			"Keyword in First Paragraph",
			"pass",
			"No focus keyword set",
		);
	}

	if (!analysis.firstParagraphText) {
		return check(
			"keyword-in-first-paragraph",
			"Keyword in First Paragraph",
			"warning",
			"No paragraph content found",
		);
	}
	if (isKeywordInText(analysis.firstParagraphText, keyword)) {
		return check(
			"keyword-in-first-paragraph",
			"Keyword in First Paragraph",
			"pass",
			`"${keyword}" found in first paragraph`,
		);
	}
	return check(
		"keyword-in-first-paragraph",
		"Keyword in First Paragraph",
		"fail",
		`"${keyword}" not found in first paragraph`,
	);
}

function checkTitleLength(meta: ContentMeta): CheckResult {
	const title = meta.seoTitle ?? meta.title;
	const result = validateTitle(title);
	return check("title-length", "Title Length", result.status, result.message);
}

function checkDescriptionLength(meta: ContentMeta): CheckResult {
	if (!meta.seoDescription) {
		return check("description-length", "Meta Description", "fail", "No meta description set");
	}
	const result = validateDescription(meta.seoDescription);
	return check("description-length", "Meta Description", result.status, result.message);
}

function checkImageAltText(analysis: PortableTextAnalysis): CheckResult {
	const result = analyzeImages(analysis.images);

	if (result.total === 0) {
		return check("image-alt-text", "Image Alt Text", "pass", "No images to check");
	}
	if (result.altCoverage === 1) {
		return check(
			"image-alt-text",
			"Image Alt Text",
			"pass",
			`All ${result.total} images have alt text`,
		);
	}
	if (result.altCoverage >= 0.5) {
		return check(
			"image-alt-text",
			"Image Alt Text",
			"warning",
			`${result.withoutAlt} of ${result.total} images missing alt text`,
		);
	}
	return check(
		"image-alt-text",
		"Image Alt Text",
		"fail",
		`${result.withoutAlt} of ${result.total} images missing alt text`,
	);
}

function checkInternalLinks(analysis: PortableTextAnalysis): CheckResult {
	const result = analyzeLinks(analysis.links);

	if (result.internal > 0) {
		return check(
			"internal-links",
			"Internal Links",
			"pass",
			`${result.internal} internal link(s) found`,
		);
	}
	return check("internal-links", "Internal Links", "warning", "No internal links found");
}

function checkExternalLinks(analysis: PortableTextAnalysis): CheckResult {
	const result = analyzeLinks(analysis.links);

	if (result.external > 0) {
		return check(
			"external-links",
			"External Links",
			"pass",
			`${result.external} external link(s) found`,
		);
	}
	return check("external-links", "External Links", "warning", "No external links found");
}

function checkReadability(analysis: PortableTextAnalysis, settings: SeoSettings): CheckResult {
	if (analysis.wordCount === 0) {
		return check(
			"readability",
			"Readability",
			"warning",
			"Not enough content to assess readability",
		);
	}

	const score = fleschReadingEase(analysis.plainText);
	const target = settings.readabilityTarget;

	if (score >= target) {
		return check(
			"readability",
			"Readability",
			"pass",
			`Reading ease: ${score.toFixed(0)} (target: ${target}+)`,
		);
	}
	if (score >= target * 0.7) {
		return check(
			"readability",
			"Readability",
			"warning",
			`Reading ease: ${score.toFixed(0)} (target: ${target}+)`,
		);
	}
	return check(
		"readability",
		"Readability",
		"fail",
		`Reading ease: ${score.toFixed(0)} is well below target of ${target}`,
	);
}

export function runAllChecks(
	analysis: PortableTextAnalysis,
	meta: ContentMeta,
	settings: SeoSettings,
	focusKeyword: string | null,
): CheckResult[] {
	const required = settings.focusKeywordRequired;

	return [
		checkWordCount(analysis, settings),
		checkHeadingStructure(analysis),
		checkKeywordInTitle(meta, focusKeyword, required),
		checkKeywordDensity(analysis, focusKeyword, required),
		checkKeywordInH1(analysis, focusKeyword, required),
		checkKeywordInFirstParagraph(analysis, focusKeyword, required),
		checkTitleLength(meta),
		checkDescriptionLength(meta),
		checkImageAltText(analysis),
		checkInternalLinks(analysis),
		checkExternalLinks(analysis),
		checkReadability(analysis, settings),
	];
}

export function calculateTotalScore(checks: CheckResult[]): number {
	let totalWeight = 0;
	let weightedSum = 0;

	for (const c of checks) {
		weightedSum += c.score * c.weight;
		totalWeight += c.weight;
	}

	if (totalWeight === 0) return 0;
	return Math.round(weightedSum / totalWeight);
}

export function scoreToGrade(score: number): "red" | "orange" | "green" {
	if (score >= 70) return "green";
	if (score >= 40) return "orange";
	return "red";
}

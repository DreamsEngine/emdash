/**
 * Core types for the SEO plugin.
 *
 * Defines the data model for analysis results stored in plugin storage.
 */

// ─── Analysis Results ───────────────────────────────────────────

export interface StoredSeoScore {
	collection: string;
	contentId: string;
	contentTitle: string;
	contentSlug: string;
	score: number;
	grade: SeoGrade;
	focusKeyword: string | null;
	checks: CheckResult[];
	detectedSchema: string | null;
	schemaConfidence: number | null;
	schemaSignals: string[] | null;
	updatedAt: string;
}

export type SeoGrade = "red" | "orange" | "green";

// ─── Check Results ──────────────────────────────────────────────

export interface CheckResult {
	id: string;
	name: string;
	status: "pass" | "warning" | "fail";
	score: number;
	weight: number;
	message: string;
}

// ─── Portable Text Analysis ─────────────────────────────────────

export interface PortableTextAnalysis {
	plainText: string;
	wordCount: number;
	sentenceCount: number;
	paragraphCount: number;
	headings: HeadingInfo[];
	images: ImageInfo[];
	links: LinkInfo[];
	firstParagraphText: string;
}

export interface HeadingInfo {
	level: number;
	text: string;
}

export interface ImageInfo {
	hasAlt: boolean;
	alt: string | null;
}

export interface LinkInfo {
	href: string;
	isInternal: boolean;
	text: string;
}

// ─── Broken Link Checks ────────────────────────────────────────

export interface StoredLinkCheck {
	url: string;
	status: "ok" | "broken" | "redirect" | "timeout" | "error";
	statusCode: number | null;
	contentId: string;
	collection: string;
	lastCheckedAt: string;
	errorMessage: string | null;
}

// ─── Score History ──────────────────────────────────────────────

export interface StoredScoreHistory {
	contentId: string;
	collection: string;
	score: number;
	grade: SeoGrade;
	date: string;
}

// ─── Settings ───────────────────────────────────────────────────

export interface SeoSettings {
	minWordCount: number;
	readabilityTarget: number;
	focusKeywordRequired: boolean;
	defaultSchemaType: string;
}

export const DEFAULT_SETTINGS: SeoSettings = {
	minWordCount: 300,
	readabilityTarget: 60,
	focusKeywordRequired: false,
	defaultSchemaType: "BlogPosting",
};

// ─── Content Meta ───────────────────────────────────────────────

export interface ContentMeta {
	title: string;
	slug: string;
	seoTitle: string | null;
	seoDescription: string | null;
}

import { describe, it, expect } from "vitest";
import {
	analyzePortableText,
	isPortableTextArray,
	findPortableTextFields,
	countWords,
	countSentences,
	countSyllables,
	fleschReadingEase,
	analyzeKeyword,
	isKeywordInText,
	analyzeHeadings,
	analyzeImages,
	analyzeLinks,
	validateTitle,
	validateDescription,
	runAllChecks,
	calculateTotalScore,
	scoreToGrade,
	detectSchemaType,
} from "../src/analysis/index.js";
import type { ContentMeta, SeoSettings } from "../src/types.js";
import { DEFAULT_SETTINGS } from "../src/types.js";

// ─── Test Helpers ───────────────────────────────────────────────

function span(text: string, marks?: string[]) {
	return { _type: "span", _key: `s${Math.random()}`, text, marks };
}

function block(
	text: string,
	style: string = "normal",
	markDefs?: Array<{ _type: string; _key: string; href?: string }>,
	marks?: string[],
) {
	return {
		_type: "block",
		_key: `b${Math.random()}`,
		style,
		children: [span(text, marks)],
		markDefs: markDefs ?? [],
	};
}

function imageBlock(alt?: string) {
	return {
		_type: "image",
		_key: `i${Math.random()}`,
		asset: { _ref: "img-123" },
		alt,
	};
}

const defaultMeta: ContentMeta = {
	title: "Test Post About SEO Optimization",
	slug: "test-post-about-seo",
	seoTitle: null,
	seoDescription: null,
};

// ─── isPortableTextArray ────────────────────────────────────────

describe("isPortableTextArray", () => {
	it("returns true for valid PT blocks", () => {
		expect(isPortableTextArray([block("hello")])).toBe(true);
	});

	it("returns false for non-PT arrays", () => {
		expect(isPortableTextArray([{ foo: "bar" }])).toBe(false);
		expect(isPortableTextArray(["string"])).toBe(false);
		expect(isPortableTextArray([42])).toBe(false);
	});

	it("returns true for empty arrays", () => {
		expect(isPortableTextArray([])).toBe(true);
	});
});

// ─── findPortableTextFields ─────────────────────────────────────

describe("findPortableTextFields", () => {
	it("finds PT fields in content", () => {
		const content = {
			title: "Hello",
			body: [block("paragraph text")],
			tags: ["seo", "test"],
		};
		const results = findPortableTextFields(content);
		expect(results).toHaveLength(1);
	});

	it("returns empty for content without PT", () => {
		expect(findPortableTextFields({ title: "Hello", count: 5 })).toHaveLength(0);
	});
});

// ─── analyzePortableText ────────────────────────────────────────

describe("analyzePortableText", () => {
	it("extracts paragraphs and word count", () => {
		const blocks = [
			block("First paragraph with several words."),
			block("Second paragraph here."),
		];
		const result = analyzePortableText(blocks);
		expect(result.paragraphCount).toBe(2);
		expect(result.wordCount).toBeGreaterThan(0);
		expect(result.firstParagraphText).toBe("First paragraph with several words.");
	});

	it("extracts headings with levels", () => {
		const blocks = [
			block("Main Title", "h1"),
			block("Section", "h2"),
			block("Some text"),
			block("Subsection", "h3"),
		];
		const result = analyzePortableText(blocks);
		expect(result.headings).toEqual([
			{ level: 1, text: "Main Title" },
			{ level: 2, text: "Section" },
			{ level: 3, text: "Subsection" },
		]);
	});

	it("extracts images with alt text status", () => {
		const blocks = [
			imageBlock("A descriptive alt"),
			imageBlock(),
			imageBlock(""),
		];
		const result = analyzePortableText(blocks);
		expect(result.images).toEqual([
			{ hasAlt: true, alt: "A descriptive alt" },
			{ hasAlt: false, alt: null },
			{ hasAlt: false, alt: "" },
		]);
	});

	it("extracts links from markDefs", () => {
		const linkDef = { _type: "link", _key: "l1", href: "https://example.com" };
		const internalDef = { _type: "link", _key: "l2", href: "/about" };
		const blocks = [
			{
				_type: "block",
				_key: "b1",
				style: "normal",
				children: [
					span("Visit ", []),
					span("Example", ["l1"]),
					span(" and ", []),
					span("About", ["l2"]),
				],
				markDefs: [linkDef, internalDef],
			},
		];
		const result = analyzePortableText(blocks);
		expect(result.links).toHaveLength(2);
		expect(result.links[0]!.isInternal).toBe(false);
		expect(result.links[1]!.isInternal).toBe(true);
	});

	it("skips empty paragraphs", () => {
		const blocks = [block("Real content"), block("   "), block("More content")];
		const result = analyzePortableText(blocks);
		expect(result.paragraphCount).toBe(2);
	});

	it("handles empty input", () => {
		const result = analyzePortableText([]);
		expect(result.wordCount).toBe(0);
		expect(result.headings).toEqual([]);
		expect(result.images).toEqual([]);
		expect(result.links).toEqual([]);
	});
});

// ─── Word Count ─────────────────────────────────────────────────

describe("countWords", () => {
	it("counts words", () => {
		expect(countWords("hello world")).toBe(2);
		expect(countWords("one two three four five")).toBe(5);
	});

	it("handles empty string", () => {
		expect(countWords("")).toBe(0);
		expect(countWords("   ")).toBe(0);
	});
});

describe("countSentences", () => {
	it("counts sentences", () => {
		expect(countSentences("Hello. World.")).toBe(2);
		expect(countSentences("One sentence")).toBe(1);
	});

	it("handles question marks and exclamation points", () => {
		expect(countSentences("What? Really! Yes.")).toBe(3);
	});
});

describe("countSyllables", () => {
	it("counts basic syllables", () => {
		expect(countSyllables("cat")).toBe(1);
		expect(countSyllables("table")).toBe(2);
		expect(countSyllables("beautiful")).toBe(3);
	});

	it("returns minimum of 1", () => {
		expect(countSyllables("a")).toBeGreaterThanOrEqual(1);
	});
});

// ─── Readability ────────────────────────────────────────────────

describe("fleschReadingEase", () => {
	it("returns higher scores for simple text", () => {
		const simple = "The cat sat on the mat. It was a nice day. The sun was warm.";
		const complex =
			"The implementation of sophisticated algorithmic methodologies necessitates comprehensive understanding of computational paradigms.";
		expect(fleschReadingEase(simple)).toBeGreaterThan(fleschReadingEase(complex));
	});

	it("clamps to 0-100 range", () => {
		const score = fleschReadingEase("Hi. Go. Do. Be.");
		expect(score).toBeGreaterThanOrEqual(0);
		expect(score).toBeLessThanOrEqual(100);
	});

	it("handles empty text", () => {
		expect(fleschReadingEase("")).toBe(0);
	});
});

// ─── Keyword Analysis ───────────────────────────────────────────

describe("analyzeKeyword", () => {
	it("calculates keyword density", () => {
		const text = "SEO is important. Good SEO helps your site. Learn SEO today.";
		const result = analyzeKeyword(text, "SEO");
		expect(result.count).toBe(3);
		expect(result.density).toBeGreaterThan(0);
	});

	it("is case-insensitive", () => {
		const result = analyzeKeyword("seo SEO Seo", "seo");
		expect(result.count).toBe(3);
	});

	it("handles multi-word keywords", () => {
		const text = "Search engine optimization is key. Learn search engine optimization.";
		const result = analyzeKeyword(text, "search engine optimization");
		expect(result.count).toBe(2);
	});
});

describe("isKeywordInText", () => {
	it("finds keyword case-insensitively", () => {
		expect(isKeywordInText("Hello World", "hello")).toBe(true);
		expect(isKeywordInText("Hello World", "goodbye")).toBe(false);
	});
});

// ─── Heading Structure ──────────────────────────────────────────

describe("analyzeHeadings", () => {
	it("validates proper hierarchy", () => {
		const result = analyzeHeadings([
			{ level: 1, text: "Title" },
			{ level: 2, text: "Section" },
			{ level: 3, text: "Subsection" },
		]);
		expect(result.h1Count).toBe(1);
		expect(result.hasProperHierarchy).toBe(true);
		expect(result.issues).toHaveLength(0);
	});

	it("detects multiple H1s", () => {
		const result = analyzeHeadings([
			{ level: 1, text: "First H1" },
			{ level: 1, text: "Second H1" },
		]);
		expect(result.h1Count).toBe(2);
		expect(result.issues.length).toBeGreaterThan(0);
	});

	it("detects skipped levels", () => {
		const result = analyzeHeadings([
			{ level: 1, text: "Title" },
			{ level: 3, text: "Jumped to H3" },
		]);
		expect(result.hasProperHierarchy).toBe(false);
	});
});

// ─── Image Analysis ─────────────────────────────────────────────

describe("analyzeImages", () => {
	it("calculates alt coverage", () => {
		const result = analyzeImages([
			{ hasAlt: true, alt: "desc" },
			{ hasAlt: false, alt: null },
		]);
		expect(result.total).toBe(2);
		expect(result.withAlt).toBe(1);
		expect(result.altCoverage).toBe(0.5);
	});

	it("handles no images", () => {
		const result = analyzeImages([]);
		expect(result.total).toBe(0);
		expect(result.altCoverage).toBe(1);
	});
});

// ─── Link Analysis ──────────────────────────────────────────────

describe("analyzeLinks", () => {
	it("separates internal and external links", () => {
		const result = analyzeLinks([
			{ href: "/about", isInternal: true, text: "About" },
			{ href: "https://example.com", isInternal: false, text: "Example" },
			{ href: "/contact", isInternal: true, text: "Contact" },
		]);
		expect(result.internal).toBe(2);
		expect(result.external).toBe(1);
		expect(result.externalUrls).toEqual(["https://example.com"]);
	});
});

// ─── Meta Validation ────────────────────────────────────────────

describe("validateTitle", () => {
	it("passes for good length", () => {
		// 55 characters — within the 50-60 char optimal range
		const result = validateTitle("A Well Crafted SEO Title for Search Engine Results!!");
		expect(result.status).toBe("pass");
	});

	it("fails for too short", () => {
		const result = validateTitle("Short");
		expect(result.status).toBe("fail");
	});

	it("warns for borderline", () => {
		const result = validateTitle("A Title That Is Around Forty Chars");
		expect(["pass", "warning"]).toContain(result.status);
	});
});

describe("validateDescription", () => {
	it("passes for good length", () => {
		const desc =
			"This is a well-crafted meta description that provides enough information about the page content to entice users to click through from search results.";
		const result = validateDescription(desc);
		expect(result.status).toBe("pass");
	});

	it("fails for too short", () => {
		const result = validateDescription("Too short.");
		expect(result.status).toBe("fail");
	});
});

// ─── Scorer ─────────────────────────────────────────────────────

describe("runAllChecks", () => {
	it("returns 12 checks", () => {
		const analysis = analyzePortableText([
			block("Main heading", "h1"),
			block(
				"This is a paragraph with enough words to make the word count check pass. It contains several sentences about SEO optimization. SEO is important for visibility.",
			),
			imageBlock("descriptive alt text"),
		]);

		const checks = runAllChecks(analysis, defaultMeta, DEFAULT_SETTINGS, "SEO");
		expect(checks).toHaveLength(12);
	});

	it("all checks have valid weight", () => {
		const analysis = analyzePortableText([block("Simple content")]);
		const checks = runAllChecks(analysis, defaultMeta, DEFAULT_SETTINGS, null);

		const totalWeight = checks.reduce((sum, c) => sum + c.weight, 0);
		expect(totalWeight).toBe(100);
	});

	it("keyword checks pass neutrally without keyword", () => {
		const analysis = analyzePortableText([block("Content without keywords")]);
		const checks = runAllChecks(analysis, defaultMeta, DEFAULT_SETTINGS, null);
		const keywordChecks = checks.filter((c) => c.id.includes("keyword"));
		for (const c of keywordChecks) {
			expect(c.status).toBe("pass");
		}
	});

	it("keyword checks fail when required but missing", () => {
		const settings = { ...DEFAULT_SETTINGS, focusKeywordRequired: true };
		const analysis = analyzePortableText([block("Content without keywords")]);
		const checks = runAllChecks(analysis, defaultMeta, settings, null);
		const keywordChecks = checks.filter((c) => c.id.includes("keyword"));
		for (const c of keywordChecks) {
			expect(c.status).toBe("fail");
		}
	});
});

describe("calculateTotalScore", () => {
	it("returns 100 for all passing checks", () => {
		const checks = [
			{ id: "a", name: "A", status: "pass" as const, score: 100, weight: 50, message: "" },
			{ id: "b", name: "B", status: "pass" as const, score: 100, weight: 50, message: "" },
		];
		expect(calculateTotalScore(checks)).toBe(100);
	});

	it("returns 0 for all failing checks", () => {
		const checks = [
			{ id: "a", name: "A", status: "fail" as const, score: 0, weight: 50, message: "" },
			{ id: "b", name: "B", status: "fail" as const, score: 0, weight: 50, message: "" },
		];
		expect(calculateTotalScore(checks)).toBe(0);
	});

	it("returns weighted average", () => {
		const checks = [
			{ id: "a", name: "A", status: "pass" as const, score: 100, weight: 75, message: "" },
			{ id: "b", name: "B", status: "fail" as const, score: 0, weight: 25, message: "" },
		];
		expect(calculateTotalScore(checks)).toBe(75);
	});
});

describe("scoreToGrade", () => {
	it("returns correct grades", () => {
		expect(scoreToGrade(85)).toBe("green");
		expect(scoreToGrade(70)).toBe("green");
		expect(scoreToGrade(55)).toBe("orange");
		expect(scoreToGrade(40)).toBe("orange");
		expect(scoreToGrade(30)).toBe("red");
		expect(scoreToGrade(0)).toBe("red");
	});
});

// ─── Schema Detection ──────────────────────────────────────────

describe("detectSchemaType", () => {
	it("detects FAQ pattern from question headings with answers", () => {
		const blocks = [
			block("Frequently Asked Questions", "h1"),
			block("What is SEO?", "h2"),
			block("SEO stands for Search Engine Optimization. It is the practice of optimizing websites to rank higher in search results."),
			block("How does SEO work?", "h2"),
			block("Search engines use algorithms to crawl and index web pages. They evaluate content quality, relevance, and authority to determine rankings."),
			block("Why is SEO important?", "h2"),
			block("SEO drives organic traffic to your website. This traffic is free and often high-quality because users are actively searching for your content."),
		];
		const result = detectSchemaType(blocks, { wordCount: 200 });
		expect(result.detected).toBe("FAQPage");
		expect(result.confidence).toBeGreaterThanOrEqual(0.7);
	});

	it("detects HowTo pattern from numbered lists under how-to heading", () => {
		const blocks = [
			block("How to Optimize Your Website for SEO", "h1"),
			block("Follow these steps to improve your ranking."),
			{ _type: "block", _key: "l1", style: "normal", listItem: "number", children: [span("Research your target keywords")], markDefs: [] },
			{ _type: "block", _key: "l2", style: "normal", listItem: "number", children: [span("Optimize your page titles and meta descriptions")], markDefs: [] },
			{ _type: "block", _key: "l3", style: "normal", listItem: "number", children: [span("Create high-quality content around those keywords")], markDefs: [] },
			{ _type: "block", _key: "l4", style: "normal", listItem: "number", children: [span("Build internal links between related pages")], markDefs: [] },
		];
		const result = detectSchemaType(blocks, { wordCount: 150 });
		expect(result.detected).toBe("HowTo");
		expect(result.confidence).toBeGreaterThanOrEqual(0.6);
	});

	it("detects NewsArticle for short recent content with news language", () => {
		const blocks = [
			block("Breaking: Google Announces Major Algorithm Update", "h1"),
			block("Google today announced a significant update to its search algorithm that will affect how websites are ranked in search results. Sources say the update focuses on content quality."),
			block("The update is expected to roll out over the next two weeks."),
		];
		const now = new Date().toISOString();
		const result = detectSchemaType(blocks, { wordCount: 300, publishedAt: now });
		expect(result.detected).toBe("NewsArticle");
		expect(result.confidence).toBeGreaterThanOrEqual(0.5);
	});

	it("detects Article for long-form structured content", () => {
		const blocks = [
			block("The Complete Guide to Modern Web Development", "h1"),
			block("Introduction paragraph with detailed context about the topic."),
			block("Frontend Technologies", "h2"),
			block("Detailed paragraph about frontend. ".repeat(20)),
			block("Backend Technologies", "h2"),
			block("Detailed paragraph about backend. ".repeat(20)),
			block("Database Design", "h2"),
			block("Detailed paragraph about databases. ".repeat(20)),
			block("Deployment", "h2"),
			block("Detailed paragraph about deployment. ".repeat(20)),
			block("Conclusion", "h2"),
			block("Summary paragraph."),
		];
		const result = detectSchemaType(blocks, { wordCount: 2500 });
		expect(result.detected).toBe("Article");
	});

	it("defaults to BlogPosting for standard content", () => {
		const blocks = [
			block("My thoughts on coding"),
			block("Here is what I think about writing clean code."),
			block("It matters a lot."),
		];
		const result = detectSchemaType(blocks, { wordCount: 400 });
		expect(result.detected).toBe("BlogPosting");
	});

	it("returns signals explaining the detection", () => {
		const blocks = [
			block("What is TypeScript?", "h2"),
			block("TypeScript is a typed superset of JavaScript that compiles to plain JavaScript code."),
			block("Why use TypeScript?", "h2"),
			block("TypeScript helps catch errors early in the development process through static type checking."),
			block("How do I start with TypeScript?", "h2"),
			block("Install TypeScript globally with npm and create a tsconfig.json file in your project root."),
		];
		const result = detectSchemaType(blocks, { wordCount: 200 });
		expect(result.signals.length).toBeGreaterThan(0);
	});
});

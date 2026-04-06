export {
	analyzePortableText,
	isPortableTextArray,
	findPortableTextFields,
} from "./portable-text.js";

export { countWords, countSentences, countSyllables } from "./word-count.js";

export { fleschReadingEase } from "./readability.js";

export { analyzeKeyword, isKeywordInText } from "./keyword.js";

export { analyzeHeadings } from "./heading-structure.js";

export { analyzeImages } from "./image-analysis.js";

export { analyzeLinks } from "./link-analysis.js";

export { validateTitle, validateDescription } from "./meta-validation.js";

export { runAllChecks, calculateTotalScore, scoreToGrade } from "./scorer.js";

export { detectSchemaType } from "./schema-detector.js";
export type { DetectedSchema, SchemaDetectionResult } from "./schema-detector.js";

/**
 * Zod schemas for route input validation.
 */

import { z } from "astro/zod";

export const analysisGetSchema = z.object({
	collection: z.string().min(1),
	contentId: z.string().min(1),
});

export const analysisRefreshSchema = z.object({
	collection: z.string().min(1),
	contentId: z.string().min(1),
});

export const setKeywordSchema = z.object({
	collection: z.string().min(1),
	contentId: z.string().min(1),
	keyword: z.string().max(100),
});

export const dashboardIssuesSchema = z.object({
	limit: z.number().int().min(1).max(50).default(10),
	cursor: z.string().optional(),
});

export const schemaGetSchema = z.object({
	collection: z.string().min(1),
	contentId: z.string().min(1),
});

export const schemaSetSchema = z.object({
	collection: z.string().min(1),
	contentId: z.string().min(1),
	schemaType: z.string().min(1),
});

export const hreflangGetSchema = z.object({
	contentId: z.string().min(1),
});

export const hreflangSetSchema = z.object({
	contentId: z.string().min(1),
	mappings: z.array(
		z.object({
			locale: z.string().min(2).max(10),
			url: z.string().url(),
		}),
	),
});

export const brokenLinksSchema = z.object({
	cursor: z.string().optional(),
	limit: z.number().int().min(1).max(100).default(50),
});

export const scoreHistorySchema = z.object({
	contentId: z.string().min(1),
	limit: z.number().int().min(1).max(90).default(30),
});

export const aiSuggestSchema = z.object({
	collection: z.string().min(1),
	contentId: z.string().min(1),
	language: z.string().min(2).max(10).default("en"),
});

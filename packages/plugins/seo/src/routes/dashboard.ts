import type { z } from "astro/zod";
import type { RouteContext } from "emdash";

import type { dashboardIssuesSchema } from "../schemas.js";
import type { StoredSeoScore, SeoGrade } from "../types.js";

type DashboardIssuesInput = z.infer<typeof dashboardIssuesSchema>;

export async function dashboardStatsHandler(ctx: RouteContext): Promise<{
	totalItems: number;
	averageScore: number;
	grades: Record<SeoGrade, number>;
}> {
	const scores = ctx.storage.scores!;
	const totalItems = await scores.count();

	const grades: Record<SeoGrade, number> = { red: 0, orange: 0, green: 0 };
	let scoreSum = 0;
	let cursor: string | undefined;

	do {
		const page = await scores.query({ limit: 100, cursor });
		for (const entry of page.items) {
			const data = entry.data as StoredSeoScore;
			scoreSum += data.score;
			grades[data.grade]++;
		}
		cursor = page.cursor;
	} while (cursor);

	return {
		totalItems,
		averageScore: totalItems > 0 ? Math.round(scoreSum / totalItems) : 0,
		grades,
	};
}

export async function dashboardIssuesHandler(ctx: RouteContext<DashboardIssuesInput>): Promise<{
	items: StoredSeoScore[];
	cursor?: string;
}> {
	const { limit, cursor } = ctx.input;

	const result = await ctx.storage.scores!.query({
		orderBy: { score: "asc" },
		limit,
		cursor,
	});

	return {
		items: result.items.map((entry) => entry.data as StoredSeoScore),
		cursor: result.cursor,
	};
}

export async function scoreDistributionHandler(ctx: RouteContext): Promise<{
	buckets: Array<{ range: string; count: number }>;
}> {
	const buckets = [
		{ range: "0-20", min: 0, max: 20, count: 0 },
		{ range: "20-40", min: 20, max: 40, count: 0 },
		{ range: "40-60", min: 40, max: 60, count: 0 },
		{ range: "60-80", min: 60, max: 80, count: 0 },
		{ range: "80-100", min: 80, max: 100, count: 0 },
	];

	let cursor: string | undefined;

	do {
		const page = await ctx.storage.scores!.query({ limit: 100, cursor });
		for (const entry of page.items) {
			const data = entry.data as StoredSeoScore;
			for (const bucket of buckets) {
				if (
					data.score >= bucket.min &&
					(data.score < bucket.max || (bucket.max === 100 && data.score <= 100))
				) {
					bucket.count++;
					break;
				}
			}
		}
		cursor = page.cursor;
	} while (cursor);

	return {
		buckets: buckets.map(({ range, count }) => ({ range, count })),
	};
}

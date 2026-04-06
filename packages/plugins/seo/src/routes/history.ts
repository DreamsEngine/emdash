import type { z } from "astro/zod";
import type { RouteContext } from "emdash";

import type { scoreHistorySchema } from "../schemas.js";
import type { StoredScoreHistory } from "../types.js";

type ScoreHistoryInput = z.infer<typeof scoreHistorySchema>;

export async function scoreHistoryHandler(
	ctx: RouteContext<ScoreHistoryInput>,
): Promise<{ entries: StoredScoreHistory[] }> {
	const { contentId, limit } = ctx.input;

	const result = await ctx.storage.scoreHistory!.query({
		where: { contentId },
		orderBy: { date: "desc" },
		limit,
	});

	return {
		entries: result.items.map((item) => item.data as StoredScoreHistory),
	};
}

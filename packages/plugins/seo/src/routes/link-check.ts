import type { z } from "astro/zod";
import type { RouteContext } from "emdash";

import type { brokenLinksSchema } from "../schemas.js";
import type { StoredLinkCheck } from "../types.js";

type BrokenLinksInput = z.infer<typeof brokenLinksSchema>;

export async function brokenLinksHandler(ctx: RouteContext<BrokenLinksInput>): Promise<{
	items: StoredLinkCheck[];
	cursor?: string;
}> {
	const { limit, cursor } = ctx.input;

	const result = await ctx.storage.linkChecks!.query({
		where: { status: "broken" },
		limit,
		cursor,
	});

	return {
		items: result.items.map((entry) => entry.data as StoredLinkCheck),
		cursor: result.cursor,
	};
}

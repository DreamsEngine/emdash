import type { z } from "astro/zod";
import type { RouteContext } from "emdash";

import type { hreflangGetSchema, hreflangSetSchema } from "../schemas.js";
import { sanitizeLocale, sanitizeUrl } from "../sanitize.js";

type HreflangGetInput = z.infer<typeof hreflangGetSchema>;
type HreflangSetInput = z.infer<typeof hreflangSetSchema>;

type HreflangMapping = { locale: string; url: string };

export async function hreflangGetHandler(
	ctx: RouteContext<HreflangGetInput>,
): Promise<{ mappings: HreflangMapping[] }> {
	const { contentId } = ctx.input;
	const mappings = (await ctx.kv.get<HreflangMapping[]>(`state:hreflang:${contentId}`)) ?? [];
	return { mappings };
}

export async function hreflangSetHandler(
	ctx: RouteContext<HreflangSetInput>,
): Promise<{ mappings: HreflangMapping[] }> {
	const { contentId, mappings } = ctx.input;

	const sanitized = mappings
		.map((m) => ({
			locale: sanitizeLocale(m.locale),
			url: sanitizeUrl(m.url),
		}))
		.filter((m) => m.locale && m.url);

	await ctx.kv.set(`state:hreflang:${contentId}`, sanitized);
	return { mappings: sanitized };
}

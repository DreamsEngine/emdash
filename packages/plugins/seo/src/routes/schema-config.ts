import type { z } from "astro/zod";
import type { RouteContext } from "emdash";

import type { schemaGetSchema, schemaSetSchema } from "../schemas.js";
import { sanitizeSchemaType } from "../sanitize.js";

type SchemaGetInput = z.infer<typeof schemaGetSchema>;
type SchemaSetInput = z.infer<typeof schemaSetSchema>;

export async function schemaGetHandler(
	ctx: RouteContext<SchemaGetInput>,
): Promise<{ schemaType: string | null }> {
	const { collection, contentId } = ctx.input;
	const schemaType = await ctx.kv.get<string>(`state:schemaType:${collection}:${contentId}`);
	return { schemaType: schemaType ?? null };
}

export async function schemaSetHandler(
	ctx: RouteContext<SchemaSetInput>,
): Promise<{ schemaType: string }> {
	const { collection, contentId, schemaType } = ctx.input;
	const sanitized = sanitizeSchemaType(schemaType);
	await ctx.kv.set(`state:schemaType:${collection}:${contentId}`, sanitized);
	return { schemaType: sanitized };
}

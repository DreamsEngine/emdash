import type { PageMetadataEvent, PageMetadataContribution, PluginContext } from "emdash";

function capitalize(slug: string): string {
	return slug
		.split("-")
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ");
}

function buildBreadcrumbList(
	page: PageMetadataEvent["page"],
	siteUrl: string,
): PageMetadataContribution | null {
	const segments = page.path.split("/").filter(Boolean);
	if (segments.length < 2) return null;

	const items = segments.map((segment, i) => {
		const isLast = i === segments.length - 1;
		const path = "/" + segments.slice(0, i + 1).join("/");
		return {
			"@type": "ListItem" as const,
			position: i + 1,
			name: isLast ? (page.title ?? capitalize(segment)) : capitalize(segment),
			item: `${siteUrl}${path}`,
		};
	});

	return {
		kind: "jsonld" as const,
		id: "seo-breadcrumb",
		graph: {
			"@context": "https://schema.org",
			"@type": "BreadcrumbList",
			itemListElement: items,
		},
	};
}

function buildExtendedSchema(
	schemaType: string,
	page: PageMetadataEvent["page"],
): Record<string, unknown> | null {
	const base = {
		"@context": "https://schema.org",
		"@type": schemaType,
		name: page.title ?? undefined,
		url: page.url,
	};

	switch (schemaType) {
		case "FAQPage":
			return { ...base, "@type": "FAQPage" };

		case "HowTo":
			return {
				...base,
				"@type": "HowTo",
				...(page.image && { image: page.image }),
			};

		case "NewsArticle":
			return {
				...base,
				"@type": "NewsArticle",
				headline: page.title,
				...(page.articleMeta?.publishedTime && {
					datePublished: page.articleMeta.publishedTime,
				}),
				...(page.articleMeta?.modifiedTime && {
					dateModified: page.articleMeta.modifiedTime,
				}),
				...(page.image && { image: page.image }),
			};

		case "Article":
			return {
				...base,
				"@type": "Article",
				headline: page.title,
				...(page.articleMeta?.publishedTime && {
					datePublished: page.articleMeta.publishedTime,
				}),
				...(page.image && { image: page.image }),
			};

		default:
			return base;
	}
}

export async function handlePageMetadata(
	event: PageMetadataEvent,
	ctx: PluginContext,
): Promise<PageMetadataContribution[] | null> {
	const contributions: PageMetadataContribution[] = [];
	const { page } = event;
	const siteUrl = ctx.site.url;

	const breadcrumb = buildBreadcrumbList(page, siteUrl);
	if (breadcrumb) {
		contributions.push(breadcrumb);
	}

	if (page.content) {
		const { id: contentId, collection } = page.content;

		const mappings = await ctx.kv.get<Array<{ locale: string; url: string }>>(
			`state:hreflang:${contentId}`,
		);
		if (mappings && mappings.length > 0) {
			for (const mapping of mappings) {
				contributions.push({
					kind: "link",
					rel: "alternate",
					href: mapping.url,
					hreflang: mapping.locale,
					key: `hreflang-${mapping.locale}`,
				});
			}
		}

		// Use manual override if set, otherwise fall back to auto-detected schema
		let schemaType = await ctx.kv.get<string>(`state:schemaType:${collection}:${contentId}`);

		if (!schemaType) {
			// Check auto-detected schema from last analysis
			const scoreData = await ctx.storage.scores!.get(`${collection}:${contentId}`);
			if (scoreData) {
				const score = scoreData as { detectedSchema?: string; schemaConfidence?: number };
				if (score.detectedSchema && (score.schemaConfidence ?? 0) >= 0.6) {
					schemaType = score.detectedSchema;
				}
			}
		}

		if (schemaType && schemaType !== "BlogPosting" && schemaType !== "WebSite") {
			const graph = buildExtendedSchema(schemaType, page);
			if (graph) {
				contributions.push({
					kind: "jsonld",
					id: `seo-schema-${schemaType.toLowerCase()}`,
					graph,
				});
			}
		}
	}

	return contributions.length > 0 ? contributions : null;
}

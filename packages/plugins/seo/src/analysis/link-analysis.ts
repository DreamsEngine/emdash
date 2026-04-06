export function analyzeLinks(links: { href: string; isInternal: boolean; text: string }[]): {
	total: number;
	internal: number;
	external: number;
	externalUrls: string[];
} {
	const total = links.length;
	const internal = links.filter((l) => l.isInternal).length;
	const external = total - internal;
	const externalUrls = links.filter((l) => !l.isInternal).map((l) => l.href);

	return { total, internal, external, externalUrls };
}

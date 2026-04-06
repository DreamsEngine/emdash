export function analyzeImages(images: { hasAlt: boolean; alt: string | null }[]): {
	total: number;
	withAlt: number;
	withoutAlt: number;
	altCoverage: number;
} {
	const total = images.length;
	const withAlt = images.filter((img) => img.hasAlt).length;
	const withoutAlt = total - withAlt;
	const altCoverage = total > 0 ? withAlt / total : 1;

	return { total, withAlt, withoutAlt, altCoverage };
}

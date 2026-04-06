export function analyzeHeadings(headings: { level: number; text: string }[]): {
	h1Count: number;
	hasProperHierarchy: boolean;
	issues: string[];
} {
	const issues: string[] = [];
	const h1Count = headings.filter((h) => h.level === 1).length;

	if (h1Count === 0 && headings.length > 0) {
		issues.push("No H1 heading found");
	} else if (h1Count > 1) {
		issues.push(`Multiple H1 headings found (${h1Count})`);
	}

	let hasProperHierarchy = true;
	for (let i = 1; i < headings.length; i++) {
		const prev = headings[i - 1]!;
		const curr = headings[i]!;
		if (curr.level > prev.level + 1) {
			hasProperHierarchy = false;
			issues.push(`Skipped heading level: H${prev.level} to H${curr.level}`);
		}
	}

	return { h1Count, hasProperHierarchy, issues };
}

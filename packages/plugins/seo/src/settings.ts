import type { SeoSettings } from "./types.js";
import { DEFAULT_SETTINGS } from "./types.js";

interface KVAccess {
	get<T>(key: string): Promise<T | null>;
}

export async function getSettings(kv: KVAccess): Promise<SeoSettings> {
	const [minWordCount, readabilityTarget, focusKeywordRequired, defaultSchemaType] =
		await Promise.all([
			kv.get<number>("settings:minWordCount"),
			kv.get<number>("settings:readabilityTarget"),
			kv.get<boolean>("settings:focusKeywordRequired"),
			kv.get<string>("settings:defaultSchemaType"),
		]);

	return {
		minWordCount: minWordCount ?? DEFAULT_SETTINGS.minWordCount,
		readabilityTarget: readabilityTarget ?? DEFAULT_SETTINGS.readabilityTarget,
		focusKeywordRequired: focusKeywordRequired ?? DEFAULT_SETTINGS.focusKeywordRequired,
		defaultSchemaType: defaultSchemaType ?? DEFAULT_SETTINGS.defaultSchemaType,
	};
}

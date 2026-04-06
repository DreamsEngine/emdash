/**
 * Storage type definition for the SEO plugin.
 *
 * Declares storage collections and their indexes.
 */

import type { PluginStorageConfig } from "emdash";

export type SeoStorage = PluginStorageConfig & {
	scores: {
		indexes: [
			"collection",
			"score",
			"updatedAt",
			["collection", "score"],
			["collection", "updatedAt"],
		];
	};
	linkChecks: {
		indexes: ["status", "lastCheckedAt", "contentId"];
	};
};

export const SEO_STORAGE_CONFIG = {
	scores: {
		indexes: [
			"collection",
			"score",
			"updatedAt",
			["collection", "score"],
			["collection", "updatedAt"],
		] as const,
	},
	linkChecks: {
		indexes: ["status", "lastCheckedAt", "contentId"] as const,
	},
	scoreHistory: {
		indexes: [
			"contentId",
			"date",
			["contentId", "date"],
		] as const,
	},
} satisfies PluginStorageConfig;

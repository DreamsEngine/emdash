/**
 * Rate limiting and token budget for AI suggestions.
 *
 * Prevents token burning and abuse. Tracks usage in plugin KV store.
 * All limits are configurable via plugin settings.
 */

export interface RateLimitConfig {
	maxRequestsPerHour: number;
	maxTokensPerDay: number;
	maxTokensPerMonth: number;
}

export const DEFAULT_RATE_LIMITS: RateLimitConfig = {
	maxRequestsPerHour: 20,
	maxTokensPerDay: 50_000,
	maxTokensPerMonth: 500_000,
};

interface UsageRecord {
	requests: number;
	tokens: number;
	windowStart: string;
}

interface KVAccess {
	get<T>(key: string): Promise<T | null>;
	set(key: string, value: unknown): Promise<void>;
}

function hourKey(): string {
	const now = new Date();
	return `state:ai-usage:hour:${now.toISOString().slice(0, 13)}`;
}

function dayKey(): string {
	return `state:ai-usage:day:${new Date().toISOString().slice(0, 10)}`;
}

function monthKey(): string {
	return `state:ai-usage:month:${new Date().toISOString().slice(0, 7)}`;
}

export async function checkRateLimit(
	kv: KVAccess,
	limits: RateLimitConfig,
): Promise<{ allowed: boolean; reason?: string }> {
	const hourUsage = await kv.get<UsageRecord>(hourKey());
	if (hourUsage && hourUsage.requests >= limits.maxRequestsPerHour) {
		return { allowed: false, reason: `Hourly limit reached (${limits.maxRequestsPerHour} requests/hour)` };
	}

	const dayUsage = await kv.get<UsageRecord>(dayKey());
	if (dayUsage && dayUsage.tokens >= limits.maxTokensPerDay) {
		return { allowed: false, reason: `Daily token budget exhausted (${limits.maxTokensPerDay} tokens/day)` };
	}

	const monthUsage = await kv.get<UsageRecord>(monthKey());
	if (monthUsage && monthUsage.tokens >= limits.maxTokensPerMonth) {
		return { allowed: false, reason: `Monthly token budget exhausted` };
	}

	return { allowed: true };
}

export async function recordUsage(
	kv: KVAccess,
	tokensUsed: number,
): Promise<void> {
	const keys = [hourKey(), dayKey(), monthKey()];

	for (const key of keys) {
		const existing = await kv.get<UsageRecord>(key);
		const record: UsageRecord = existing ?? {
			requests: 0,
			tokens: 0,
			windowStart: new Date().toISOString(),
		};
		record.requests++;
		record.tokens += tokensUsed;
		await kv.set(key, record);
	}
}

export async function getUsageStats(
	kv: KVAccess,
): Promise<{
	hourly: { requests: number; limit: number };
	daily: { tokens: number; limit: number };
	monthly: { tokens: number; limit: number };
}> {
	const hourUsage = await kv.get<UsageRecord>(hourKey());
	const dayUsage = await kv.get<UsageRecord>(dayKey());
	const monthUsage = await kv.get<UsageRecord>(monthKey());

	return {
		hourly: { requests: hourUsage?.requests ?? 0, limit: DEFAULT_RATE_LIMITS.maxRequestsPerHour },
		daily: { tokens: dayUsage?.tokens ?? 0, limit: DEFAULT_RATE_LIMITS.maxTokensPerDay },
		monthly: { tokens: monthUsage?.tokens ?? 0, limit: DEFAULT_RATE_LIMITS.maxTokensPerMonth },
	};
}

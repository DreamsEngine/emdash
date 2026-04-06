/**
 * SEO Engine — Admin UI
 *
 * Dashboard, content analysis detail, and SEO health widget.
 */

import { Badge, Button, Input, Loader, Select } from "@cloudflare/kumo";
import * as React from "react";
import { apiFetch as baseFetch, parseApiResponse } from "emdash/plugin-utils";

import type { StoredSeoScore, StoredScoreHistory, CheckResult, SeoGrade } from "./types.js";

// ─── Error Boundary ─────────────────────────────────────────────

class PluginErrorBoundary extends React.Component<
	{ children: React.ReactNode; fallback?: string },
	{ error: Error | null }
> {
	state = { error: null as Error | null };

	static getDerivedStateFromError(error: Error) {
		return { error };
	}

	render() {
		if (this.state.error) {
			return (
				<div className="border border-red-300 bg-red-50 dark:bg-red-950 rounded-lg p-4">
					<div className="font-semibold text-red-600">
						{this.props.fallback || "Something went wrong"}
					</div>
					<div className="text-sm text-red-500 mt-1">{this.state.error.message}</div>
					<button
						type="button"
						onClick={() => this.setState({ error: null })}
						className="text-xs text-red-600 underline mt-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
					>
						Try again
					</button>
				</div>
			);
		}
		return this.props.children;
	}
}

// ─── API Client ─────────────────────────────────────────────────

const API = "/_emdash/api/plugins/seo-engine";

function apiFetch(route: string, body?: unknown): Promise<Response> {
	return baseFetch(`${API}/${route}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body ?? {}),
	});
}

async function apiPost(route: string): Promise<Response> {
	return baseFetch(`${API}/${route}`, { method: "POST" });
}

// ─── Types ──────────────────────────────────────────────────────

interface DashboardStats {
	totalItems: number;
	averageScore: number;
	grades: Record<SeoGrade, number>;
}

interface ScoreDistribution {
	buckets: Array<{ range: string; count: number }>;
}

type IssueItem = StoredSeoScore;

// ─── Shared Components ──────────────────────────────────────────

function GradeBadge({ grade }: { grade: SeoGrade }) {
	const variants: Record<SeoGrade, "success" | "warning" | "danger"> = {
		green: "success",
		orange: "warning",
		red: "danger",
	};
	return <Badge variant={variants[grade]}>{grade === "green" ? "Good" : grade === "orange" ? "Needs Work" : "Poor"}</Badge>;
}

function ScoreCircle({ score, size = "lg" }: { score: number; size?: "sm" | "lg" }) {
	const grade: SeoGrade = score >= 70 ? "green" : score >= 40 ? "orange" : "red";
	const colors: Record<SeoGrade, string> = {
		green: "text-green-500 border-green-500",
		orange: "text-amber-500 border-amber-500",
		red: "text-red-500 border-red-500",
	};
	const sizeClass = size === "lg" ? "w-20 h-20 text-2xl" : "w-10 h-10 text-sm";

	return (
		<div
			role="meter"
			aria-valuenow={score}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-label={`SEO score: ${score} out of 100`}
			className={`${sizeClass} rounded-full border-4 ${colors[grade]} flex items-center justify-center font-bold`}
		>
			{score}
		</div>
	);
}

function CheckList({ checks }: { checks: CheckResult[] }) {
	const icons: Record<string, string> = {
		pass: "✓",
		warning: "!",
		fail: "✗",
	};
	const colors: Record<string, string> = {
		pass: "text-green-500",
		warning: "text-amber-500",
		fail: "text-red-500",
	};

	return (
		<div className="space-y-1">
			{checks.map((check) => (
				<div key={check.id} className="flex items-center gap-2 text-sm py-1">
					<span className={`font-bold ${colors[check.status]}`}>{icons[check.status]}</span>
					<span className="font-medium">{check.name}</span>
					<span className="text-kumo-subtle ml-auto">{check.message}</span>
				</div>
			))}
		</div>
	);
}

// ─── SERP Preview ───────────────────────────────────────────────

function SerpPreview({ title, url, description }: { title: string; url: string; description: string }) {
	const truncTitle = title.length > 60 ? title.slice(0, 57) + "..." : title;
	const truncDesc = description.length > 160 ? description.slice(0, 157) + "..." : description;

	return (
		<div className="border border-kumo-border rounded-lg p-4 bg-white dark:bg-kumo-base max-w-xl">
			<div className="text-xs text-kumo-subtle mb-1">Google Search Preview</div>
			<div className="text-blue-600 dark:text-blue-400 text-lg leading-tight hover:underline cursor-pointer">
				{truncTitle || "Page Title"}
			</div>
			<div className="text-green-700 dark:text-green-400 text-sm mt-1">{url || "https://yoursite.com"}</div>
			<div className="text-sm text-kumo-subtle mt-1 leading-relaxed">
				{truncDesc || "No meta description set."}
			</div>
		</div>
	);
}

// ─── Social Preview ─────────────────────────────────────────────

function SocialPreview({ title, description, image }: { title: string; description: string; image: string | null }) {
	return (
		<div className="border border-kumo-border rounded-lg overflow-hidden bg-white dark:bg-kumo-base max-w-md">
			<div className="text-xs text-kumo-subtle p-3 pb-1">Social Card Preview</div>
			{image && (
				<div className="w-full h-40 bg-kumo-tint overflow-hidden">
					<img src={image} alt="OG image preview" className="w-full h-full object-cover" />
				</div>
			)}
			{!image && (
				<div className="w-full h-32 bg-kumo-tint flex items-center justify-center text-kumo-subtle text-sm">
					No OG image set
				</div>
			)}
			<div className="p-3">
				<div className="font-semibold text-sm leading-tight">{title || "Page Title"}</div>
				<div className="text-xs text-kumo-subtle mt-1 line-clamp-2">
					{description || "No description set."}
				</div>
			</div>
		</div>
	);
}

// ─── Dashboard Page ─────────────────────────────────────────────

function DashboardPage() {
	const [stats, setStats] = React.useState<DashboardStats | null>(null);
	const [issues, setIssues] = React.useState<IssueItem[]>([]);
	const [distribution, setDistribution] = React.useState<ScoreDistribution | null>(null);
	const [loading, setLoading] = React.useState(true);
	const [auditing, setAuditing] = React.useState(false);

	const loadData = React.useCallback(async () => {
		try {
			const [statsRes, issuesRes, distRes] = await Promise.all([
				apiPost("dashboard/stats"),
				apiFetch("dashboard/issues", { limit: 10 }),
				apiPost("dashboard/distribution"),
			]);

			if (statsRes.ok) {
				const data = await parseApiResponse<DashboardStats>(statsRes);
				setStats(data);
			}
			if (issuesRes.ok) {
				const data = await parseApiResponse<{ items: IssueItem[] }>(issuesRes);
				setIssues(data.items);
			}
			if (distRes.ok) {
				const data = await parseApiResponse<ScoreDistribution>(distRes);
				setDistribution(data);
			}
		} finally {
			setLoading(false);
		}
	}, []);

	React.useEffect(() => { void loadData(); }, [loadData]);

	const triggerAudit = React.useCallback(async () => {
		setAuditing(true);
		try {
			await apiPost("audit/trigger");
			await loadData();
		} finally {
			setAuditing(false);
		}
	}, [loadData]);

	if (loading) {
		return <div className="flex items-center justify-center py-12"><Loader /></div>;
	}

	return (
		<div className="space-y-8">
			<div className="flex items-center justify-between">
				<div>
					<h1 className="text-2xl font-bold">SEO Dashboard</h1>
					<p className="text-kumo-subtle mt-1">Site-wide SEO health overview</p>
				</div>
				<Button onClick={triggerAudit} disabled={auditing}>
					{auditing ? "Auditing..." : "Run Audit"}
				</Button>
			</div>

			{/* Stats Cards */}
			{stats && (
				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
					<div className="border border-kumo-border rounded-lg p-4">
						<div className="text-sm text-kumo-subtle">Analyzed</div>
						<div className="text-3xl font-bold mt-1">{stats.totalItems}</div>
					</div>
					<div className="border border-kumo-border rounded-lg p-4">
						<div className="text-sm text-kumo-subtle">Average Score</div>
						<div className="flex items-center gap-3 mt-1">
							<ScoreCircle score={stats.averageScore} size="sm" />
						</div>
					</div>
					<div className="border border-kumo-border rounded-lg p-4">
						<div className="text-sm text-kumo-subtle">Grade Distribution</div>
						<div className="flex items-center gap-2 mt-2">
							<span className="text-green-500 font-bold">{stats.grades.green}</span>
							<span className="text-kumo-subtle">/</span>
							<span className="text-amber-500 font-bold">{stats.grades.orange}</span>
							<span className="text-kumo-subtle">/</span>
							<span className="text-red-500 font-bold">{stats.grades.red}</span>
						</div>
					</div>
					<div className="border border-kumo-border rounded-lg p-4">
						<div className="text-sm text-kumo-subtle">Needs Attention</div>
						<div className="text-3xl font-bold mt-1 text-red-500">{stats.grades.red}</div>
					</div>
				</div>
			)}

			{/* Score Distribution */}
			{distribution && distribution.buckets.length > 0 && (
				<div className="border border-kumo-border rounded-lg p-4">
					<h2 className="font-semibold mb-4">Score Distribution</h2>
					<div className="flex items-end gap-2 h-32">
						{(() => {
							const maxCount = Math.max(...distribution.buckets.map((b) => b.count), 1);
							const bucketColors: Record<string, string> = {
								"0-20": "bg-red-500",
								"20-40": "bg-red-500",
								"40-60": "bg-amber-500",
								"60-80": "bg-green-500",
								"80-100": "bg-green-500",
							};
							return distribution.buckets.map((bucket) => {
							const height = (bucket.count / maxCount) * 100;
							const color = bucketColors[bucket.range] ?? "bg-kumo-subtle";
							return (
								<div key={bucket.range} className="flex-1 flex flex-col items-center gap-1">
									<span className="text-xs text-kumo-subtle">{bucket.count}</span>
									<div
										className={`w-full ${color} rounded-t-sm`}
										style={{ height: `${Math.max(height, 4)}%` }}
									/>
									<span className="text-xs text-kumo-subtle">{bucket.range}</span>
								</div>
							);
						});
						})()}
					</div>
				</div>
			)}

			{/* Content Needing Attention */}
			{issues.length > 0 && (
				<div className="border border-kumo-border rounded-lg p-4">
					<h2 className="font-semibold mb-4">Content Needing Attention</h2>
					<div className="space-y-2">
						{issues.map((item) => (
							<div
								key={item.contentId}
								className="flex items-center justify-between py-2 border-b border-kumo-border last:border-0"
							>
								<div className="flex items-center gap-3">
									<ScoreCircle score={item.score} size="sm" />
									<div>
										<div className="font-medium">{item.contentTitle || "Untitled"}</div>
										<div className="text-xs text-kumo-subtle">{item.collection}</div>
									</div>
								</div>
								<GradeBadge grade={item.grade} />
							</div>
						))}
					</div>
				</div>
			)}

			{stats?.totalItems === 0 && (
				<div className="text-center py-12 text-kumo-subtle">
					<p className="text-lg mb-2">No content analyzed yet</p>
					<p className="text-sm">Save or edit content to trigger SEO analysis, or click "Run Audit" to analyze all existing content.</p>
				</div>
			)}
		</div>
	);
}

// ─── AI Suggestions Panel ───────────────────────────────────────

function AiSuggestionsPanel({ collection, contentId }: { collection: string; contentId: string }) {
	const [metaDescs, setMetaDescs] = React.useState<string[] | null>(null);
	const [keywords, setKeywords] = React.useState<Array<{ keyword: string; reason: string }> | null>(null);
	const [suggestions, setSuggestions] = React.useState<Array<{ category: string; suggestion: string; priority: string }> | null>(null);
	const [loading, setLoading] = React.useState<string | null>(null);
	const [error, setError] = React.useState<string | null>(null);

	const requestAi = async (type: "meta-descriptions" | "keywords" | "suggestions") => {
		setLoading(type);
		setError(null);
		try {
			const res = await apiFetch(`ai/${type}`, { collection, contentId, language: "en" });
			if (!res.ok) {
				const errData = await res.json().catch(() => ({})) as { error?: { message?: string } };
				setError(errData.error?.message || "Request failed");
				return;
			}
			const result = await parseApiResponse<{
				data: { descriptions?: string[]; keywords?: Array<{ keyword: string; reason: string }>; suggestions?: Array<{ category: string; suggestion: string; priority: string }> } | null;
				error: string | null;
				rateLimited: boolean;
			}>(res);

			if (result.error) {
				setError(result.error);
				return;
			}
			if (result.rateLimited) {
				setError("Rate limit reached. Try again later.");
				return;
			}

			if (type === "meta-descriptions" && result.data?.descriptions) {
				setMetaDescs(result.data.descriptions);
			} else if (type === "keywords" && result.data?.keywords) {
				setKeywords(result.data.keywords);
			} else if (type === "suggestions" && result.data?.suggestions) {
				setSuggestions(result.data.suggestions);
			}
		} catch {
			setError("Failed to get AI suggestions");
		} finally {
			setLoading(null);
		}
	};

	return (
		<div className="border border-kumo-border rounded-lg p-4">
			<div className="flex items-center justify-between mb-3">
				<h3 className="font-semibold text-sm">AI Suggestions</h3>
				<span className="text-xs text-kumo-subtle">Powered by Claude</span>
			</div>

			<div className="flex flex-wrap gap-2 mb-3">
				<Button
					variant="secondary"
					onClick={() => requestAi("meta-descriptions")}
					disabled={loading !== null}
				>
					{loading === "meta-descriptions" ? "Generating..." : "Suggest Descriptions"}
				</Button>
				<Button
					variant="secondary"
					onClick={() => requestAi("keywords")}
					disabled={loading !== null}
				>
					{loading === "keywords" ? "Analyzing..." : "Suggest Keywords"}
				</Button>
				<Button
					variant="secondary"
					onClick={() => requestAi("suggestions")}
					disabled={loading !== null}
				>
					{loading === "suggestions" ? "Analyzing..." : "Content Tips"}
				</Button>
			</div>

			{error && (
				<div className="text-sm text-red-500 bg-red-50 dark:bg-red-950 rounded p-2 mb-3">
					{error}
				</div>
			)}

			{metaDescs && (
				<div className="mb-3">
					<div className="text-xs font-medium text-kumo-subtle mb-1">Meta Description Options:</div>
					<div className="space-y-2">
						{metaDescs.map((desc, i) => (
							<div key={i} className="text-sm p-2 bg-kumo-tint rounded border border-kumo-border">
								<span className="text-xs text-kumo-subtle">{desc.length} chars</span>
								<div className="mt-1">{desc}</div>
							</div>
						))}
					</div>
				</div>
			)}

			{keywords && (
				<div className="mb-3">
					<div className="text-xs font-medium text-kumo-subtle mb-1">Keyword Suggestions:</div>
					<div className="space-y-1">
						{keywords.map((kw, i) => (
							<div key={i} className="flex items-center justify-between text-sm p-2 bg-kumo-tint rounded border border-kumo-border">
								<span className="font-medium">{kw.keyword}</span>
								<span className="text-xs text-kumo-subtle">{kw.reason}</span>
							</div>
						))}
					</div>
				</div>
			)}

			{suggestions && (
				<div>
					<div className="text-xs font-medium text-kumo-subtle mb-1">Content Improvements:</div>
					<div className="space-y-1">
						{suggestions.map((s, i) => {
							const priorityColors = { high: "text-red-500", medium: "text-amber-500", low: "text-kumo-subtle" };
							return (
								<div key={i} className="text-sm p-2 bg-kumo-tint rounded border border-kumo-border">
									<div className="flex items-center gap-2 mb-1">
										<Badge variant="default">{s.category}</Badge>
										<span className={`text-xs ${priorityColors[s.priority as keyof typeof priorityColors] || ""}`}>
											{s.priority}
										</span>
									</div>
									<div>{s.suggestion}</div>
								</div>
							);
						})}
					</div>
				</div>
			)}

			{!metaDescs && !keywords && !suggestions && !error && (
				<p className="text-xs text-kumo-subtle">
					Click a button to get AI-powered suggestions. Requires a Claude API key in plugin settings.
				</p>
			)}
		</div>
	);
}

// ─── Score Trend ────────────────────────────────────────────────

function ScoreTrend({ entries }: { entries: StoredScoreHistory[] }) {
	if (entries.length < 2) return null;

	const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
	const maxScore = 100;
	const height = 80;
	const width = 300;
	const padding = 4;

	const points = sorted.map((entry, i) => {
		const x = padding + (i / (sorted.length - 1)) * (width - padding * 2);
		const y = height - padding - (entry.score / maxScore) * (height - padding * 2);
		return `${x},${y}`;
	});

	const latest = sorted[sorted.length - 1]!;
	const previous = sorted[sorted.length - 2]!;
	const delta = latest.score - previous.score;
	const trend = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
	const trendColor = trend === "up" ? "text-green-500" : trend === "down" ? "text-red-500" : "text-kumo-subtle";

	return (
		<div className="border border-kumo-border rounded-lg p-4">
			<div className="flex items-center justify-between mb-2">
				<h3 className="font-semibold text-sm">Score Trend</h3>
				<span className={`text-sm font-medium ${trendColor}`}>
					{trend === "up" ? "+" : ""}{delta} {trend === "up" ? "improving" : trend === "down" ? "declining" : "stable"}
				</span>
			</div>
			<svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ maxHeight: "80px" }} role="img" aria-label={`Score trend chart: ${trend === "up" ? "improving" : trend === "down" ? "declining" : "stable"}, latest score ${latest.score}`}>
				<title>SEO score trend over {sorted.length} data points</title>
				<polyline
					points={points.join(" ")}
					fill="none"
					stroke="currentColor"
					strokeWidth="2"
					className="text-blue-500"
				/>
				{sorted.map((entry, i) => {
					const x = padding + (i / (sorted.length - 1)) * (width - padding * 2);
					const y = height - padding - (entry.score / maxScore) * (height - padding * 2);
					const color = entry.score >= 70 ? "#22c55e" : entry.score >= 40 ? "#f59e0b" : "#ef4444";
					return <circle key={entry.date} cx={x} cy={y} r="3" fill={color} />;
				})}
			</svg>
			<div className="flex justify-between text-xs text-kumo-subtle mt-1">
				<span>{sorted[0]!.date}</span>
				<span>{sorted[sorted.length - 1]!.date}</span>
			</div>
		</div>
	);
}

// ─── Content Analysis Page ──────────────────────────────────────

function AnalysisPage() {
	const params = new URLSearchParams(window.location.search);
	const collection = params.get("collection") || "";
	const contentId = params.get("contentId") || "";

	const [score, setScore] = React.useState<StoredSeoScore | null>(null);
	const [history, setHistory] = React.useState<StoredScoreHistory[]>([]);
	const [loading, setLoading] = React.useState(true);
	const [keyword, setKeyword] = React.useState("");
	const [refreshing, setRefreshing] = React.useState(false);

	const loadAnalysis = React.useCallback(async () => {
		if (!collection || !contentId) return;
		try {
			const [scoreRes, historyRes] = await Promise.all([
				apiFetch("analysis/get", { collection, contentId }),
				apiFetch("history/get", { contentId, limit: 30 }),
			]);
			if (scoreRes.ok) {
				const data = await parseApiResponse<StoredSeoScore | null>(scoreRes);
				setScore(data);
				if (data?.focusKeyword) setKeyword(data.focusKeyword);
			}
			if (historyRes.ok) {
				const data = await parseApiResponse<{ entries: StoredScoreHistory[] }>(historyRes);
				setHistory(data.entries);
			}
		} finally {
			setLoading(false);
		}
	}, [collection, contentId]);

	React.useEffect(() => { void loadAnalysis(); }, [loadAnalysis]);

	const handleRefresh = async () => {
		setRefreshing(true);
		try {
			const res = await apiFetch("analysis/refresh", { collection, contentId });
			if (res.ok) {
				const data = await parseApiResponse<StoredSeoScore>(res);
				setScore(data);
			}
		} finally {
			setRefreshing(false);
		}
	};

	const handleSetKeyword = async () => {
		if (!keyword.trim()) return;
		setRefreshing(true);
		try {
			const res = await apiFetch("analysis/set-keyword", { collection, contentId, keyword: keyword.trim() });
			if (res.ok) {
				const data = await parseApiResponse<StoredSeoScore>(res);
				setScore(data);
			}
		} finally {
			setRefreshing(false);
		}
	};

	if (!collection || !contentId) {
		return (
			<div className="text-center py-12 text-kumo-subtle">
				<p>Select content from the dashboard to view its SEO analysis.</p>
			</div>
		);
	}

	if (loading) {
		return <div className="flex items-center justify-center py-12"><Loader /></div>;
	}

	if (!score) {
		return (
			<div className="text-center py-12">
				<p className="text-kumo-subtle mb-4">No analysis found for this content.</p>
				<Button onClick={handleRefresh} disabled={refreshing}>
					{refreshing ? "Analyzing..." : "Run Analysis"}
				</Button>
			</div>
		);
	}

	return (
		<div className="space-y-8 max-w-4xl">
			<div className="flex items-center justify-between">
				<div>
					<h1 className="text-2xl font-bold">{score.contentTitle || "Untitled"}</h1>
					<p className="text-kumo-subtle mt-1">{collection} / {score.contentSlug || contentId}</p>
				</div>
				<Button onClick={handleRefresh} disabled={refreshing}>
					{refreshing ? "Refreshing..." : "Refresh"}
				</Button>
			</div>

			{/* Score + Keyword */}
			<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
				<div className="border border-kumo-border rounded-lg p-6 flex items-center gap-6">
					<ScoreCircle score={score.score} />
					<div>
						<GradeBadge grade={score.grade} />
						<div className="text-sm text-kumo-subtle mt-2">
							Last analyzed: {new Date(score.updatedAt).toLocaleString()}
						</div>
					</div>
				</div>

				<div className="border border-kumo-border rounded-lg p-6">
					<div className="text-sm font-medium mb-2">Focus Keyword</div>
					<div className="flex gap-2">
						<Input
							value={keyword}
							onChange={(e: React.ChangeEvent<HTMLInputElement>) => setKeyword(e.target.value)}
							placeholder="Enter focus keyword..."
						/>
						<Button onClick={handleSetKeyword} disabled={refreshing || !keyword.trim()}>
							Set
						</Button>
					</div>
					{score.focusKeyword && (
						<div className="text-xs text-kumo-subtle mt-2">
							Current: <span className="font-medium">{score.focusKeyword}</span>
						</div>
					)}
				</div>
			</div>

			{/* Previews */}
			<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
				<SerpPreview
					title={score.contentTitle}
					url={`yoursite.com/${collection}/${score.contentSlug || ""}`}
					description={score.checks.find((c) => c.id === "description-length")?.message || ""}
				/>
				<SocialPreview
					title={score.contentTitle}
					description=""
					image={null}
				/>
			</div>

			{/* AI Suggestions */}
			<AiSuggestionsPanel collection={collection} contentId={contentId} />

			{/* Detected Schema */}
			{score.detectedSchema && (
				<div className="border border-kumo-border rounded-lg p-4">
					<div className="flex items-center justify-between">
						<div>
							<h3 className="font-semibold text-sm">Detected Schema Type</h3>
							<div className="flex items-center gap-2 mt-1">
								<Badge variant={score.schemaConfidence && score.schemaConfidence >= 0.7 ? "success" : "default"}>
									{score.detectedSchema}
								</Badge>
								<span className="text-xs text-kumo-subtle">
									{score.schemaConfidence ? `${Math.round(score.schemaConfidence * 100)}% confidence` : ""}
								</span>
							</div>
						</div>
					</div>
					{score.schemaSignals && score.schemaSignals.length > 0 && (
						<div className="mt-2 text-xs text-kumo-subtle space-y-1">
							{score.schemaSignals.map((signal, i) => (
								<div key={i}>- {signal}</div>
							))}
						</div>
					)}
				</div>
			)}

			{/* Score History */}
			{history.length >= 2 && <ScoreTrend entries={history} />}

			{/* Checks */}
			<div className="border border-kumo-border rounded-lg p-6">
				<h2 className="font-semibold mb-4">Analysis Results</h2>
				<CheckList checks={score.checks} />
			</div>
		</div>
	);
}

// ─── Broken Links Page ──────────────────────────────────────────

function BrokenLinksPage() {
	const [links, setLinks] = React.useState<Array<{ id: string; data: { url: string; statusCode: number | null; contentId: string; collection: string; lastCheckedAt: string; errorMessage: string | null } }>>([]);
	const [loading, setLoading] = React.useState(true);

	React.useEffect(() => {
		void (async () => {
			try {
				const res = await apiFetch("links/broken", { limit: 50 });
				if (res.ok) {
					const data = await parseApiResponse<{ items: typeof links }>(res);
					setLinks(data.items);
				}
			} finally {
				setLoading(false);
			}
		})();
	}, []);

	if (loading) {
		return <div className="flex items-center justify-center py-12"><Loader /></div>;
	}

	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-2xl font-bold">Broken Links</h1>
				<p className="text-kumo-subtle mt-1">External links that returned errors during the weekly check</p>
			</div>

			{links.length === 0 ? (
				<div className="text-center py-12 text-kumo-subtle">
					<p className="text-lg mb-2">No broken links detected</p>
					<p className="text-sm">Broken links are checked weekly via scheduled task.</p>
				</div>
			) : (
				<div className="border border-kumo-border rounded-lg overflow-hidden">
					<table className="w-full text-sm">
						<thead className="bg-kumo-tint">
							<tr>
								<th className="text-left p-3 font-medium">URL</th>
								<th className="text-left p-3 font-medium">Status</th>
								<th className="text-left p-3 font-medium">Content</th>
								<th className="text-left p-3 font-medium">Last Checked</th>
							</tr>
						</thead>
						<tbody>
							{links.map((link) => (
								<tr key={link.id} className="border-t border-kumo-border">
									<td className="p-3 font-mono text-xs truncate max-w-xs">{link.data.url}</td>
									<td className="p-3">
										<Badge variant="danger">{link.data.statusCode || "Error"}</Badge>
									</td>
									<td className="p-3 text-kumo-subtle">{link.data.collection}/{link.data.contentId}</td>
									<td className="p-3 text-kumo-subtle">{new Date(link.data.lastCheckedAt).toLocaleDateString()}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</div>
	);
}

// ─── International (hreflang) Page ──────────────────────────────

function HreflangPage() {
	const [contentId, setContentId] = React.useState("");
	const [mappings, setMappings] = React.useState<Array<{ locale: string; url: string }>>([]);
	const [loading, setLoading] = React.useState(false);
	const [saving, setSaving] = React.useState(false);
	const [saved, setSaved] = React.useState(false);

	const loadMappings = async () => {
		if (!contentId.trim()) return;
		setLoading(true);
		try {
			const res = await apiFetch("hreflang/get", { contentId: contentId.trim() });
			if (res.ok) {
				const data = await parseApiResponse<{ mappings: typeof mappings }>(res);
				setMappings(data.mappings || []);
			}
		} finally {
			setLoading(false);
		}
	};

	const addMapping = () => {
		setMappings([...mappings, { locale: "", url: "" }]);
		setSaved(false);
	};

	const removeMapping = (index: number) => {
		setMappings(mappings.filter((_, i) => i !== index));
		setSaved(false);
	};

	const updateMapping = (index: number, field: "locale" | "url", value: string) => {
		const updated = [...mappings];
		updated[index] = { ...updated[index]!, [field]: value };
		setMappings(updated);
		setSaved(false);
	};

	const saveMappings = async () => {
		if (!contentId.trim()) return;
		const valid = mappings.filter((m) => m.locale && m.url);
		setSaving(true);
		try {
			const res = await apiFetch("hreflang/set", {
				contentId: contentId.trim(),
				mappings: valid,
			});
			if (res.ok) {
				setSaved(true);
				setMappings(valid);
			}
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-6 max-w-3xl">
			<div>
				<h1 className="text-2xl font-bold">International SEO</h1>
				<p className="text-kumo-subtle mt-1">
					Manage hreflang tags for multi-language content
				</p>
			</div>

			<div className="border border-kumo-border rounded-lg p-4">
				<div className="text-sm font-medium mb-2">Content ID</div>
				<div className="flex gap-2">
					<Input
						value={contentId}
						onChange={(e: React.ChangeEvent<HTMLInputElement>) => setContentId(e.target.value)}
						placeholder="Enter content ID..."
					/>
					<Button onClick={loadMappings} disabled={loading || !contentId.trim()}>
						{loading ? "Loading..." : "Load"}
					</Button>
				</div>
			</div>

			{mappings.length > 0 || contentId ? (
				<div className="border border-kumo-border rounded-lg p-4 space-y-3">
					<div className="flex items-center justify-between mb-2">
						<h2 className="font-semibold">Language Variants</h2>
						<Button onClick={addMapping} variant="secondary">+ Add Language</Button>
					</div>

					{mappings.map((mapping, index) => (
						<div key={index} className="flex gap-2 items-center">
							<Input
								value={mapping.locale}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateMapping(index, "locale", e.target.value)}
								placeholder="en-US, ja, de..."
								className="w-32"
							/>
							<Input
								value={mapping.url}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateMapping(index, "url", e.target.value)}
								placeholder="https://example.com/ja/page"
								className="flex-1"
							/>
							<Button variant="secondary" onClick={() => removeMapping(index)}>Remove</Button>
						</div>
					))}

					{mappings.length > 0 && (
						<div className="flex items-center gap-3 pt-2">
							<Button onClick={saveMappings} disabled={saving}>
								{saving ? "Saving..." : "Save Mappings"}
							</Button>
							{saved && <span className="text-green-500 text-sm" role="status" aria-live="polite">Saved</span>}
						</div>
					)}

					{mappings.length === 0 && (
						<p className="text-kumo-subtle text-sm py-4 text-center">
							No language variants configured. Click "Add Language" to create hreflang mappings.
						</p>
					)}
				</div>
			) : null}

			<div className="border border-kumo-border rounded-lg p-4">
				<h2 className="font-semibold mb-2">How hreflang works</h2>
				<p className="text-sm text-kumo-subtle">
					hreflang tags tell search engines about language and regional variants of a page.
					Each mapping generates a <code className="bg-kumo-tint px-1 rounded">&lt;link rel="alternate"&gt;</code> tag
					in the page head, helping Google serve the right version to each audience.
				</p>
			</div>
		</div>
	);
}

// ─── SEO Health Widget ──────────────────────────────────────────

function SeoHealthWidget() {
	const [stats, setStats] = React.useState<DashboardStats | null>(null);
	const [loading, setLoading] = React.useState(true);

	React.useEffect(() => {
		void (async () => {
			try {
				const res = await apiPost("dashboard/stats");
				if (res.ok) {
					const data = await parseApiResponse<DashboardStats>(res);
					setStats(data);
				}
			} finally {
				setLoading(false);
			}
		})();
	}, []);

	if (loading) {
		return <div className="flex items-center justify-center py-4"><Loader /></div>;
	}

	if (!stats || stats.totalItems === 0) {
		return (
			<div className="text-sm text-kumo-subtle text-center py-4">
				No content analyzed yet
			</div>
		);
	}

	return (
		<div className="space-y-3">
			<div className="flex items-center gap-4">
				<ScoreCircle score={stats.averageScore} size="sm" />
				<div className="text-sm">
					<div className="font-medium">Average: {stats.averageScore}/100</div>
					<div className="text-kumo-subtle">{stats.totalItems} items analyzed</div>
				</div>
			</div>
			<div className="flex gap-3 text-xs">
				<span className="text-green-500">{stats.grades.green} good</span>
				<span className="text-amber-500">{stats.grades.orange} needs work</span>
				<span className="text-red-500">{stats.grades.red} poor</span>
			</div>
		</div>
	);
}

// ─── Editor Sidebar Panel ───────────────────────────────────────

interface EditorPanelProps {
	item: Record<string, unknown> | null;
	collection: string;
	formData: Record<string, unknown>;
	hasSeo: boolean;
	isNew: boolean;
}

function SeoEditorPanel({ item, collection, hasSeo, isNew }: EditorPanelProps) {
	const [score, setScore] = React.useState<StoredSeoScore | null>(null);
	const [loading, setLoading] = React.useState(false);
	const [keywordDraft, setKeywordDraft] = React.useState("");
	const [saving, setSaving] = React.useState(false);

	const contentId = (item as Record<string, unknown> | null)?.id as string | undefined;

	React.useEffect(() => {
		if (!contentId || isNew || !hasSeo) return;
		setLoading(true);
		apiFetch("analysis/get", { collection, contentId })
			.then(async (res) => {
				if (res.ok) {
					const data = await parseApiResponse<StoredSeoScore | null>(res);
					setScore(data);
					if (data?.focusKeyword) setKeywordDraft(data.focusKeyword);
				}
			})
			.catch(() => {})
			.finally(() => setLoading(false));
	}, [contentId, collection, isNew, hasSeo]);

	const handleRefresh = React.useCallback(async () => {
		if (!contentId) return;
		setLoading(true);
		try {
			const res = await apiFetch("analysis/refresh", { collection, contentId });
			if (res.ok) {
				const data = await parseApiResponse<StoredSeoScore | null>(res);
				setScore(data);
			}
		} finally {
			setLoading(false);
		}
	}, [contentId, collection]);

	const handleKeywordSave = React.useCallback(async () => {
		if (!contentId || !keywordDraft.trim()) return;
		setSaving(true);
		try {
			const res = await apiFetch("analysis/set-keyword", {
				collection,
				contentId,
				keyword: keywordDraft.trim(),
			});
			if (res.ok) {
				const data = await parseApiResponse<StoredSeoScore | null>(res);
				setScore(data);
			}
		} finally {
			setSaving(false);
		}
	}, [contentId, collection, keywordDraft]);

	if (isNew || !hasSeo || !contentId) return null;

	if (loading && !score) {
		return <div className="flex justify-center py-2"><Loader /></div>;
	}

	if (!score) {
		return (
			<div className="space-y-2">
				<p className="text-xs text-kumo-subtle">No analysis yet.</p>
				<Button type="button" variant="secondary" onClick={handleRefresh}>
					Analyze
				</Button>
			</div>
		);
	}

	const failingChecks = score.checks.filter((c) => c.status === "fail" || c.status === "warning");

	return (
		<div className="space-y-3">
			{/* Score + refresh */}
			<div className="flex items-center gap-3">
				<ScoreCircle score={score.score} size="sm" />
				<div className="text-sm">
					<GradeBadge grade={score.grade} />
				</div>
				<button
					type="button"
					onClick={handleRefresh}
					disabled={loading}
					className="ml-auto text-xs text-kumo-subtle hover:text-kumo-base rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
				>
					{loading ? "..." : "Refresh"}
				</button>
			</div>

			{/* Failing checks */}
			{failingChecks.length > 0 && (
				<div className="space-y-0.5">
					{failingChecks.slice(0, 5).map((check) => (
						<div
							key={check.id}
							className={`flex items-center gap-1.5 text-xs ${
								check.status === "fail" ? "text-red-500" : "text-amber-500"
							}`}
						>
							<span className="font-bold">{check.status === "fail" ? "\u2717" : "!"}</span>
							<span>{check.name}</span>
						</div>
					))}
					{failingChecks.length > 5 && (
						<div className="text-xs text-kumo-subtle">+{failingChecks.length - 5} more</div>
					)}
				</div>
			)}

			{failingChecks.length === 0 && (
				<div className="text-xs text-green-500">All checks passing</div>
			)}

			{/* Focus keyword */}
			<div className="space-y-1">
				<div className="text-xs font-medium text-kumo-subtle">Focus Keyword</div>
				<div className="flex gap-1">
					<Input
						value={keywordDraft}
						onChange={(e: React.ChangeEvent<HTMLInputElement>) => setKeywordDraft(e.target.value)}
						placeholder="e.g., headless cms"
					/>
					{keywordDraft !== (score.focusKeyword ?? "") && keywordDraft.trim() && (
						<Button type="button" variant="secondary" onClick={handleKeywordSave} disabled={saving}>
							{saving ? "..." : "Set"}
						</Button>
					)}
				</div>
			</div>

			{/* Schema detection */}
			{score.detectedSchema && (
				<div className="text-xs text-kumo-subtle">
					Schema: <span className="font-medium">{score.detectedSchema}</span>
					{score.schemaConfidence != null && ` (${Math.round(score.schemaConfidence * 100)}%)`}
				</div>
			)}

			{/* Link to full analysis */}
			<a
				href={`/_emdash/admin/plugins/seo-engine/analysis?collection=${collection}&contentId=${contentId}`}
				className="text-xs text-blue-500 hover:underline"
			>
				View Full Analysis
			</a>
		</div>
	);
}

// ─── Wrapped Exports ────────────────────────────────────────────

function wrap(Component: React.FC, label: string): React.FC {
	return function Wrapped() {
		return (
			<PluginErrorBoundary fallback={`Error loading ${label}`}>
				<Component />
			</PluginErrorBoundary>
		);
	};
}

export const pages = {
	"/": wrap(DashboardPage, "SEO Dashboard"),
	"/analysis": wrap(AnalysisPage, "SEO Analysis"),
	"/broken-links": wrap(BrokenLinksPage, "Broken Links"),
	"/hreflang": wrap(HreflangPage, "International SEO"),
};

export const widgets = {
	"seo-health": wrap(SeoHealthWidget, "SEO Health"),
};

export const panels = {
	analysis: SeoEditorPanel,
};

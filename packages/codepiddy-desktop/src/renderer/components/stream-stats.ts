// 流式速率与耗时：纯函数（desktop-stream-stats），供 App.tsx 与单测共用。
export interface MessageUsageSummary {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	reasoning: number;
	total: number;
	cost: number;
	/** Pi reports whether cost.total is billed by the provider or estimated from catalog rates. */
	costSource: UsageCostSource;
}

export type UsageCostSource = "provider" | "catalog" | "mixed";

export interface FinalStreamStats {
	tokens: number;
	estimated: boolean;
	elapsedMs?: number;
	/** Pi 原生 message.usage；有真值时用它，没有则保留估算口径。 */
	usage?: MessageUsageSummary;
}

/** 中文场景保守估算：每 4 字符约 1 token，宁可低估不夸大。 */
export const CHARS_PER_TOKEN = 4;

export function estimateTokens(chars: number): number {
	if (!Number.isFinite(chars) || chars <= 0) return 0;
	return Math.max(1, Math.round(chars / CHARS_PER_TOKEN));
}

export function tokensPerSecond(tokens: number, elapsedMs: number): number {
	if (!Number.isFinite(tokens) || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
	return tokens / (elapsedMs / 1000);
}

function formatOneDecimal(value: number): string {
	return (Math.round(value * 10) / 10).toFixed(1);
}

export function formatElapsed(elapsedMs: number): string {
	return `${formatOneDecimal(Math.max(0, elapsedMs) / 1000)}s`;
}

/** provider 上报的 usage.output（真值）；缺失或非法返回 null，调用方改用字符估算。 */
export function extractUsageOutput(message: unknown): number | null {
	if (typeof message !== "object" || message === null) return null;
	const usage = (message as { usage?: unknown }).usage;
	if (typeof usage !== "object" || usage === null) return null;
	const output = (usage as { output?: unknown }).output;
	return typeof output === "number" && Number.isFinite(output) && output > 0 ? output : null;
}

export function extractStreamDurationMs(message: unknown): number | null {
	if (typeof message !== "object" || message === null) return null;
	const durationMs = (message as { durationMs?: unknown }).durationMs;
	return typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : null;
}

function usageNumber(record: Record<string, unknown>, key: string): number {
	const value = record[key];
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

/**
 * Pi 原生 message.usage 的完整解析。字段口径以真实 session 为准：
 * `{ input, output, cacheRead, cacheWrite, reasoning, totalTokens, cost.total }`。
 * 没有任何有效 token 时返回 null，调用方继续走字符估算。
 */
export function extractUsageSummary(message: unknown): MessageUsageSummary | null {
	if (typeof message !== "object" || message === null) return null;
	const usage = (message as { usage?: unknown }).usage;
	if (typeof usage !== "object" || usage === null || Array.isArray(usage)) return null;
	const record = usage as Record<string, unknown>;
	const summary: MessageUsageSummary = {
		input: usageNumber(record, "input"),
		output: usageNumber(record, "output"),
		cacheRead: usageNumber(record, "cacheRead"),
		cacheWrite: usageNumber(record, "cacheWrite"),
		reasoning: usageNumber(record, "reasoning"),
		total: usageNumber(record, "totalTokens"),
		cost: 0,
		costSource: "catalog",
	};
	const cost = record.cost;
	if (typeof cost === "object" && cost !== null && !Array.isArray(cost)) {
		const costRecord = cost as Record<string, unknown>;
		summary.cost = usageNumber(costRecord, "total");
		if (costRecord.totalFromProvider === true) summary.costSource = "provider";
	}
	if (summary.total === 0) summary.total = summary.input + summary.output + summary.cacheRead + summary.cacheWrite;
	return summary.total > 0 ? summary : null;
}

/** 流式中：只有字符增量，一律按估算并带“约”。 */
export function formatStreamingStats(chars: number, elapsedMs: number): string {
	const rate = formatOneDecimal(tokensPerSecond(estimateTokens(chars), elapsedMs));
	return `约 ${rate} tok/s · ${formatElapsed(elapsedMs)}`;
}

/**
 * 终值：有 usage 用真值，无 usage 用估算并标“约”。
 * elapsedMs 缺省时显示占位速率，不把总 token 数伪装成统计结果。
 */
export function formatFinalStats(stats: FinalStreamStats): string {
	const prefix = stats.estimated ? "约 " : "";
	if (stats.elapsedMs === undefined) return `${prefix}— tok/s`;
	const rate = formatOneDecimal(tokensPerSecond(stats.tokens, stats.elapsedMs));
	return `${prefix}${rate} tok/s`;
}

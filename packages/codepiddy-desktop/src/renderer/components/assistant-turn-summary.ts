import type { MessageUsageSummary, UsageCostSource } from "./stream-stats.ts";

export interface TurnUsageItem {
	usage?: MessageUsageSummary;
}

/** Sum assistant calls and nested tool usage in one turn instead of showing only the last fragment. */
export function sumTurnUsage(items: readonly TurnUsageItem[]): MessageUsageSummary | undefined {
	let found = false;
	let providerCostParts = 0;
	let catalogCostParts = 0;
	const total: MessageUsageSummary = {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		reasoning: 0,
		total: 0,
		cost: 0,
		costSource: "catalog",
	};
	for (const item of items) {
		const usage = item.usage;
		if (!usage) continue;
		found = true;
		total.input += usage.input;
		total.output += usage.output;
		total.cacheRead += usage.cacheRead;
		total.cacheWrite += usage.cacheWrite;
		total.reasoning += usage.reasoning;
		total.total += usage.total;
		total.cost += usage.cost;
		if (usage.costSource === "provider") providerCostParts += 1;
		else if (usage.costSource === "catalog") catalogCostParts += 1;
	}
	total.costSource =
		providerCostParts > 0 && catalogCostParts > 0 ? "mixed" : providerCostParts > 0 ? "provider" : "catalog";
	return found ? total : undefined;
}

export function formatUsageCost(usage: MessageUsageSummary): string | null {
	if (usage.costSource === "catalog" && usage.cost <= 0) return null;
	const amount = `$${usage.cost < 0.01 ? usage.cost.toFixed(4) : usage.cost.toFixed(2)}`;
	const label: Record<UsageCostSource, string> = {
		provider: "实付",
		catalog: "估算",
		mixed: "混合",
	};
	return `${label[usage.costSource]} ${amount}`;
}

/** Pi 的 responseModel 只表示 Provider 回报的实际模型，不在这里推断路由。 */
export function assistantModelRouteLabel(
	modelId: string | undefined,
	responseModel: string | undefined,
): string | undefined {
	if (!responseModel || responseModel === modelId) return modelId || responseModel;
	return modelId ? `${modelId} → ${responseModel}` : responseModel;
}

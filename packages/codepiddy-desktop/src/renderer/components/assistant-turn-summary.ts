import type { MessageUsageSummary } from "./stream-stats.ts";

export interface AssistantUsageItem {
	usage?: MessageUsageSummary;
}

/** Sum every provider call in one assistant turn instead of showing only its last fragment. */
export function sumAssistantUsage(items: readonly AssistantUsageItem[]): MessageUsageSummary | undefined {
	let found = false;
	const total: MessageUsageSummary = {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		reasoning: 0,
		total: 0,
		cost: 0,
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
	}
	return found ? total : undefined;
}

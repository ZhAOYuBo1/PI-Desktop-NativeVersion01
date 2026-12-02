import type { CacheWarmingDecisionEvent, ExtensionAPI } from "@codepiddy/pi-runtime-sdk";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Pi 1.0.1 没有把 session.cacheWarmingStatus 暴露给 RPC，只通过扩展事件
 * cache_warming_decision 提供每次预热决策的经济数据。这个扩展把最近一次决策写进状态文件，
 * 桌面端读取后展示；不修改 Pi core，也不覆盖 Pi 自己的决策。
 *
 * 类型直接来自内置 runtime 对应的 SDK，避免客户端自定义事件镜像与 core 漂移。
 */
export function resolveCacheWarmingStatusPath(env: NodeJS.ProcessEnv = process.env): string | null {
	const configured = env.CODEPIDDY_CACHE_WARMING_STATUS_PATH?.trim();
	return configured ? path.resolve(configured) : null;
}

export default function cacheWarmingStatusExtension(pi: ExtensionAPI): void {
	const statusPath = resolveCacheWarmingStatusPath();
	if (!statusPath) return;

	pi.on("cache_warming_decision", async (event) => {
		const expectedSavings = event.continuationProbability * event.missCost - event.warmCost;
		await mkdir(path.dirname(statusPath), { recursive: true });
		await writeFile(
			statusPath,
			`${JSON.stringify(
				{
					updatedAt: new Date().toISOString(),
					warmCost: event.warmCost,
					missCost: event.missCost,
					continuationProbability: event.continuationProbability,
					expectedSavings,
					action: event.action,
				},
				null,
				2,
			)}\n`,
			"utf8",
		);
	});
}

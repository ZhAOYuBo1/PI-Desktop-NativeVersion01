export function acceptsSessionSwitchEvent(
	targetPath: string | undefined,
	eventPath: string | undefined,
	pathKey: (value: string) => string,
): boolean {
	if (!targetPath) return true;
	return Boolean(eventPath && pathKey(eventPath) === targetPath);
}

/** 切换动画至少完整播放一轮，避免快速 RPC 导致加载层一帧都不出现。 */
export function remainingSessionSwitchLoadingMs(startedAt: number, now: number, minimumMs: number): number {
	return Math.max(0, minimumMs - (now - startedAt));
}

export function resolveSessionSwitchActivityState(
	sessionActivity: "running" | "waiting" | "failed" | "idle" | undefined,
	snapshot: { isStreaming: boolean; isCompacting: boolean } | null,
): "running" | "waiting" | "idle" {
	if (sessionActivity === "running") return "running";
	if (sessionActivity === "waiting") return "waiting";
	if (sessionActivity === "idle" || sessionActivity === "failed") return "idle";
	if (snapshot?.isStreaming || snapshot?.isCompacting) return "running";
	return "idle";
}

export function shouldClearAgentActivityForSessionStatus(
	selectedSessionPath: string | undefined,
	eventSessionPath: string | undefined,
	activity: "running" | "waiting" | "failed" | "idle",
	pathKey: (value: string) => string,
): boolean {
	return Boolean(
		selectedSessionPath &&
			eventSessionPath &&
			pathKey(selectedSessionPath) === pathKey(eventSessionPath) &&
			activity !== "running" &&
			activity !== "waiting",
	);
}

/** Startup or background snapshots must not overwrite a newer user selection. */
export function shouldApplySessionSnapshot(
	currentSelectedSessionId: string | null | undefined,
	snapshotSessionId: string | null | undefined,
): boolean {
	return !currentSelectedSessionId || currentSelectedSessionId === snapshotSessionId;
}

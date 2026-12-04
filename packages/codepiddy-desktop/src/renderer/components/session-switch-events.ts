export function acceptsSessionSwitchEvent(
	targetPath: string | undefined,
	eventPath: string | undefined,
	pathKey: (value: string) => string,
): boolean {
	if (!targetPath) return true;
	return Boolean(eventPath && pathKey(eventPath) === targetPath);
}

/**
 * Background work such as compaction must not disable the session list. Only
 * session-list mutations or an in-flight session switch own this lock.
 */
export function sessionExplorerInteractionBusy(piSessionBusy: boolean, switchingSessionId: string | null): boolean {
	return piSessionBusy || Boolean(switchingSessionId);
}

/** 切换动画至少完整播放一轮，避免快速 RPC 导致加载层一帧都不出现。 */
export function remainingSessionSwitchLoadingMs(startedAt: number, now: number, minimumMs: number): number {
	return Math.max(0, minimumMs - (now - startedAt));
}

export function resolveSessionSwitchActivityState(
	sessionActivity: "running" | "compacting" | "waiting" | "failed" | "idle" | undefined,
	snapshot: { isStreaming: boolean; isCompacting: boolean } | null,
): "running" | "compacting" | "waiting" | "idle" {
	if (sessionActivity === "waiting") return "waiting";
	if (sessionActivity === "compacting" || snapshot?.isCompacting) return "compacting";
	if (sessionActivity === "running") return "running";
	if (sessionActivity === "idle" || sessionActivity === "failed") return "idle";
	if (snapshot?.isStreaming) return "running";
	return "idle";
}

export function shouldClearAgentActivityForSessionStatus(
	selectedSessionPath: string | undefined,
	eventSessionPath: string | undefined,
	activity: "running" | "compacting" | "waiting" | "failed" | "idle",
	pathKey: (value: string) => string,
): boolean {
	return Boolean(
		selectedSessionPath &&
			eventSessionPath &&
			pathKey(selectedSessionPath) === pathKey(eventSessionPath) &&
			activity !== "running" &&
			activity !== "compacting" &&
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

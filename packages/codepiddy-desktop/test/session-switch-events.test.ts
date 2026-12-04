import { describe, expect, it } from "vitest";
import {
	acceptsSessionSwitchEvent,
	remainingSessionSwitchLoadingMs,
	resolveSessionSwitchActivityState,
	sessionExplorerInteractionBusy,
	shouldApplySessionSnapshot,
	shouldClearAgentActivityForSessionStatus,
} from "../src/renderer/components/session-switch-events.ts";

const pathKey = (value: string) => value.replace(/\\/g, "/").toLowerCase();

describe("session switch event routing", () => {
	it("does not lock the session list for unrelated background work", () => {
		expect(sessionExplorerInteractionBusy(false, null)).toBe(false);
		expect(sessionExplorerInteractionBusy(true, null)).toBe(true);
		expect(sessionExplorerInteractionBusy(false, "session-b")).toBe(true);
	});

	it("accepts the target session and rejects the still-running source session", () => {
		expect(acceptsSessionSwitchEvent("c:/project/b.jsonl", "C:\\project\\B.jsonl", pathKey)).toBe(true);
		expect(acceptsSessionSwitchEvent("c:/project/b.jsonl", "C:\\project\\a.jsonl", pathKey)).toBe(false);
	});

	it("ignores pathless events while a switch target is pending", () => {
		expect(acceptsSessionSwitchEvent("c:/project/b.jsonl", undefined, pathKey)).toBe(false);
		expect(acceptsSessionSwitchEvent(undefined, undefined, pathKey)).toBe(true);
	});

	it("keeps the switching animation visible for its minimum duration", () => {
		expect(remainingSessionSwitchLoadingMs(1000, 1000, 420)).toBe(420);
		expect(remainingSessionSwitchLoadingMs(1000, 1250, 420)).toBe(170);
		expect(remainingSessionSwitchLoadingMs(1000, 1500, 420)).toBe(0);
	});

	it("clears stale activity when the target session is idle", () => {
		expect(resolveSessionSwitchActivityState("idle", null)).toBe("idle");
		expect(
			resolveSessionSwitchActivityState("running", {
				isStreaming: true,
				isCompacting: false,
			}),
		).toBe("running");
		expect(
			resolveSessionSwitchActivityState("idle", {
				isStreaming: true,
				isCompacting: false,
			}),
		).toBe("idle");
		expect(
			resolveSessionSwitchActivityState(undefined, {
				isStreaming: true,
				isCompacting: false,
			}),
		).toBe("running");
		expect(resolveSessionSwitchActivityState("running", null)).toBe("running");
		expect(resolveSessionSwitchActivityState("waiting", null)).toBe("waiting");
		expect(resolveSessionSwitchActivityState("failed", null)).toBe("idle");
		expect(resolveSessionSwitchActivityState("compacting", null)).toBe("compacting");
		expect(
			resolveSessionSwitchActivityState(undefined, {
				isStreaming: false,
				isCompacting: true,
			}),
		).toBe("compacting");
		expect(
			resolveSessionSwitchActivityState("running", {
				isStreaming: false,
				isCompacting: true,
			}),
		).toBe("compacting");
	});

	it("rejects stale snapshots after a newer session selection", () => {
		expect(shouldApplySessionSnapshot(null, "session-a")).toBe(true);
		expect(shouldApplySessionSnapshot("session-a", "session-a")).toBe(true);
		expect(shouldApplySessionSnapshot("session-b", "session-a")).toBe(false);
	});

	it("clears only the selected session when its background run becomes idle", () => {
		expect(
			shouldClearAgentActivityForSessionStatus("C:\\project\\a.jsonl", "c:/project/A.jsonl", "idle", pathKey),
		).toBe(true);
		expect(
			shouldClearAgentActivityForSessionStatus("C:\\project\\a.jsonl", "c:/project/A.jsonl", "compacting", pathKey),
		).toBe(false);
		expect(
			shouldClearAgentActivityForSessionStatus("C:\\project\\a.jsonl", "C:\\project\\b.jsonl", "idle", pathKey),
		).toBe(false);
		expect(
			shouldClearAgentActivityForSessionStatus("C:\\project\\a.jsonl", "C:\\project\\a.jsonl", "running", pathKey),
		).toBe(false);
	});
});

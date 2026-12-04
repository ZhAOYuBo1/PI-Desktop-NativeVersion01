import type { PiSessionSummary } from "@codepiddy/shared";
import { describe, expect, it } from "vitest";
import {
	buildPiSessionRows,
	demoPiSessions,
	isDefaultSessionTitle,
	sessionActivityLabel,
	sessionDisplayName,
	UNTITLED_SESSION_NAME,
} from "../src/renderer/components/session-sidebar.ts";

function session(input: Partial<PiSessionSummary>): PiSessionSummary {
	const now = new Date().toISOString();
	return {
		sessionId: "session-1",
		name: null,
		path: "C:/demo/session-1.jsonl",
		cwd: "C:/demo",
		cwdExists: true,
		preview: "",
		messageCount: 0,
		createdAt: now,
		updatedAt: now,
		...input,
	};
}

describe("native Pi session sidebar", () => {
	it("uses a neutral placeholder instead of a work item title", () => {
		expect(sessionDisplayName(null)).toBe(UNTITLED_SESSION_NAME);
		expect(isDefaultSessionTitle("新对话")).toBe(true);
		expect(isDefaultSessionTitle("登录实现")).toBe(false);
	});

	it("builds rows from session names", () => {
		const sessions = [session({ name: "登录实现" }), session({ sessionId: "session-2", name: null })];
		const rows = buildPiSessionRows(sessions, "session-1");
		expect(rows.map((row) => row.name).sort()).toEqual([UNTITLED_SESSION_NAME, "登录实现"]);
		expect(rows.find((row) => row.sessionId === "session-1")?.selected).toBe(true);
		expect(rows.some((row) => row.name.includes("Agent"))).toBe(false);
	});

	it("filters by session name", () => {
		expect(buildPiSessionRows(demoPiSessions(), null, "登录实现").length).toBe(1);
	});

	it("surfaces runtime activity and keeps running sessions first", () => {
		const sessions = [
			session({
				sessionId: "idle",
				name: "空闲",
				createdAt: "2026-12-01T12:00:00.000Z",
				updatedAt: "2026-12-01T12:00:00.000Z",
			}),
			session({
				sessionId: "running",
				name: "回复中",
				activity: "running",
				createdAt: "2026-11-30T12:00:00.000Z",
				updatedAt: "2026-11-30T12:00:00.000Z",
			}),
			session({
				sessionId: "compacting",
				name: "压缩",
				activity: "compacting",
				createdAt: "2026-11-29T13:00:00.000Z",
				updatedAt: "2026-11-29T13:00:00.000Z",
			}),
			session({
				sessionId: "waiting",
				name: "等待",
				activity: "waiting",
				createdAt: "2026-11-29T12:00:00.000Z",
				updatedAt: "2026-11-29T12:00:00.000Z",
			}),
		];
		expect(buildPiSessionRows(sessions, "idle").map((row) => row.sessionId)).toEqual([
			"compacting",
			"running",
			"waiting",
			"idle",
		]);
		expect(buildPiSessionRows(sessions, "idle", "", { stableOrder: true }).map((row) => row.sessionId)).toEqual([
			"idle",
			"running",
			"compacting",
			"waiting",
		]);
		expect(sessionActivityLabel("running", true)).toBe("回复中");
		expect(sessionActivityLabel("compacting", true)).toBe("压缩中");
		expect(sessionActivityLabel("idle", true)).toBe("当前 · 空闲");
		expect(sessionActivityLabel("waiting", false)).toBe("等待确认");
	});
});

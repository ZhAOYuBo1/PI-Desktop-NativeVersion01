import { describe, expect, it } from "vitest";
import {
	buildProjectSessionRows,
	demoProjectSessions,
	isDefaultSessionTitle,
	sessionDisplayName,
	UNTITLED_SESSION_NAME,
} from "../src/renderer/components/session-sidebar.ts";
import { demoProject } from "../src/renderer/demo-project.ts";

describe("session-first sidebar", () => {
	it("uses a neutral placeholder instead of the work item title", () => {
		expect(sessionDisplayName(null)).toBe(UNTITLED_SESSION_NAME);
		expect(isDefaultSessionTitle("新对话")).toBe(true);
		expect(isDefaultSessionTitle("登录实现")).toBe(false);
	});

	it("builds rows from actual session names", () => {
		const sessions = demoProjectSessions(demoProject).map((session) => ({ ...session, name: null }));
		const rows = buildProjectSessionRows(demoProject, sessions, "CODE-001");
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.every((row) => row.name === UNTITLED_SESSION_NAME)).toBe(true);
		expect(rows.find((row) => row.agentInstanceId === "CODE-001")?.selected).toBe(true);
		expect(rows.some((row) => row.name === "增加登录功能")).toBe(false);
	});

	it("filters by session name or work item id", () => {
		const sessions = demoProjectSessions(demoProject);
		expect(buildProjectSessionRows(demoProject, sessions, null, "登录实现").length).toBe(1);
		expect(buildProjectSessionRows(demoProject, sessions, null, "FEAT-001").length).toBeGreaterThan(0);
	});
});

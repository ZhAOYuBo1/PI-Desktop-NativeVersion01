import type { PiSessionSummary, RecentProject } from "@codepiddy/shared";
import { describe, expect, it } from "vitest";
import { buildSidebarCatalog } from "../src/renderer/components/sidebar-catalog.ts";

function session(sessionId: string, name: string, updatedAt: string): PiSessionSummary {
	return {
		sessionId,
		name,
		path: `C:/demo/${sessionId}.jsonl`,
		cwd: "C:/demo",
		cwdExists: true,
		preview: name,
		messageCount: 1,
		createdAt: updatedAt,
		updatedAt,
	};
}

function project(id: string, rootPath: string): RecentProject {
	return { id, name: id, rootPath, available: true, lastOpenedAt: "2026-12-02T00:00:00.000Z" };
}

describe("reference sidebar catalog", () => {
	it("keeps project source order and marks the current project in place", () => {
		const catalog = buildSidebarCatalog({
			currentProject: { id: "a", name: "A", rootPath: "C:/a" },
			recentProjects: [project("b", "C:/b"), project("a", "C:/a")],
			sessionsByProject: {
				"c:/a": [session("a1", "A one", "2026-12-01T00:00:00.000Z")],
				"c:/b": [session("b1", "B one", "2026-12-02T00:00:00.000Z")],
			},
			selectedSessionId: "a1",
		});

		expect(catalog.projectGroups.map((group) => group.rootPath)).toEqual(["C:/b", "C:/a"]);
		expect(catalog.projectGroups[0]?.current).toBe(false);
		expect(catalog.projectGroups[1]?.current).toBe(true);
		expect(catalog.projectGroups[1]?.sessions.find((row) => row.sessionId === "a1")?.selected).toBe(true);
		expect(catalog.recentSessions.map((entry) => entry.row.sessionId)).toEqual(["b1", "a1"]);
		expect(catalog.recentSessions[0]?.projectName).toBe("b");
	});

	it("keeps a project when its project name matches even if no session matches", () => {
		const catalog = buildSidebarCatalog({
			currentProject: null,
			recentProjects: [project("mypi", "C:/mypi")],
			sessionsByProject: { "c:/mypi": [session("one", "fix login", "2026-12-01T00:00:00.000Z")] },
			selectedSessionId: null,
			query: "mypi",
		});

		expect(catalog.projectGroups).toHaveLength(1);
		expect(catalog.projectGroups[0]?.sessions.map((row) => row.sessionId)).toEqual(["one"]);
		expect(catalog.recentSessions.map((entry) => entry.row.sessionId)).toEqual(["one"]);
	});

	it("filters recent sessions by session title", () => {
		const catalog = buildSidebarCatalog({
			currentProject: null,
			recentProjects: [project("mypi", "C:/mypi")],
			sessionsByProject: {
				"c:/mypi": [
					session("one", "fix login", "2026-12-01T00:00:00.000Z"),
					session("two", "polish sidebar", "2026-12-02T00:00:00.000Z"),
				],
			},
			selectedSessionId: null,
			query: "login",
		});

		expect(catalog.recentSessions.map((entry) => entry.row.sessionId)).toEqual(["one"]);
		expect(catalog.projectGroups[0]?.sessions.map((row) => row.sessionId)).toEqual(["one"]);
	});
});

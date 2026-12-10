import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ProjectSummary } from "@codepiddy/shared";
import { describe, expect, it } from "vitest";
import { RecentProjectStore } from "../src/main/recent-project-store.ts";

function project(id: string, rootPath: string): ProjectSummary {
	return {
		id,
		name: id,
		rootPath,
		codepiddyPath: path.join(rootPath, ".codepiddy"),
		lanes: [],
	};
}

describe("RecentProjectStore project order", () => {
	it("does not move an existing project when it is reopened", async () => {
		const tempRoot = mkdtempSync(path.join(tmpdir(), "codepiddy-recent-order-"));
		const userData = path.join(tempRoot, "user-data");
		const rootA = path.join(tempRoot, "project-a");
		const rootB = path.join(tempRoot, "project-b");
		mkdirSync(userData, { recursive: true });
		mkdirSync(rootA, { recursive: true });
		mkdirSync(rootB, { recursive: true });
		let store = new RecentProjectStore(userData, { discoverKnownRoots: false });
		try {
			await store.record(project("project-a", rootA));
			await new Promise((resolve) => setTimeout(resolve, 5));
			await store.record(project("project-b", rootB));
			await new Promise((resolve) => setTimeout(resolve, 5));
			await store.record(project("project-a", rootA));
			expect((await store.list()).map((entry) => entry.id)).toEqual(["project-a", "project-b"]);
			store.close();
			store = new RecentProjectStore(userData, { discoverKnownRoots: false });
			expect((await store.list()).map((entry) => entry.id)).toEqual(["project-a", "project-b"]);
		} finally {
			try {
				store.close();
			} catch {}
			rmSync(tempRoot, { recursive: true, force: true });
		}
	});
	it("persists manual project order across restart", async () => {
		const tempRoot = mkdtempSync(path.join(tmpdir(), "codepiddy-recent-reorder-"));
		const userData = path.join(tempRoot, "user-data");
		const roots = ["project-a", "project-b", "project-c"].map((name) => path.join(tempRoot, name));
		mkdirSync(userData, { recursive: true });
		for (const root of roots) mkdirSync(root, { recursive: true });
		let store = new RecentProjectStore(userData, { discoverKnownRoots: false });
		try {
			await store.record(project("project-a", roots[0]!));
			await store.record(project("project-b", roots[1]!));
			await store.record(project("project-c", roots[2]!));
			expect((await store.reorder([roots[2]!, roots[0]!, roots[1]!])).map((entry) => entry.id)).toEqual([
				"project-c",
				"project-a",
				"project-b",
			]);
			store.close();
			store = new RecentProjectStore(userData, { discoverKnownRoots: false });
			expect((await store.list()).map((entry) => entry.id)).toEqual(["project-c", "project-a", "project-b"]);
		} finally {
			try {
				store.close();
			} catch {}
			rmSync(tempRoot, { recursive: true, force: true });
		}
	});
});

describe("RecentProjectStore agent drafts by session", () => {
	function makeStore() {
		const tempRoot = mkdtempSync(path.join(tmpdir(), "codepiddy-drafts-"));
		const userData = path.join(tempRoot, "user-data");
		mkdirSync(userData, { recursive: true });
		return { tempRoot, store: new RecentProjectStore(userData, { discoverKnownRoots: false }) };
	}

	it("keeps drafts of different sessions of the same agent apart", async () => {
		const { tempRoot, store } = makeStore();
		try {
			await store.saveAgentUiState({
				agentInstanceId: "agent-1",
				draft: "会话A的草稿",
				sessionId: "session-a",
				scrollTop: 1,
				unreadCount: 0,
			});
			await store.saveAgentUiState({
				agentInstanceId: "agent-1",
				draft: "会话B的草稿",
				sessionId: "session-b",
				scrollTop: 2,
				unreadCount: 3,
			});
			let state = await store.getAgentUiState("agent-1");
			expect(state?.draftsBySession).toEqual({ "session-a": "会话A的草稿", "session-b": "会话B的草稿" });
			expect(state?.scrollTop).toBe(2);
			expect(state?.unreadCount).toBe(3);
			// 清空 A 的草稿只删 A，不影响 B；不带 sessionId 的保存不改草稿
			await store.saveAgentUiState({
				agentInstanceId: "agent-1",
				draft: "",
				sessionId: "session-a",
				scrollTop: 5,
				unreadCount: 1,
			});
			await store.saveAgentUiState({ agentInstanceId: "agent-1", draft: "不该覆盖", scrollTop: 6, unreadCount: 1 });
			state = await store.getAgentUiState("agent-1");
			expect(state?.draftsBySession).toEqual({ "session-b": "会话B的草稿" });
			expect(state?.scrollTop).toBe(6);
		} finally {
			try {
				store.close();
			} catch {}
			rmSync(tempRoot, { recursive: true, force: true });
		}
	});

	it("migrates a legacy plain draft and drops it after the first per-session save", async () => {
		const { tempRoot, store } = makeStore();
		try {
			await store.saveAgentUiState({
				agentInstanceId: "agent-1",
				draft: "旧版纯文本草稿",
				scrollTop: 0,
				unreadCount: 0,
			});
			let state = await store.getAgentUiState("agent-1");
			expect(state?.draft).toBe("旧版纯文本草稿");
			expect(state?.draftsBySession).toEqual({ "": "旧版纯文本草稿" });
			await store.saveAgentUiState({
				agentInstanceId: "agent-1",
				draft: "新会话草稿",
				sessionId: "session-x",
				scrollTop: 0,
				unreadCount: 0,
			});
			state = await store.getAgentUiState("agent-1");
			expect(state?.draftsBySession).toEqual({ "session-x": "新会话草稿" });
			expect(state?.draft).toBe("");
		} finally {
			try {
				store.close();
			} catch {}
			rmSync(tempRoot, { recursive: true, force: true });
		}
	});
});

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

import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { listWorkspaceDir } from "@codepiddy/core";
import { describe, expect, it } from "vitest";
import {
	parseAgentLocator,
	parseSwitchPiSessionInput,
	parseWorkspaceRevealEntryInput,
} from "../src/main/ipc-validation.ts";

describe("workspace reveal input", () => {
	it("allows the project root as an empty relative path", () => {
		expect(parseWorkspaceRevealEntryInput({ projectRoot: "E:\\testPICODE", relativePath: "", kind: "dir" })).toEqual({
			projectRoot: "E:\\testPICODE",
			relativePath: "",
			kind: "dir",
		});
	});

	it("still rejects absolute and parent paths", () => {
		expect(() =>
			parseWorkspaceRevealEntryInput({
				projectRoot: "E:\\testPICODE",
				relativePath: "C:\\Users\\zhaoy\\AppData\\Local\\Temp",
				kind: "dir",
			}),
		).toThrow("项目内相对路径");
		expect(() =>
			parseWorkspaceRevealEntryInput({ projectRoot: "E:\\testPICODE", relativePath: "../outside", kind: "dir" }),
		).toThrow("项目范围");
	});

	it("ignores absolute directory requests instead of logging path errors", async () => {
		await expect(listWorkspaceDir("E:\\testPICODE", "C:\\")).resolves.toEqual([]);
	});

	it("shows the .codepiddy directory in the file tree", async () => {
		const projectRoot = await mkdtemp(path.join(tmpdir(), "codepiddy-workspace-"));
		try {
			await mkdir(path.join(projectRoot, ".codepiddy"));
			await mkdir(path.join(projectRoot, ".pi"));
			const entries = await listWorkspaceDir(projectRoot, "");
			expect(entries.map((entry) => entry.name)).toEqual([".codepiddy", ".pi"]);
		} finally {
			await rm(projectRoot, { recursive: true, force: true });
		}
	});

	it("accepts the virtual pi-session agent ID", () => {
		expect(
			parseAgentLocator({
				agentInstanceId: "agent-1",
				projectId: "project-1",
				workItemId: "pi-session",
				role: "coding",
			}),
		).toMatchObject({ workItemId: "pi-session", role: "coding" });
	});

	it("accepts opaque project agent IDs without requiring legacy work item numbers", () => {
		expect(
			parseAgentLocator({
				agentInstanceId: "agent-1",
				projectId: "project-1",
				workItemId: "workspace-agent",
				role: "coding",
			}),
		).toMatchObject({ workItemId: "workspace-agent" });
	});

	it("rejects path-like project agent IDs", () => {
		expect(() =>
			parseAgentLocator({
				agentInstanceId: "agent-1",
				projectId: "project-1",
				workItemId: "../outside",
				role: "coding",
			}),
		).toThrow("Work Item ID");
	});

	it("switches Pi sessions without carrying an agent locator through IPC", () => {
		expect(
			parseSwitchPiSessionInput({
				projectRoot: "E:\\testPICODE",
				sessionPath: "C:\\Users\\zhaoy\\.pi\\agent\\sessions\\project\\session.jsonl",
			}),
		).toEqual({
			projectRoot: "E:\\testPICODE",
			sessionPath: "C:\\Users\\zhaoy\\.pi\\agent\\sessions\\project\\session.jsonl",
		});
	});
});

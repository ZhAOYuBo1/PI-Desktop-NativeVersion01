import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { openProject } from "@codepiddy/core";
import { describe, expect, it } from "vitest";

describe("Pi-native project boundary", () => {
	it("opens a project without creating .codepiddy", async () => {
		const projectRoot = await mkdtemp(path.join(tmpdir(), "codepiddy-project-"));
		try {
			const project = await openProject(projectRoot);
			expect(project.lanes.flatMap((lane) => lane.workItems).map((item) => item.id)).toEqual(["pi-session"]);
			await expect(access(path.join(projectRoot, ".codepiddy"))).rejects.toMatchObject({ code: "ENOENT" });
		} finally {
			await rm(projectRoot, { recursive: true, force: true });
		}
	});
});

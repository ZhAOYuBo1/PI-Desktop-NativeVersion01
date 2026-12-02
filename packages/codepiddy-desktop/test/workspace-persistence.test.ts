import { describe, expect, it } from "vitest";
import { isHiddenWorkspacePath } from "../src/renderer/components/workspace-persistence.ts";

describe("workspace persistence paths", () => {
	it("rejects retired and hidden workspace directories at any depth", () => {
		expect(isHiddenWorkspacePath(".codepiddy/requirements/FEAT-023/work-item.md")).toBe(true);
		expect(isHiddenWorkspacePath(".codepiddy\\bugs\\BUG-001\\work-item.md")).toBe(true);
		expect(isHiddenWorkspacePath("src/.codepiddy/example.md")).toBe(true);
		expect(isHiddenWorkspacePath(".codepiddy-trash/deleted.txt")).toBe(true);
	});

	it("keeps current project paths", () => {
		expect(isHiddenWorkspacePath("README.md")).toBe(false);
		expect(isHiddenWorkspacePath("src/components/App.tsx")).toBe(false);
	});
});

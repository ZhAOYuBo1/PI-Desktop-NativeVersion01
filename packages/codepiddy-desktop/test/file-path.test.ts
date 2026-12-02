import { describe, expect, it } from "vitest";
import { isAbsoluteFilePath, looksLikeFilePath } from "../src/renderer/components/file-path.ts";

describe("message file path detection", () => {
	it("accepts normal workspace-relative paths", () => {
		expect(looksLikeFilePath("subagent-artifacts/run_meta.json")).toBe(true);
		expect(looksLikeFilePath("docs/设计.md")).toBe(true);
	});

	it("accepts absolute file paths before checking whether they are inside the project", () => {
		expect(looksLikeFilePath("E:\\testpi\\第11题_双曲线_详细解析.md")).toBe(true);
		expect(looksLikeFilePath("E:\\testpi\\assets\\第11题_双曲线图形.png")).toBe(true);
		expect(looksLikeFilePath("/home/user/project/README.md")).toBe(true);
		expect(looksLikeFilePath("\\\\server\\share\\notes\\run.json")).toBe(true);
		expect(isAbsoluteFilePath("E:\\testpi\\第11题_双曲线_详细解析.md")).toBe(true);
		expect(isAbsoluteFilePath("docs/设计.md")).toBe(false);
	});

	it("rejects abbreviated paths with ellipsis segments", () => {
		expect(looksLikeFilePath("...\\work-items\\FEAT-001\\run_meta.json")).toBe(false);
		expect(looksLikeFilePath("sessions/…/run_meta.json")).toBe(false);
		expect(looksLikeFilePath("sessions/.../run_meta.json")).toBe(false);
	});
});

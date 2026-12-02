import { describe, expect, it } from "vitest";
import { looksLikeFilePath } from "../src/renderer/components/file-path.ts";

describe("message file path detection", () => {
	it("accepts normal workspace-relative paths", () => {
		expect(looksLikeFilePath("subagent-artifacts/run_meta.json")).toBe(true);
		expect(looksLikeFilePath("docs/设计.md")).toBe(true);
	});

	it("rejects abbreviated paths with ellipsis segments", () => {
		expect(looksLikeFilePath("...\\work-items\\FEAT-001\\run_meta.json")).toBe(false);
		expect(looksLikeFilePath("sessions/…/run_meta.json")).toBe(false);
		expect(looksLikeFilePath("sessions/.../run_meta.json")).toBe(false);
	});
});

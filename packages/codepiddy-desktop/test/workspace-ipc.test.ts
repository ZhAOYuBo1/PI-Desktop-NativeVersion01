import { describe, expect, it } from "vitest";
import { parseWorkspaceRevealEntryInput } from "../src/main/ipc-validation.ts";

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
});

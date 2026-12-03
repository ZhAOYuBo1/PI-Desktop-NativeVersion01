import { describe, expect, it } from "vitest";
import { parsePiRuntimeDiagnosticLine } from "../../codepiddy-core/src/pi-rpc-process.ts";

describe("Pi runtime diagnostics", () => {
	it("extracts invalid models.json warnings from colored stderr", () => {
		expect(
			parsePiRuntimeDiagnosticLine(
				"\u001b[33mWarning: models.json error: /models.json: contextWindow must be a number\u001b[39m",
			),
		).toEqual({
			source: "models",
			level: "warning",
			message: "models.json error: /models.json: contextWindow must be a number",
		});
	});

	it("extracts general Pi runtime diagnostics from stderr", () => {
		expect(parsePiRuntimeDiagnosticLine("Warning: skill description is empty")).toEqual({
			source: "runtime",
			level: "warning",
			message: "skill description is empty",
		});
		expect(parsePiRuntimeDiagnosticLine("\u001b[31mError: project extension failed to load\u001b[39m")).toEqual({
			source: "runtime",
			level: "error",
			message: "project extension failed to load",
		});
	});

	it("ignores unrelated stderr", () => {
		expect(parsePiRuntimeDiagnosticLine("Extension loaded")).toBeNull();
	});
});

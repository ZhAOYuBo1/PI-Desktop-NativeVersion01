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

	it("ignores unrelated stderr", () => {
		expect(parsePiRuntimeDiagnosticLine("Warning: skill description is empty")).toBeNull();
		expect(parsePiRuntimeDiagnosticLine("Extension loaded")).toBeNull();
	});
});

import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const runtimeDist = path.join(repositoryRoot, "packages", "coding-agent-runtime", "dist");

const requiredRuntimeFiles = [
	"index.js",
	"core/slash-commands.js",
	"bundle/cli.js",
	"bundle/index.js",
	"core/export-html/template.html",
	"core/export-html/template.css",
	"core/export-html/template.js",
	"core/export-html/vendor/marked.min.js",
	"core/export-html/vendor/highlight.min.js",
	"modes/interactive/theme/light.json",
	"modes/interactive/theme/dark.json",
];

describe("bundled Pi runtime assets", () => {
	it("includes files required by RPC, sharing and built-in themes", () => {
		const missing = requiredRuntimeFiles.filter((relative) => !existsSync(path.join(runtimeDist, relative)));
		expect(missing).toEqual([]);
	});
});

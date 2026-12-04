import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "..");
const outputRoot = path.join(repositoryRoot, ".artifacts", "codepiddy-runtime");
const runtimeRoot = path.join(repositoryRoot, "packages", "coding-agent-runtime");
const desktopScriptsRoot = path.join(repositoryRoot, "packages", "codepiddy-desktop", "scripts");
if (!existsSync(path.join(runtimeRoot, "node_modules"))) {
	throw new Error(
		"coding-agent-runtime is not hydrated. Run: npm install --prefix packages/coding-agent-runtime --ignore-scripts --omit=dev",
	);
}
for (const required of [
	"dist/index.js",
	"dist/core/slash-commands.js",
	"dist/bundle/cli.js",
	"dist/bundle/index.js",
	"dist/core/export-html/template.html",
	"dist/core/export-html/template.css",
	"dist/core/export-html/template.js",
	"dist/core/export-html/vendor/marked.min.js",
	"dist/core/export-html/vendor/highlight.min.js",
	"dist/modes/interactive/theme/light.json",
	"dist/modes/interactive/theme/dark.json",
]) {
	if (!existsSync(path.join(runtimeRoot, required))) throw new Error(`Bundled Pi runtime is missing: ${required}`);
}

const runtimeHelperNames = (await readdir(desktopScriptsRoot, { withFileTypes: true }))
	.filter((entry) => entry.isFile() && /^pi-.+-helper\.mjs$/.test(entry.name))
	.map((entry) => entry.name);
for (const requiredHelper of [
	"pi-auth-helper.mjs",
	"pi-package-helper.mjs",
	"pi-resource-helper.mjs",
	"pi-session-helper.mjs",
	"pi-session-rpc-helper.mjs",
	"pi-share-helper.mjs",
	"pi-trust-helper.mjs",
]) {
	if (!runtimeHelperNames.includes(requiredHelper)) throw new Error(`Missing packaged runtime helper: ${requiredHelper}`);
}

await rm(outputRoot, { force: true, recursive: true });
await mkdir(path.join(outputRoot, "extensions"), { recursive: true });
await mkdir(path.join(outputRoot, "mcp"), { recursive: true });
await mkdir(path.join(outputRoot, "skills"), { recursive: true });
await mkdir(path.join(outputRoot, "dependencies"), { recursive: true });

const common = {
	absWorkingDir: repositoryRoot,
	bundle: true,
	format: "esm",
	legalComments: "none",
	ignoreAnnotations: true,
	minify: true,
	platform: "node",
	target: "node22.19",
};

await Promise.all([
	build({
		...common,
		entryPoints: [path.join(repositoryRoot, "packages", "codepiddy-review-extension", "index.ts")],
		outfile: path.join(outputRoot, "extensions", "review.js"),
	}),
	build({
		...common,
		entryPoints: [path.join(repositoryRoot, "packages", "codepiddy-retry-extension", "index.ts")],
		outfile: path.join(outputRoot, "extensions", "retry.js"),
	}),
	build({
		...common,
		entryPoints: [path.join(repositoryRoot, "packages", "codepiddy-cache-warming-extension", "index.ts")],
		outfile: path.join(outputRoot, "extensions", "cache-warming.js"),
	}),
	build({
		...common,
		entryPoints: [path.join(repositoryRoot, "packages", "codepiddy-model-catalog-extension", "index.ts")],
		outfile: path.join(outputRoot, "extensions", "model-catalog.js"),
	}),
]);

await Promise.all([
	...runtimeHelperNames.map((helperName) =>
		cp(path.join(desktopScriptsRoot, helperName), path.join(outputRoot, "extensions", helperName)),
	),
	cp(
		path.join(runtimeRoot, "dist"),
		path.join(outputRoot, "coding-agent-package", "dist"),
		{ recursive: true },
	),
	cp(
		path.join(runtimeRoot, "package.json"),
		path.join(outputRoot, "coding-agent-package", "package.json"),
	),
	cp(
		path.join(runtimeRoot, "package-lock.json"),
		path.join(outputRoot, "coding-agent-package", "package-lock.json"),
	),
	cp(path.join(runtimeRoot, "node_modules"), path.join(outputRoot, "coding-agent-package", "node_modules"), {
		recursive: true,
	}),
	cp(path.join(repositoryRoot, "node_modules", "npm"), path.join(outputRoot, "npm"), { recursive: true }),
]);

console.log(`Prepared packaged runtime at ${outputRoot}`);

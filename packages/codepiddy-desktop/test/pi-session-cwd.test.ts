import { spawn, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

interface HelperResult {
	type: string;
	session?: { sessionId: string; path: string; cwd: string; cwdExists: boolean };
	error?: string;
}

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const sessionHelperPath = path.join(
	repositoryRoot,
	"packages",
	"codepiddy-desktop",
	"scripts",
	"pi-session-helper.mjs",
);
const rpcHelperPath = path.join(
	repositoryRoot,
	"packages",
	"codepiddy-desktop",
	"scripts",
	"pi-session-rpc-helper.mjs",
);
const packageDir = path.join(repositoryRoot, "packages", "coding-agent-runtime");
const tsxLoader = pathToFileURL(path.join(repositoryRoot, "node_modules", "tsx", "dist", "loader.mjs")).href;

function runSessionHelper(projectRoot: string, agentDir: string, args: string[]): HelperResult {
	const result = spawnSync(
		process.execPath,
		[sessionHelperPath, "--package-dir", packageDir, "--agent-dir", agentDir, "--project-root", projectRoot, ...args],
		{
			encoding: "utf8",
			env: { ...process.env, PI_CODING_AGENT_DIR: agentDir, PI_PACKAGE_DIR: packageDir },
			windowsHide: true,
		},
	);
	if (result.status !== 0) throw new Error(result.stderr || result.stdout || "Pi Session helper failed");
	const messages = result.stdout
		.split(/\r?\n/)
		.filter(Boolean)
		.map((line) => JSON.parse(line) as HelperResult);
	const message = messages.find((candidate) => candidate.type !== "error");
	if (!message) throw new Error("Pi Session helper returned no result");
	return message;
}

async function continueWithMissingCwd(
	projectRoot: string,
	agentDir: string,
	sessionPath: string,
): Promise<Record<string, unknown>> {
	const child = spawn(
		process.execPath,
		[
			"--import",
			tsxLoader,
			rpcHelperPath,
			"--package-dir",
			packageDir,
			"--agent-dir",
			agentDir,
			"--cwd",
			projectRoot,
			"--session-path",
			sessionPath,
		],
		{
			cwd: projectRoot,
			env: { ...process.env, PI_CODING_AGENT_DIR: agentDir, PI_PACKAGE_DIR: packageDir },
			stdio: ["pipe", "pipe", "pipe"],
			windowsHide: true,
		},
	);
	let stdout = "";
	let stderr = "";
	child.stderr.on("data", (chunk: Buffer) => {
		stderr = `${stderr}${chunk.toString("utf8")}`.slice(-16 * 1024);
	});
	try {
		return await new Promise<Record<string, unknown>>((resolve, reject) => {
			const timeout = setTimeout(() => reject(new Error(`RPC helper timed out. ${stderr}`)), 30_000);
			const finish = (value: Record<string, unknown>): void => {
				clearTimeout(timeout);
				resolve(value);
			};
			child.once("error", (error) => {
				clearTimeout(timeout);
				reject(error);
			});
			child.once("exit", (code) => {
				if (code !== null && code !== 0) {
					clearTimeout(timeout);
					reject(new Error(`RPC helper exited with ${code}. ${stderr}`));
				}
			});
			child.stdout.on("data", (chunk: Buffer) => {
				stdout += chunk.toString("utf8");
				let newline = stdout.indexOf("\n");
				while (newline !== -1) {
					const line = stdout.slice(0, newline).trim();
					stdout = stdout.slice(newline + 1);
					if (line) {
						const message = JSON.parse(line) as Record<string, unknown>;
						if (message.type === "response" && message.command === "get_state") {
							const data = message.data;
							if (typeof data === "object" && data !== null && !Array.isArray(data))
								finish(data as Record<string, unknown>);
						}
					}
					newline = stdout.indexOf("\n");
				}
			});
			child.stdin.write(`${JSON.stringify({ type: "get_state", id: "test-state" })}\n`);
		});
	} finally {
		if (child.exitCode === null) {
			const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
			child.kill();
			await Promise.race([exited, new Promise<void>((resolve) => setTimeout(resolve, 2_000))]);
		}
	}
}

describe("Pi Session missing cwd", () => {
	let temporaryRoot: string;
	let projectRoot: string;
	let agentDir: string;

	beforeEach(async () => {
		temporaryRoot = await mkdtemp(path.join(tmpdir(), "codepiddy-session-cwd-"));
		projectRoot = path.join(temporaryRoot, "current-project");
		agentDir = path.join(temporaryRoot, "agent");
		await Promise.all([mkdir(projectRoot, { recursive: true }), mkdir(agentDir, { recursive: true })]);
	});

	afterEach(async () => {
		await rm(temporaryRoot, { recursive: true, force: true });
	});

	it("forks into the current project with a new session id", async () => {
		const created = runSessionHelper(projectRoot, agentDir, ["--action", "create"]).session;
		if (!created) throw new Error("Create did not return a session");
		expect(created.cwdExists).toBe(true);
		const lines = (await readFile(created.path, "utf8")).split(/\r?\n/);
		const header = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
		await writeFile(
			created.path,
			`${JSON.stringify({ ...header, cwd: path.join(temporaryRoot, "deleted-project") })}\n${lines.slice(1).join("\n")}`,
			"utf8",
		);

		const forked = runSessionHelper(projectRoot, agentDir, [
			"--action",
			"fork",
			"--session-path",
			created.path,
		]).session;
		expect(forked?.path).not.toBe(created.path);
		expect(forked?.sessionId).not.toBe(created.sessionId);
		expect(forked?.cwd).toBe(projectRoot);
		const forkedHeader = JSON.parse((await readFile(forked?.path ?? "", "utf8")).split(/\r?\n/, 1)[0] ?? "{}");
		expect(forkedHeader.parentSession).toBe(created.path);
	});

	it("continues the original session file with a cwd override", async () => {
		const created = runSessionHelper(projectRoot, agentDir, ["--action", "create"]).session;
		if (!created) throw new Error("Create did not return a session");
		const lines = (await readFile(created.path, "utf8")).split(/\r?\n/);
		const header = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
		const missingCwd = path.join(temporaryRoot, "deleted-project");
		await writeFile(
			created.path,
			`${JSON.stringify({ ...header, cwd: missingCwd })}\n${lines.slice(1).join("\n")}`,
			"utf8",
		);

		const state = await continueWithMissingCwd(projectRoot, agentDir, created.path);
		expect(state.sessionFile).toBe(created.path);
		expect(state.sessionId).toBe(created.sessionId);
	}, 20_000);
});

import { spawnSync } from "node:child_process";
import { access, copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

interface HelperResult {
	type: string;
	session?: { sessionId: string; path: string };
	sessions?: Array<{ sessionId: string }>;
}

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const helperPath = path.join(repositoryRoot, "packages", "codepiddy-desktop", "scripts", "pi-session-helper.mjs");
const packageDir = path.join(repositoryRoot, "packages", "coding-agent-runtime");

function runHelper(projectRoot: string, agentDir: string, args: string[]): HelperResult {
	const result = spawnSync(
		process.execPath,
		[helperPath, "--package-dir", packageDir, "--agent-dir", agentDir, "--project-root", projectRoot, ...args],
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

describe("Pi Session deletion", () => {
	it("deletes native and legacy copies so migration cannot restore the session", async () => {
		const temporaryRoot = await mkdtemp(path.join(tmpdir(), "codepiddy-session-delete-"));
		const projectRoot = path.join(temporaryRoot, "project");
		const agentDir = path.join(temporaryRoot, "agent");
		const legacyDir = path.join(temporaryRoot, "legacy");
		try {
			await Promise.all([mkdir(projectRoot), mkdir(legacyDir)]);
			const created = runHelper(projectRoot, agentDir, ["--action", "create"]);
			const session = created.session;
			if (!session) throw new Error("Create did not return a session");
			const legacyPath = path.join(legacyDir, path.basename(session.path));
			await copyFile(session.path, legacyPath);

			const deleted = runHelper(projectRoot, agentDir, [
				"--action",
				"delete",
				"--session-path",
				session.path.toUpperCase(),
				"--source-dir",
				legacyDir,
			]);
			expect(deleted.type).toBe("deleted");
			expect(deleted.sessions?.some((candidate) => candidate.sessionId === session.sessionId)).toBe(false);
			await expect(access(session.path)).rejects.toMatchObject({ code: "ENOENT" });
			await expect(access(legacyPath)).rejects.toMatchObject({ code: "ENOENT" });

			runHelper(projectRoot, agentDir, ["--action", "migrate", "--source-dir", legacyDir]);
			const listed = runHelper(projectRoot, agentDir, ["--action", "list"]);
			expect(listed.sessions?.some((candidate) => candidate.sessionId === session.sessionId)).toBe(false);
		} finally {
			await rm(temporaryRoot, { recursive: true, force: true });
		}
	});
});

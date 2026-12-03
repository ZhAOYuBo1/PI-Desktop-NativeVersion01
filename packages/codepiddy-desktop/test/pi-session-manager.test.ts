import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PiSessionManager } from "../src/main/pi-sessions.ts";

describe("Pi Session manager diagnostics", () => {
	let temporaryRoot: string;

	beforeEach(async () => {
		temporaryRoot = await mkdtemp(path.join(tmpdir(), "codepiddy-session-manager-"));
	});

	afterEach(async () => {
		await rm(temporaryRoot, { recursive: true, force: true });
	});

	it("surfaces helper stderr when the helper produces no JSON", async () => {
		const manager = new PiSessionManager({
			helperPath: path.join(temporaryRoot, "missing-helper.mjs"),
			nodeExecutable: process.execPath,
			packageDir: temporaryRoot,
			agentDir: temporaryRoot,
			legacySessionDirectories: async () => [],
			switchCurrentSession: async () => {},
			decorateSessions: async (_projectRoot, sessions) => sessions,
			beforeDeleteSession: async () => {},
		});

		await expect(manager.listSessions({ projectRoot: temporaryRoot })).rejects.toThrow(
			/Pi Session helper returned no JSON:[\s\S]*(Cannot find module|MODULE_NOT_FOUND)/,
		);
	});
});

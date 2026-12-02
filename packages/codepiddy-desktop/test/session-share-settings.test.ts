import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
	safeStorage: {
		isEncryptionAvailable: () => false,
		decryptString: () => "",
		encryptString: () => Buffer.from(""),
	},
}));

import { AppSettingsStore } from "../src/main/settings-store.ts";

describe("session share destination", () => {
	let agentDirectory: string;
	let userDataDirectory: string;

	beforeEach(async () => {
		agentDirectory = await mkdtemp(path.join(tmpdir(), "codepiddy-share-agent-"));
		userDataDirectory = await mkdtemp(path.join(tmpdir(), "codepiddy-share-userdata-"));
		process.env.PI_CODING_AGENT_DIR = agentDirectory;
	});

	afterEach(async () => {
		delete process.env.PI_CODING_AGENT_DIR;
		await rm(agentDirectory, { recursive: true, force: true });
		await rm(userDataDirectory, { recursive: true, force: true });
	});

	it("defaults to auto", async () => {
		const store = new AppSettingsStore(userDataDirectory);
		expect(await store.getSessionShareDestination()).toBe("auto");
	});

	it("merges into Pi settings.json and preserves unrelated fields", async () => {
		const settingsPath = path.join(agentDirectory, "settings.json");
		await writeFile(
			settingsPath,
			JSON.stringify({ theme: "light", sessionShareDestination: "auto", notices: { cacheMisses: true } }),
			"utf8",
		);
		const store = new AppSettingsStore(userDataDirectory);

		await store.setSessionShareDestination("radius");

		expect(JSON.parse(await readFile(settingsPath, "utf8"))).toEqual({
			theme: "light",
			sessionShareDestination: "radius",
			notices: { cacheMisses: true },
		});
	});

	it("rejects an unsupported destination", async () => {
		const store = new AppSettingsStore(userDataDirectory);
		await expect(store.setSessionShareDestination("ftp" as "auto")).rejects.toThrow("分享目标无效");
	});
});

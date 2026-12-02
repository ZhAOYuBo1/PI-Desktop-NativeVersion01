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

import { parseCacheWarmingSettings, parsePiNoticesSettings } from "../src/main/ipc-validation.ts";
import { AppSettingsStore } from "../src/main/settings-store.ts";

const DEFAULT_NOTICES = {
	cacheMisses: false,
	cacheWarming: false,
	compactionCosts: false,
	reasoningDrops: false,
};

describe("Pi cache warming and notices settings", () => {
	let agentDirectory: string;
	let userDataDirectory: string;

	beforeEach(async () => {
		agentDirectory = await mkdtemp(path.join(tmpdir(), "codepiddy-notices-agent-"));
		userDataDirectory = await mkdtemp(path.join(tmpdir(), "codepiddy-notices-userdata-"));
		process.env.PI_CODING_AGENT_DIR = agentDirectory;
	});

	afterEach(async () => {
		delete process.env.PI_CODING_AGENT_DIR;
		await rm(agentDirectory, { recursive: true, force: true });
		await rm(userDataDirectory, { recursive: true, force: true });
	});

	it("defaults cache warming to streaming and all notices off", async () => {
		const store = new AppSettingsStore(userDataDirectory);
		expect(await store.getCacheWarmingSettings()).toEqual({ mode: "streaming" });
		expect(await store.getPiNoticesSettings()).toEqual(DEFAULT_NOTICES);
	});

	it("writes cache warming mode without dropping unrelated settings or notices", async () => {
		const settingsPath = path.join(agentDirectory, "settings.json");
		await writeFile(settingsPath, JSON.stringify({ theme: "dark", notices: { reasoningDrops: true } }), "utf8");
		const store = new AppSettingsStore(userDataDirectory);

		await store.setCacheWarmingSettings({ mode: "off" });

		const written = JSON.parse(await readFile(settingsPath, "utf8")) as Record<string, unknown>;
		expect(written).toEqual({ theme: "dark", notices: { reasoningDrops: true }, cacheWarming: "off" });
	});

	it("migrates the legacy Boolean to all four notices when no new keys exist", async () => {
		await writeFile(
			path.join(agentDirectory, "settings.json"),
			JSON.stringify({ showCacheMissNotices: true }),
			"utf8",
		);
		const store = new AppSettingsStore(userDataDirectory);

		expect(await store.getPiNoticesSettings()).toEqual({
			cacheMisses: true,
			cacheWarming: true,
			compactionCosts: true,
			reasoningDrops: true,
		});
	});

	it("lets explicit notice keys override the legacy Boolean", async () => {
		await writeFile(
			path.join(agentDirectory, "settings.json"),
			JSON.stringify({
				showCacheMissNotices: true,
				notices: { cacheMisses: false, compactionCosts: false },
			}),
			"utf8",
		);
		const store = new AppSettingsStore(userDataDirectory);

		expect(await store.getPiNoticesSettings()).toEqual({
			cacheMisses: false,
			cacheWarming: true,
			compactionCosts: false,
			reasoningDrops: true,
		});
	});

	it("writes all new notice keys, preserves unknown notices, and removes the legacy field", async () => {
		const settingsPath = path.join(agentDirectory, "settings.json");
		await writeFile(
			settingsPath,
			JSON.stringify({
				theme: "dark",
				showCacheMissNotices: true,
				notices: { futureNotice: true },
			}),
			"utf8",
		);
		const store = new AppSettingsStore(userDataDirectory);

		await store.setPiNoticesSettings({
			cacheMisses: false,
			cacheWarming: true,
			compactionCosts: false,
			reasoningDrops: true,
		});

		const written = JSON.parse(await readFile(settingsPath, "utf8")) as Record<string, unknown>;
		expect(written).toEqual({
			theme: "dark",
			notices: {
				futureNotice: true,
				cacheMisses: false,
				cacheWarming: true,
				compactionCosts: false,
				reasoningDrops: true,
			},
		});
	});

	it("rejects invalid IPC input", () => {
		expect(parseCacheWarmingSettings({ mode: "idle" })).toEqual({ mode: "idle" });
		expect(() => parseCacheWarmingSettings({ mode: "turbo" })).toThrow("缓存预热模式无效");
		expect(() =>
			parsePiNoticesSettings({
				cacheMisses: false,
				cacheWarming: true,
				compactionCosts: false,
				reasoningDrops: "false",
			}),
		).toThrow("布尔值");
	});
});

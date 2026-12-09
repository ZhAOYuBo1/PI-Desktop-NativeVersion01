import { describe, expect, it, vi } from "vitest";

const updater = vi.hoisted(() => {
	const handlers = new Map<string, (arg: never) => void>();
	return {
		handlers,
		autoDownload: true,
		autoInstallOnAppQuit: true,
		allowDowngrade: true,
		allowPrerelease: true,
		on: (event: string, handler: (arg: never) => void) => {
			handlers.set(event, handler);
		},
		emit: (event: string, arg: never) => {
			handlers.get(event)?.(arg);
		},
		checkForUpdates: vi.fn(async () => null),
		downloadUpdate: vi.fn(async () => []),
		quitAndInstall: vi.fn(),
	};
});

vi.mock("electron-updater", () => ({ autoUpdater: updater }));
vi.mock("electron", () => ({
	app: { isPackaged: false, getVersion: () => "0.3.4" },
}));

import {
	AppUpdaterManager,
	appUpdateReleaseUrl,
	compareVersions,
	isPortableExecutableEnv,
} from "../src/main/app-updater.ts";

describe("app updater", () => {
	it("detects portable builds from the launcher env vars", () => {
		expect(isPortableExecutableEnv({ PORTABLE_EXECUTABLE_FILE: "C:\\Apps\\CodePIddy.exe" })).toBe(true);
		expect(isPortableExecutableEnv({})).toBe(false);
		expect(isPortableExecutableEnv({ PORTABLE_EXECUTABLE_FILE: "" })).toBe(false);
	});

	it("builds the GitHub release URL for a version", () => {
		expect(appUpdateReleaseUrl("0.3.5")).toBe(
			"https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/tag/v0.3.5",
		);
	});

	it("does not check for updates in unpackaged dev mode", async () => {
		updater.checkForUpdates.mockClear();
		const manager = new AppUpdaterManager(
			{ send: () => {} },
			{ packaged: false, portable: false, currentVersion: "0.3.4" },
		);
		const state = await manager.checkForUpdates();
		expect(state.status).toBe("unsupported");
		expect(updater.checkForUpdates).not.toHaveBeenCalled();
	});

	it("installed build: available -> downloading -> downloaded -> quitAndInstall", async () => {
		const sent: string[] = [];
		const manager = new AppUpdaterManager(
			{ send: (state) => sent.push(state.status) },
			{ packaged: true, portable: false, currentVersion: "0.3.4" },
		);
		expect(manager.getState()).toMatchObject({ status: "idle", canInstall: true, portable: false });
		expect(updater.autoDownload).toBe(false);
		expect(updater.autoInstallOnAppQuit).toBe(false);

		updater.emit("update-available", { version: "0.3.5" } as never);
		expect(manager.getState()).toMatchObject({
			status: "available",
			latestVersion: "0.3.5",
			releaseUrl: "https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/tag/v0.3.5",
		});

		const downloadPromise = manager.downloadUpdate();
		updater.emit("download-progress", { percent: 42.4 } as never);
		expect(manager.getState()).toMatchObject({ status: "downloading", percent: 42 });
		await downloadPromise;
		updater.emit("update-downloaded", { version: "0.3.5" } as never);
		expect(manager.getState()).toMatchObject({ status: "downloaded", latestVersion: "0.3.5", percent: 100 });

		updater.quitAndInstall.mockClear();
		manager.quitAndInstall();
		expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
		expect(sent).toContain("downloaded");
	});

	it("portable build: available only points at the release page, never installs", async () => {
		updater.downloadUpdate.mockClear();
		updater.quitAndInstall.mockClear();
		const manager = new AppUpdaterManager(
			{ send: () => {} },
			{ packaged: true, portable: true, currentVersion: "0.3.4" },
		);
		expect(manager.getState()).toMatchObject({ status: "idle", canInstall: false, portable: true });
		updater.emit("update-available", { version: "0.3.5" } as never);
		expect(manager.getState().status).toBe("available");
		await manager.downloadUpdate();
		manager.quitAndInstall();
		expect(updater.downloadUpdate).not.toHaveBeenCalled();
		expect(updater.quitAndInstall).not.toHaveBeenCalled();
	});

	it("error event surfaces the message but does not clobber a downloaded update", () => {
		const manager = new AppUpdaterManager(
			{ send: () => {} },
			{ packaged: true, portable: false, currentVersion: "0.3.4" },
		);
		updater.emit("error", new Error("network down") as never);
		expect(manager.getState()).toMatchObject({ status: "error", message: "network down" });
		updater.emit("update-downloaded", { version: "0.3.5" } as never);
		updater.emit("error", new Error("late failure") as never);
		expect(manager.getState().status).toBe("downloaded");
	});
	it("compares x.y.z versions numerically", () => {
		expect(compareVersions("0.3.5", "0.3.4")).toBeGreaterThan(0);
		expect(compareVersions("v0.3.4", "0.3.4")).toBe(0);
		expect(compareVersions("0.4.0", "0.3.9")).toBeGreaterThan(0);
		expect(compareVersions("0.3.3", "0.3.4")).toBeLessThan(0);
		expect(compareVersions("1.0", "1.0.0")).toBe(0);
	});

	it("portable check uses the GitHub releases API and reports available", async () => {
		updater.checkForUpdates.mockClear();
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => ({ ok: true, json: async () => ({ tag_name: "v0.3.5" }) })),
		);
		try {
			const manager = new AppUpdaterManager(
				{ send: () => {} },
				{ packaged: true, portable: true, currentVersion: "0.3.4" },
			);
			const state = await manager.checkForUpdates();
			expect(state).toMatchObject({
				status: "available",
				latestVersion: "0.3.5",
				releaseUrl: "https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/tag/v0.3.5",
				canInstall: false,
			});
			expect(updater.checkForUpdates).not.toHaveBeenCalled();
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it("portable check reports not-available when the latest tag is not newer", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => ({ ok: true, json: async () => ({ tag_name: "v0.3.4" }) })),
		);
		try {
			const manager = new AppUpdaterManager(
				{ send: () => {} },
				{ packaged: true, portable: true, currentVersion: "0.3.4" },
			);
			const state = await manager.checkForUpdates();
			expect(state).toMatchObject({ status: "not-available", latestVersion: "0.3.4" });
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it("portable check surfaces API failures as error state", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new Error("offline");
			}),
		);
		try {
			const manager = new AppUpdaterManager(
				{ send: () => {} },
				{ packaged: true, portable: true, currentVersion: "0.3.4" },
			);
			const state = await manager.checkForUpdates();
			expect(state).toMatchObject({ status: "error", message: "offline" });
		} finally {
			vi.unstubAllGlobals();
		}
	});
});

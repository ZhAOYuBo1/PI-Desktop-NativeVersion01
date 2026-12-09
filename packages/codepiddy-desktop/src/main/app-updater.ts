import type { AppUpdateState } from "@codepiddy/shared";
import { app } from "electron";
import { autoUpdater } from "electron-updater";

export const APP_UPDATE_RELEASES_URL = "https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases";

/** The electron-builder portable launcher sets these for the app process. */
export function isPortableExecutableEnv(env: NodeJS.ProcessEnv = process.env): boolean {
	return typeof env.PORTABLE_EXECUTABLE_FILE === "string" && env.PORTABLE_EXECUTABLE_FILE.length > 0;
}

export function appUpdateReleaseUrl(version: string): string {
	return `${APP_UPDATE_RELEASES_URL}/tag/v${version}`;
}

export interface AppUpdaterHost {
	send(state: AppUpdateState): void;
}

export interface AppUpdaterOptions {
	currentVersion?: string;
	packaged?: boolean;
	portable?: boolean;
}

/**
 * GitHub Releases backed updates via electron-updater.
 *
 * Installed (NSIS) builds check the latest release's `latest.yml`, download the
 * new installer on user request, and quitAndInstall on confirmation. Portable
 * builds cannot replace themselves, so they only surface the release page.
 * Unsigned Windows builds are supported: with no publisherName in
 * app-update.yml, NsisUpdater skips Authenticode verification.
 */
export class AppUpdaterManager {
	private readonly host: AppUpdaterHost;
	private readonly packaged: boolean;
	private readonly portable: boolean;
	private state: AppUpdateState;
	private checkPromise: Promise<AppUpdateState> | null = null;
	private downloadPromise: Promise<AppUpdateState> | null = null;

	constructor(host: AppUpdaterHost, options: AppUpdaterOptions = {}) {
		this.host = host;
		this.packaged = options.packaged ?? app.isPackaged;
		this.portable = options.portable ?? isPortableExecutableEnv();
		this.state = {
			status: this.packaged ? "idle" : "unsupported",
			currentVersion: options.currentVersion ?? app.getVersion(),
			portable: this.portable,
			canInstall: this.packaged && !this.portable,
			...(this.packaged ? {} : { message: "开发模式不支持检查更新，请使用打包后的应用" }),
		};
		autoUpdater.autoDownload = false;
		autoUpdater.autoInstallOnAppQuit = false;
		autoUpdater.allowDowngrade = false;
		autoUpdater.allowPrerelease = false;
		autoUpdater.on("checking-for-update", () => {
			if (this.state.status !== "downloaded") this.setState({ status: "checking", message: undefined });
		});
		autoUpdater.on("update-not-available", () => {
			this.setState({
				status: "not-available",
				latestVersion: this.state.currentVersion,
				message: undefined,
				percent: undefined,
			});
		});
		autoUpdater.on("update-available", (info) => {
			this.setState({
				status: "available",
				latestVersion: info.version,
				releaseUrl: appUpdateReleaseUrl(info.version),
				message: undefined,
				percent: undefined,
			});
		});
		autoUpdater.on("download-progress", (progress) => {
			this.setState({ status: "downloading", percent: Math.max(0, Math.min(100, Math.round(progress.percent))) });
		});
		autoUpdater.on("update-downloaded", (event) => {
			this.setState({ status: "downloaded", latestVersion: event.version, percent: 100, message: undefined });
		});
		autoUpdater.on("error", (error) => {
			if (this.state.status === "downloaded") return;
			this.setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
		});
	}

	getState(): AppUpdateState {
		return { ...this.state };
	}

	async checkForUpdates(): Promise<AppUpdateState> {
		if (!this.packaged) return this.getState();
		if (this.state.status === "downloaded" || this.state.status === "downloading") return this.getState();
		if (this.checkPromise) return this.checkPromise;
		this.checkPromise = (async (): Promise<AppUpdateState> => {
			this.setState({ status: "checking", message: undefined });
			try {
				await autoUpdater.checkForUpdates();
			} catch (caught) {
				this.setState({
					status: "error",
					message: caught instanceof Error ? caught.message : "检查更新失败",
				});
			} finally {
				this.checkPromise = null;
			}
			return this.getState();
		})();
		return this.checkPromise;
	}

	async downloadUpdate(): Promise<AppUpdateState> {
		if (!this.packaged || this.portable || this.state.status === "downloaded") return this.getState();
		if (this.downloadPromise) return this.downloadPromise;
		this.downloadPromise = (async (): Promise<AppUpdateState> => {
			this.setState({ status: "downloading", percent: 0, message: undefined });
			try {
				await autoUpdater.downloadUpdate();
			} catch (caught) {
				this.setState({
					status: "error",
					message: caught instanceof Error ? caught.message : "下载更新失败",
				});
			} finally {
				this.downloadPromise = null;
			}
			return this.getState();
		})();
		return this.downloadPromise;
	}

	quitAndInstall(): void {
		if (!this.packaged || this.portable || this.state.status !== "downloaded") return;
		autoUpdater.quitAndInstall();
	}

	private setState(patch: Partial<AppUpdateState>): void {
		this.state = { ...this.state, ...patch };
		this.host.send(this.getState());
	}
}

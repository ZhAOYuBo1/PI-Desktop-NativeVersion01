import type {
	AgentInstanceLocator,
	AppUpdateState,
	DiagnosticsExportResult,
	DiagnosticsInfo,
	RuntimeStats,
} from "@codepiddy/shared";
import { Download, FileArchive, LoaderCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ModalShell } from "./modal-shell.tsx";
import { SettingsCheckbox } from "./settings-checkbox.tsx";
import { showSettingsToast } from "./settings-toast-store.ts";

const DEMO_INFO: DiagnosticsInfo = {
	codepiddyVersion: "0.1.0",
	piRuntime: {
		bundledVersion: "1.1.0",
		runningVersion: "1.1.0",
		managedBy: "developer",
	},
	platform: "win32",
	architecture: "x64",
	electronVersion: "44.3.0",
	nodeVersion: "22.19.0",
	osRelease: "10.0.26100",
	osVersion: "Windows 11",
	debugLogPath: "C:\\Users\\demo\\.pi\\agent\\pi-debug.log",
	mcpLogPath: "C:\\Users\\demo\\.pi\\agent\\mcp.log",
};

export interface LocalRuntimeStats {
	retainedAgents: number;
	transcriptAgents: number;
	transcriptItems: number;
	transcriptBytesApprox: number;
	imageCacheEntries: number;
}

const DEMO_RUNTIME_STATS: RuntimeStats = {
	piProcessCount: 1,
	currentProcessCount: 1,
	mainHeapUsedBytes: 48 * 1024 * 1024,
	mainRssBytes: 96 * 1024 * 1024,
};

function readRendererHeap(): { used: number; total: number } | null {
	const memory = (
		performance as Performance & {
			memory?: { usedJSHeapSize: number; totalJSHeapSize: number };
		}
	).memory;
	if (!memory) return null;
	return { used: memory.usedJSHeapSize, total: memory.totalJSHeapSize };
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function appUpdateStatusText(state: AppUpdateState): string {
	switch (state.status) {
		case "checking":
			return "正在检查更新…";
		case "not-available":
			return `已是最新版本 v${state.currentVersion}`;
		case "available":
			return state.portable
				? `发现新版本 v${state.latestVersion}（便携版请下载新版后替换）`
				: `发现新版本 v${state.latestVersion}`;
		case "downloading":
			return `正在下载更新… ${state.percent ?? 0}%`;
		case "downloaded":
			return `新版本 v${state.latestVersion} 已下载，重启后完成更新`;
		case "error":
			return state.message ?? "检查更新失败";
		case "unsupported":
			return state.message ?? "当前模式不支持检查更新";
		default:
			return "尚未检查更新";
	}
}

export function DiagnosticsSettings({
	projectRoot,
	activeAgent,
	uiError,
	collectLocalStats,
}: {
	projectRoot: string | null;
	activeAgent: AgentInstanceLocator | null;
	uiError: string | null;
	collectLocalStats?: () => LocalRuntimeStats;
}) {
	const [info, setInfo] = useState<DiagnosticsInfo | null>(null);
	const [loading, setLoading] = useState(false);
	const [includeSession, setIncludeSession] = useState(false);
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [runtimeStats, setRuntimeStats] = useState<RuntimeStats | null>(null);
	const [appUpdate, setAppUpdate] = useState<AppUpdateState | null>(null);
	const [localStats, setLocalStats] = useState<LocalRuntimeStats | null>(null);
	const [rendererHeap, setRendererHeap] = useState<{ used: number; total: number } | null>(null);
	const collectLocalStatsRef = useRef(collectLocalStats);
	useEffect(() => {
		collectLocalStatsRef.current = collectLocalStats;
	}, [collectLocalStats]);

	const loadInfo = useCallback(async (): Promise<void> => {
		setLoading(true);
		try {
			if ("codepiddy" in window) {
				const [nextInfo, nextStats, nextUpdate] = await Promise.all([
					window.codepiddy.getDiagnosticsInfo(),
					window.codepiddy.getRuntimeStats(),
					window.codepiddy.getAppUpdateState().catch(() => null),
				]);
				setInfo(nextInfo);
				setRuntimeStats(nextStats);
				if (nextUpdate) setAppUpdate(nextUpdate);
			} else {
				setInfo(DEMO_INFO);
				setRuntimeStats(DEMO_RUNTIME_STATS);
				setAppUpdate({
					status: "unsupported",
					currentVersion: DEMO_INFO.codepiddyVersion,
					portable: false,
					canInstall: false,
					message: "演示模式不支持检查更新",
				});
			}
			setLocalStats(collectLocalStatsRef.current?.() ?? null);
			setRendererHeap(readRendererHeap());
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "读取诊断信息失败", "error");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void loadInfo();
	}, [loadInfo]);

	useEffect(() => {
		if (!("codepiddy" in window)) return;
		const unsubscribe = window.codepiddy.onAppUpdateState(setAppUpdate);
		return typeof unsubscribe === "function" ? unsubscribe : undefined;
	}, []);

	async function checkAppUpdates(): Promise<void> {
		if (!("codepiddy" in window)) return;
		try {
			setAppUpdate(await window.codepiddy.checkForAppUpdates());
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "检查更新失败", "error");
		}
	}

	async function downloadAppUpdate(): Promise<void> {
		if (!("codepiddy" in window)) return;
		try {
			setAppUpdate(await window.codepiddy.downloadAppUpdate());
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "下载更新失败", "error");
		}
	}

	async function installAppUpdate(): Promise<void> {
		if (!("codepiddy" in window)) return;
		await window.codepiddy.quitAndInstallAppUpdate();
	}

	async function openAppUpdateReleasePage(): Promise<void> {
		const url = appUpdate?.releaseUrl;
		if (!url || !("codepiddy" in window)) return;
		await window.codepiddy.openExternalUrl(url);
	}

	useEffect(() => {
		if (!activeAgent) setIncludeSession(false);
	}, [activeAgent]);

	async function exportPackage(): Promise<void> {
		if (exporting) return;
		setExporting(true);
		try {
			if (!("codepiddy" in window)) {
				await new Promise((resolve) => setTimeout(resolve, 450));
				const result: DiagnosticsExportResult = {
					filePath: "C:\\Users\\demo\\Downloads\\codepiddy-diagnostics-demo.zip",
					createdAt: new Date().toISOString(),
					sizeBytes: 184_320,
					includedSession: includeSession,
				};
				setConfirmOpen(false);
				showSettingsToast("诊断包已导出", "success", {
					detail: `${formatBytes(result.sizeBytes)} · ${result.includedSession ? "包含脱敏会话" : "不包含会话"}`,
					path: result.filePath,
				});
				return;
			}
			const next = await window.codepiddy.exportDiagnostics({
				includeSession,
				...(activeAgent ? { agent: activeAgent } : {}),
				...(projectRoot ? { projectRoot } : {}),
				...(uiError ? { uiError } : {}),
			});
			setConfirmOpen(false);
			if (!next) return;
			showSettingsToast("诊断包已导出", "success", {
				detail: `${formatBytes(next.sizeBytes)} · ${next.includedSession ? "包含脱敏会话" : "不包含会话"}`,
				path: next.filePath,
			});
		} catch (caught) {
			const message = caught instanceof Error ? caught.message : "导出诊断包失败";
			showSettingsToast(message, "error");
		} finally {
			setExporting(false);
		}
	}

	const piRuntime = info?.piRuntime ?? null;

	return (
		<section className="settings-card diagnostics-settings-card">
			<div className="settings-card-heading">
				<div>
					<h2>诊断</h2>
				</div>
				<button className="secondary-button" type="button" disabled={loading} onClick={() => void loadInfo()}>
					<RefreshCw size={13} strokeWidth={2} /> {loading ? "刷新中…" : "刷新状态"}
				</button>
			</div>

			{info ? (
				<div className="diagnostics-version-grid">
					<div>
						<span>CodePIddy</span>
						<strong>v{info.codepiddyVersion}</strong>
					</div>
					<div>
						<span>Pi 运行时</span>
						<strong>v{piRuntime?.runningVersion ?? "unknown"}</strong>
					</div>
					<div>
						<span>Electron</span>
						<strong>{info.electronVersion ? `v${info.electronVersion}` : "—"}</strong>
					</div>
					<div>
						<span>Node</span>
						<strong>v{info.nodeVersion}</strong>
					</div>
					<div>
						<span>系统</span>
						<strong>{info.osVersion || info.platform}</strong>
					</div>
					<div>
						<span>架构</span>
						<strong>{info.architecture}</strong>
					</div>
				</div>
			) : null}

			{appUpdate ? (
				<div className="diagnostics-update-row">
					<div className="diagnostics-update-text">
						<strong>应用更新</strong>
						<small>{appUpdateStatusText(appUpdate)}</small>
					</div>
					{appUpdate.status === "checking" || appUpdate.status === "downloading" ? (
						<button className="secondary-button" type="button" disabled>
							<LoaderCircle className="diagnostics-spinner" size={13} strokeWidth={2} />
							{appUpdate.status === "checking" ? "检查中…" : `下载中 ${appUpdate.percent ?? 0}%`}
						</button>
					) : appUpdate.status === "downloaded" ? (
						<button className="primary-button" type="button" onClick={() => void installAppUpdate()}>
							重启并更新
						</button>
					) : appUpdate.status === "available" && appUpdate.canInstall ? (
						<button className="primary-button" type="button" onClick={() => void downloadAppUpdate()}>
							<Download size={13} strokeWidth={2} /> 下载更新
						</button>
					) : appUpdate.status === "available" && appUpdate.releaseUrl ? (
						<button className="secondary-button" type="button" onClick={() => void openAppUpdateReleasePage()}>
							<Download size={13} strokeWidth={2} /> 打开下载页面
						</button>
					) : appUpdate.status === "unsupported" ? null : (
						<button className="secondary-button" type="button" onClick={() => void checkAppUpdates()}>
							<RefreshCw size={13} strokeWidth={2} /> 检查更新
						</button>
					)}
				</div>
			) : null}

			{runtimeStats ? (
				<div className="diagnostics-version-grid">
					<div>
						<span>Pi 进程</span>
						<strong>
							{runtimeStats.piProcessCount} <small>(当前 {runtimeStats.currentProcessCount})</small>
						</strong>
					</div>
					<div>
						<span>主进程堆 / RSS</span>
						<strong>
							{formatBytes(runtimeStats.mainHeapUsedBytes)} / {formatBytes(runtimeStats.mainRssBytes)}
						</strong>
					</div>
					<div>
						<span>渲染器 JS 堆</span>
						<strong>
							{rendererHeap
								? `${formatBytes(rendererHeap.used)} / ${formatBytes(rendererHeap.total)}`
								: "不可用"}
						</strong>
					</div>
					<div>
						<span>保留转录</span>
						<strong>
							{localStats
								? `${localStats.transcriptAgents} 会话 · ${localStats.transcriptItems.toLocaleString()} 条 · 约 ${formatBytes(localStats.transcriptBytesApprox)}`
								: "—"}
						</strong>
					</div>
					<div>
						<span>图片缓存</span>
						<strong>{localStats ? `${localStats.imageCacheEntries} 张` : "—"}</strong>
					</div>
					<div>
						<span>常驻 panel</span>
						<strong>{localStats ? `${localStats.retainedAgents}` : "—"}</strong>
					</div>
				</div>
			) : null}

			<div className="diagnostics-log-paths">
				<div>
					<span>Pi debug log</span>
					<code>{info?.debugLogPath ?? "读取中…"}</code>
				</div>
				<div>
					<span>MCP log</span>
					<code>{info?.mcpLogPath ?? "读取中…"}</code>
				</div>
			</div>

			<div className="diagnostics-session-option">
				<SettingsCheckbox
					className="diagnostics-session-checkbox-control"
					checked={includeSession}
					disabled={!activeAgent}
					labelClickable={false}
					onChange={setIncludeSession}
				>
					<strong>包含当前会话 JSONL</strong>
					<small>
						{activeAgent
							? "会移除常见凭据字段，但工具输出和自由文本仍可能包含敏感信息。"
							: "当前没有可用的 Agent 会话；仍可导出环境、状态和日志。"}
					</small>
				</SettingsCheckbox>
			</div>

			<div className="settings-actions">
				<button className="primary-button" type="button" disabled={loading} onClick={() => setConfirmOpen(true)}>
					<Download size={13} strokeWidth={2} /> 导出诊断包
				</button>
			</div>
			<small>诊断包只保存在本机，不会自动上传。</small>

			{confirmOpen ? (
				<ModalShell
					title="导出诊断包"
					description="ZIP 会保存在本机，CodePIddy 不会上传。导出后请在分享前自行检查内容。"
					onClose={() => setConfirmOpen(false)}
					closeDisabled={exporting}
					width="sm"
					className="diagnostics-export-modal"
					footer={
						<>
							<button type="button" disabled={exporting} onClick={() => setConfirmOpen(false)}>
								取消
							</button>
							<button
								className="primary-button"
								type="button"
								disabled={exporting}
								onClick={() => void exportPackage()}
							>
								{exporting ? <LoaderCircle className="diagnostics-spinner" size={14} strokeWidth={2} /> : null}
								{exporting ? "导出中…" : "选择位置并导出"}
							</button>
						</>
					}
				>
					<div className="diagnostics-privacy">
						<ShieldAlert size={16} strokeWidth={2} />
						<div>
							<strong>隐私确认</strong>
						</div>
					</div>
					<div className="diagnostics-export-summary">
						<FileArchive size={16} strokeWidth={2} />
						<div>
							<span>内容</span>
							<strong>{includeSession ? "环境、状态、日志、脱敏会话" : "环境、状态和日志"}</strong>
						</div>
					</div>
				</ModalShell>
			) : null}
		</section>
	);
}

import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
	appendFile,
	copyFile,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	realpath,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
	AgentRegistry,
	archiveWorkItem,
	copyWorkspaceEntry,
	createWorkItem,
	createWorkspaceEntry,
	deleteWorkItem,
	deleteWorkspaceEntry,
	listWorkspaceDir,
	openProject,
	PiRpcProcess,
	ProjectWriteLeaseManager,
	readWorkspaceFile,
	renameWorkItem,
	renameWorkspaceEntry,
	resolveWorkspaceEntryPath,
	restoreWorkItem,
	type StoredAgentInstance,
	searchProjectFiles,
	statWorkspaceFile,
	workspaceFileExists,
	writeWorkspaceFile,
} from "@codepiddy/core";
import type {
	AgentBuiltinCommandResult,
	AgentClientEvent,
	AgentCommandOption,
	AgentContextUsage,
	AgentInstanceLocator,
	AgentModelOption,
	AgentModelRefreshResult,
	AgentModelScope,
	AgentModelSelection,
	AgentRuntimeDiagnostic,
	AgentSessionNode,
	AgentSessionSnapshot,
	AgentSessionStats,
	AgentSessionSummary,
	AgentSessionSwitchResult,
	AgentSkillSummary,
	AgentToolExposure,
	AgentToolInventorySnapshot,
	ArchiveWorkItemInput,
	AuthMethodType,
	CacheWarmingDecisionSummary,
	CreateAgentInput,
	ExtensionUiResponseInput,
	ForkAgentSessionInput,
	ForkAgentSessionResult,
	InvokeAgentBuiltinCommandInput,
	ListProjectSessionsInput,
	LlamaCppActionEvent,
	McpActionInput,
	McpActionResult,
	McpRuntimeSnapshot,
	PendingExtensionUiRequest,
	PiPackageActionInput,
	PiPackageExtensionInput,
	PiRuntimeStatus,
	PiSessionActivity,
	PiSessionSummary,
	ProjectSessionSummary,
	ProjectSummary,
	ResetAgentInput,
	RuntimeStats,
	SendAgentPromptInput,
	SendAgentPromptResult,
	SetAgentModelInput,
	SetAgentModelScopeInput,
	SetAgentThinkingInput,
	ShareAgentSessionResult,
	ShareSettingsStatus,
	SpecialModelCatalogEntry,
	SpecialModelCatalogSnapshot,
	SwitchAgentSessionInput,
	SwitchPiSessionInput,
	TerminalClientEvent,
	TerminalSessionInfo,
} from "@codepiddy/shared";
import { isCompactionCancellationError } from "@codepiddy/shared";
import {
	app,
	BrowserWindow,
	ClipboardItem,
	clipboard,
	dialog,
	ipcMain,
	Menu,
	nativeImage,
	nativeTheme,
	screen,
	shell,
	webContents,
} from "electron";

nativeTheme.themeSource = "light";

import pty, { type IPty } from "node-pty";
import {
	appendPendingExtensionRequest,
	firstPendingExtensionRequest,
	removePendingExtensionRequest,
} from "../pending-extension-ui.ts";
import { AppUpdaterManager } from "./app-updater.ts";
import { type DiagnosticsAgentSnapshot, type DiagnosticsErrorEntry, DiagnosticsManager } from "./diagnostics.ts";
import { getGitHubCliStatus } from "./github-cli.ts";
import {
	assertPathInside,
	parseAgentLocator,
	parseAgentUiState,
	parseArchiveWorkItemInput,
	parseBoundedText,
	parseCacheWarmingSettings,
	parseClipboardFilePaths,
	parseClipboardImage,
	parseClipboardText,
	parseCodemodeSettings,
	parseContextCompactionSettings,
	parseCreateAgentInput,
	parseCreatePiSessionInput,
	parseCreateWorkItemInput,
	parseDeletePiSessionInput,
	parseDiagnosticsExportInput,
	parseExtensionUiResponseInput,
	parseExternalUrl,
	parseForkAgentSessionInput,
	parseInvokeAgentBuiltinCommandInput,
	parseListPiResourcesInput,
	parseListPiSessionsInput,
	parseListProjectSessionsInput,
	parseMcpActionInput,
	parseMcpProjectOverrideInput,
	parseMcpProjectOverrideLocator,
	parseMcpServerInput,
	parsePiNoticesSettings,
	parsePiPackageActionInput,
	parsePiPackageExtensionInput,
	parseProjectId,
	parseProjectRoot,
	parseProjectUiState,
	parsePromptTemplateFolderInput,
	parsePromptTemplateInput,
	parsePromptTemplateLocator,
	parseProviderInput,
	parseRenamePiSessionInput,
	parseRenameWorkItemInput,
	parseResetAgentInput,
	parseRetrySettings,
	parseRunLlamaCppActionInput,
	parseSaveLlamaCppConfigInput,
	parseSendAgentPromptInput,
	parseSetAgentModelInput,
	parseSetAgentModelScopeInput,
	parseSetAgentThinkingInput,
	parseSetPiModelScopeInput,
	parseSetProjectTrustInput,
	parseShellCommandPrefix,
	parseSwitchAgentSessionInput,
	parseSwitchPiSessionInput,
	parseTerminalId,
	parseTerminalStartInput,
	parseTerminalWriteInput,
	parseToolSettings,
	parseWorkspaceCopyEntryInput,
	parseWorkspaceCreateEntryInput,
	parseWorkspaceDeleteEntryInput,
	parseWorkspaceRenameEntryInput,
	parseWorkspaceRevealEntryInput,
	parseWorkspaceWriteFileInput,
	tryParseTerminalResizeInput,
} from "./ipc-validation.ts";
import { LlamaCppManager } from "./llama-cpp-manager.ts";
import { PiAuthManager } from "./pi-auth.ts";
import { compactSessionCommand, loadPiBuiltinCommands, mergePiCommands } from "./pi-builtin-commands.ts";
import { PiPackageManager } from "./pi-packages.ts";
import { PiResourceManager } from "./pi-resources.ts";
import { PiSessionManager } from "./pi-sessions.ts";
import { PiTrustManager } from "./pi-trust.ts";
import { PromptTemplateManager, parsePromptTemplate } from "./prompt-templates.ts";
import { RecentProjectStore } from "./recent-project-store.ts";
import { AppSettingsStore, resolvePiAgentDir } from "./settings-store.ts";
import { SingleFlightMap } from "./single-flight.ts";
import { resolveWindowMaterial } from "./window-material.ts";
import { readWindowsTerminalProfile, type TerminalCursorStyle } from "./windows-terminal.ts";

const channels = {
	abortAgent: "codepiddy:agent:abort",
	reconnectAgent: "codepiddy:agent:reconnect",
	compactAgent: "codepiddy:agent:compact",
	invokeAgentBuiltinCommand: "codepiddy:agent:command:invoke",
	cloneAgentSession: "codepiddy:agent:session:clone",
	getAgentSessionSnapshot: "codepiddy:agent:session:get",
	getAgentRuntimeDiagnostics: "codepiddy:agent:diagnostics:get",
	forkAgentSession: "codepiddy:agent:session:fork",
	shareAgentSession: "codepiddy:agent:session:share",
	listAgentSessions: "codepiddy:agent:session:list",
	newAgentSession: "codepiddy:agent:session:new",
	switchAgentSession: "codepiddy:agent:session:switch",
	deleteAgentSession: "codepiddy:agent:session:delete",
	importAgentSession: "codepiddy:agent:session:import",
	getAgentSessionStats: "codepiddy:agent:session:stats",
	listAuthProviders: "codepiddy:auth:providers",
	startAuthLogin: "codepiddy:auth:login:start",
	respondAuthPrompt: "codepiddy:auth:login:respond",
	cancelAuthLogin: "codepiddy:auth:login:cancel",
	logoutAuthProvider: "codepiddy:auth:logout",
	authEvent: "codepiddy:auth:event",
	resetAgent: "codepiddy:agent:reset",
	activateAgent: "codepiddy:agent:activate",
	agentEvent: "codepiddy:agent:event",
	getAppUpdateState: "codepiddy:app-update:get",
	checkAppUpdates: "codepiddy:app-update:check",
	downloadAppUpdate: "codepiddy:app-update:download",
	quitAndInstallAppUpdate: "codepiddy:app-update:install",
	appUpdateEvent: "codepiddy:app-update:event",
	clipboardWriteText: "codepiddy:clipboard:write-text",
	clipboardWriteImage: "codepiddy:clipboard:write-image",
	clipboardWriteFiles: "codepiddy:clipboard:write-files",
	archiveWorkItem: "codepiddy:work-item:archive",
	createAgent: "codepiddy:agent:create",
	createWorkItem: "codepiddy:work-item:create",
	renameWorkItem: "codepiddy:work-item:rename",
	deleteWorkItem: "codepiddy:work-item:delete",
	getAgentModelSelection: "codepiddy:agent:model:get",
	getAgentModelScope: "codepiddy:agent:model:scope:get",
	refreshAgentModelScope: "codepiddy:agent:model:scope:refresh",
	getAgentModelCatalog: "codepiddy:agent:model:catalog:get",
	getAgentToolInventory: "codepiddy:agent:tools:inventory:get",
	getAgentCommands: "codepiddy:agent:commands:get",
	listPiResources: "codepiddy:pi:resources:list",
	setPiModelScope: "codepiddy:pi:model-scope:set",
	listProjectSessions: "codepiddy:project:sessions:list",
	listPiSessions: "codepiddy:pi:sessions:list",
	createPiSession: "codepiddy:pi:sessions:create",
	renamePiSession: "codepiddy:pi:sessions:rename",
	deletePiSession: "codepiddy:pi:sessions:delete",
	switchPiSession: "codepiddy:pi:sessions:switch",
	ensureProjectAgent: "codepiddy:project:agent:ensure",
	getProjectWriteLeaseStatus: "codepiddy:write-lease:get",
	clearStaleProjectWriteLease: "codepiddy:write-lease:clear-stale",
	setAgentModel: "codepiddy:agent:model:set",
	setAgentModelScope: "codepiddy:agent:model:scope:set",
	setAgentThinking: "codepiddy:agent:thinking:set",
	getProjectTrustStatus: "codepiddy:project:trust:get",
	setProjectTrust: "codepiddy:project:trust:set",
	listRecentProjects: "codepiddy:project:recent:list",
	reorderRecentProjects: "codepiddy:project:recent:reorder",
	getStartupProject: "codepiddy:project:startup",
	closeProject: "codepiddy:project:close",
	openProject: "codepiddy:project:open",
	openRecentProject: "codepiddy:project:recent:open",
	forgetRecentProject: "codepiddy:project:recent:forget",
	openWorkItemFolder: "codepiddy:work-item:open-folder",
	getProjectUiState: "codepiddy:ui:project:get",
	saveProjectUiState: "codepiddy:ui:project:save",
	getAgentUiState: "codepiddy:ui:agent:get",
	saveAgentUiState: "codepiddy:ui:agent:save",
	refreshProject: "codepiddy:project:refresh",
	restoreWorkItem: "codepiddy:work-item:restore",
	respondToExtensionUi: "codepiddy:agent:extension-ui-response",
	getPendingExtensionUiRequest: "codepiddy:agent:extension-ui:get-pending",
	settingsListPromptTemplates: "codepiddy:settings:prompt-templates:list",
	settingsSavePromptTemplate: "codepiddy:settings:prompt-templates:save",
	settingsDeletePromptTemplate: "codepiddy:settings:prompt-templates:delete",
	settingsOpenPromptTemplateFolder: "codepiddy:settings:prompt-templates:open-folder",
	settingsOpenPiConfig: "codepiddy:settings:pi-config:open",
	settingsListSkills: "codepiddy:settings:skills:list",
	settingsOpenUserSkills: "codepiddy:settings:user-skills:open",
	settingsOpenProjectSkills: "codepiddy:settings:project-skills:open",
	settingsShareGet: "codepiddy:settings:share:get",
	settingsShareChooseGitHubCli: "codepiddy:settings:share:github-cli:choose",
	settingsShareSetGitHubCliPath: "codepiddy:settings:share:github-cli:set",
	settingsShareSetDestination: "codepiddy:settings:share:destination:set",
	openExternalUrl: "codepiddy:app:open-external-url",
	settingsSaveShell: "codepiddy:settings:shell:save",
	settingsSaveShellCommandPrefix: "codepiddy:settings:shell-command-prefix:save",
	settingsSaveCacheWarming: "codepiddy:settings:cache-warming:save",
	settingsSavePiNotices: "codepiddy:settings:notices:save",
	settingsSaveBlockImages: "codepiddy:settings:block-images:save",
	settingsSaveHideThinkingBlock: "codepiddy:settings:hide-thinking-block:save",
	settingsSaveRetry: "codepiddy:settings:retry:save",
	settingsSaveContextCompaction: "codepiddy:settings:context-compaction:save",
	settingsSaveCodemode: "codepiddy:settings:codemode:save",
	settingsSaveTools: "codepiddy:settings:tools:save",
	settingsListPiPackages: "codepiddy:settings:pi-packages:list",
	settingsCheckPiPackageUpdates: "codepiddy:settings:pi-packages:check-updates",
	settingsInstallPiPackage: "codepiddy:settings:pi-packages:install",
	settingsRemovePiPackage: "codepiddy:settings:pi-packages:remove",
	settingsUpdatePiPackage: "codepiddy:settings:pi-packages:update",
	settingsSetPiPackageExtension: "codepiddy:settings:pi-packages:set-extension",
	settingsChoosePiPackageLocalPath: "codepiddy:settings:pi-packages:choose-local-path",
	settingsListMcp: "codepiddy:settings:mcp:list",
	settingsSaveMcp: "codepiddy:settings:mcp:save",
	settingsDeleteMcp: "codepiddy:settings:mcp:delete",
	settingsSaveMcpOverride: "codepiddy:settings:mcp:override:save",
	settingsDeleteMcpOverride: "codepiddy:settings:mcp:override:delete",
	settingsMcpAction: "codepiddy:settings:mcp:action",
	settingsListProviders: "codepiddy:settings:providers:list",
	settingsSaveProvider: "codepiddy:settings:providers:save",
	settingsDeleteProvider: "codepiddy:settings:providers:delete",
	llamaCppConfigGet: "codepiddy:llama-cpp:config:get",
	llamaCppConfigSave: "codepiddy:llama-cpp:config:save",
	llamaCppConfigClear: "codepiddy:llama-cpp:config:clear",
	llamaCppStatus: "codepiddy:llama-cpp:status",
	llamaCppAction: "codepiddy:llama-cpp:action",
	llamaCppSearch: "codepiddy:llama-cpp:search",
	llamaCppDetails: "codepiddy:llama-cpp:details",
	llamaCppEvent: "codepiddy:llama-cpp:event",
	settingsStatus: "codepiddy:settings:status",
	piRuntimeStatus: "codepiddy:pi-runtime:status",
	piRuntimeRestart: "codepiddy:pi-runtime:restart",
	diagnosticsInfo: "codepiddy:diagnostics:info",
	runtimeStats: "codepiddy:diagnostics:runtime-stats",
	diagnosticsExport: "codepiddy:diagnostics:export",
	searchProjectFiles: "codepiddy:project:files:search",
	listWorkspaceDir: "codepiddy:workspace:dir:list",
	readWorkspaceFile: "codepiddy:workspace:file:read",
	statWorkspaceFile: "codepiddy:workspace:file:stat",
	workspaceFileExists: "codepiddy:workspace:file:exists",
	writeWorkspaceFile: "codepiddy:workspace:file:write",
	createWorkspaceEntry: "codepiddy:workspace:entry:create",
	renameWorkspaceEntry: "codepiddy:workspace:entry:rename",
	deleteWorkspaceEntry: "codepiddy:workspace:entry:delete",
	copyWorkspaceEntry: "codepiddy:workspace:entry:copy",
	revealWorkspaceEntry: "codepiddy:workspace:entry:reveal",
	openWorkspaceEntry: "codepiddy:workspace:entry:open",
	startTerminal: "codepiddy:terminal:start",
	writeTerminal: "codepiddy:terminal:write",
	resizeTerminal: "codepiddy:terminal:resize",
	killTerminal: "codepiddy:terminal:kill",
	terminalEvent: "codepiddy:terminal:event",
	sendAgentPrompt: "codepiddy:agent:prompt",
} as const;

interface TerminalSession {
	terminalId: string;
	projectRoot: string;
	ownerId: number;
	shell: string;
	profileName: string | null;
	fontFamily: string | null;
	fontSize: number | null;
	cursorStyle: TerminalCursorStyle | null;
	pty: IPty;
}

const terminalSessions = new Map<string, TerminalSession>();
const terminalOwnerCleanupRegistered = new Set<number>();

const DEFAULT_TERMINAL_COLS = 80;
const DEFAULT_TERMINAL_ROWS = 24;

interface ResolvedTerminalShell {
	command: string;
	args: string[];
	label: string;
	profileName: string | null;
	fontFamily: string | null;
	fontSize: number | null;
	cursorStyle: TerminalCursorStyle | null;
}

function resolveTerminalShell(): ResolvedTerminalShell {
	if (process.platform === "win32") {
		// 优先跟随本机 Windows Terminal 的默认 profile（只读标准配置路径，不做机器特定写死）。
		const profile = readWindowsTerminalProfile();
		if (profile) {
			return {
				command: profile.command,
				args: profile.args,
				label: profile.label,
				profileName: profile.name,
				fontFamily: profile.fontFamily,
				fontSize: profile.fontSize,
				cursorStyle: profile.cursorStyle,
			};
		}
		if (spawnSync("where.exe", ["pwsh.exe"], { windowsHide: true }).status === 0) {
			const version = spawnSync(
				"pwsh.exe",
				["-NoLogo", "-NoProfile", "-Command", "$PSVersionTable.PSVersion.ToString()"],
				{ encoding: "utf8", windowsHide: true },
			).stdout.trim();
			// 没有 WT 配置时回退到 PATH 上的 pwsh，同样不传 -NoProfile，让 profile 正常加载。
			return {
				command: "pwsh.exe",
				args: [],
				label: version ? `PowerShell ${version}` : "PowerShell",
				profileName: null,
				fontFamily: null,
				fontSize: null,
				cursorStyle: null,
			};
		}
		return {
			command: "powershell.exe",
			args: [],
			label: "Windows PowerShell",
			profileName: null,
			fontFamily: null,
			fontSize: null,
			cursorStyle: null,
		};
	}
	const command = process.env.SHELL || "/bin/bash";
	return {
		command,
		args: ["-l"],
		label: path.basename(command),
		profileName: null,
		fontFamily: null,
		fontSize: null,
		cursorStyle: null,
	};
}

function sendTerminalEvent(session: TerminalSession, event: Omit<TerminalClientEvent, "terminalId">): void {
	const owner = webContents.fromId(session.ownerId);
	if (!owner || owner.isDestroyed()) return;
	owner.send(channels.terminalEvent, { terminalId: session.terminalId, ...event } satisfies TerminalClientEvent);
}

function stopTerminalSession(terminalId: string): void {
	const session = terminalSessions.get(terminalId);
	if (!session) return;
	terminalSessions.delete(terminalId);
	try {
		session.pty.kill();
	} catch {
		// 进程可能已经退出。
	}
}

function stopOwnerTerminals(ownerId: number): void {
	for (const [terminalId, session] of terminalSessions) {
		if (session.ownerId === ownerId) stopTerminalSession(terminalId);
	}
}

function stopProjectTerminals(projectRoot: string): void {
	const key = process.platform === "win32" ? path.resolve(projectRoot).toLowerCase() : path.resolve(projectRoot);
	for (const [terminalId, session] of terminalSessions) {
		const sessionKey =
			process.platform === "win32"
				? path.resolve(session.projectRoot).toLowerCase()
				: path.resolve(session.projectRoot);
		if (sessionKey === key) stopTerminalSession(terminalId);
	}
}

function stopAllTerminals(): void {
	for (const terminalId of [...terminalSessions.keys()]) stopTerminalSession(terminalId);
}

function findOwnedTerminalSession(terminalId: string, ownerId: number): TerminalSession | null {
	const session = terminalSessions.get(terminalId);
	return session?.ownerId === ownerId ? session : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSpecialModelCatalogEntry(value: unknown): SpecialModelCatalogEntry | null {
	if (!isRecord(value)) return null;
	if (
		typeof value.provider !== "string" ||
		typeof value.id !== "string" ||
		typeof value.name !== "string" ||
		typeof value.api !== "string"
	)
		return null;
	if (value.type !== "chat" && value.type !== "virtual" && value.type !== "classifier" && value.type !== "image")
		return null;
	if (value.source !== "configured" && value.source !== "extension" && value.source !== "virtual") return null;
	if (value.available !== true && value.available !== false && value.available !== null) return null;
	const entry: SpecialModelCatalogEntry = {
		provider: value.provider,
		id: value.id,
		name: value.name,
		type: value.type,
		api: value.api,
		source: value.source,
		available: value.available,
	};
	if (typeof value.contextWindow === "number" && Number.isFinite(value.contextWindow) && value.contextWindow > 0)
		entry.contextWindow = value.contextWindow;
	if (typeof value.maxTokens === "number" && Number.isFinite(value.maxTokens) && value.maxTokens > 0)
		entry.maxTokens = value.maxTokens;
	return entry;
}

function parseSpecialModelCatalogSnapshot(value: unknown): SpecialModelCatalogSnapshot {
	if (!isRecord(value) || value.version !== 1 || typeof value.updatedAt !== "string" || !Array.isArray(value.models))
		throw new Error("Pi 模型目录快照格式无效");
	return {
		version: 1,
		updatedAt: value.updatedAt,
		models: value.models.flatMap((entry) => {
			const parsed = parseSpecialModelCatalogEntry(entry);
			return parsed ? [parsed] : [];
		}),
		errors: Array.isArray(value.errors)
			? value.errors.filter((entry): entry is string => typeof entry === "string")
			: [],
	};
}

function parseAgentToolExposure(value: unknown): AgentToolExposure {
	return value === "direct" ||
		value === "model-only" ||
		value === "codemode" ||
		value === "deferred" ||
		value === "hidden"
		? value
		: "direct";
}

function parseAgentToolInventorySnapshot(value: unknown): AgentToolInventorySnapshot {
	if (
		!isRecord(value) ||
		value.version !== 1 ||
		typeof value.updatedAt !== "string" ||
		!Array.isArray(value.activeToolNames) ||
		!Array.isArray(value.tools)
	) {
		throw new Error("Pi 工具清单快照格式无效");
	}
	return {
		version: 1,
		updatedAt: value.updatedAt,
		activeToolNames: value.activeToolNames.filter((entry): entry is string => typeof entry === "string"),
		tools: value.tools.flatMap((entry): AgentToolInventorySnapshot["tools"] => {
			if (!isRecord(entry) || typeof entry.name !== "string" || !entry.name.trim()) return [];
			return [
				{
					name: entry.name,
					description: typeof entry.description === "string" ? entry.description : "",
					exposure: parseAgentToolExposure(entry.exposure),
					active: entry.active === true,
					source: typeof entry.source === "string" ? entry.source : "unknown",
					scope: typeof entry.scope === "string" ? entry.scope : "unknown",
					origin: typeof entry.origin === "string" ? entry.origin : "unknown",
					path: typeof entry.path === "string" ? entry.path : "",
				},
			];
		}),
		errors: Array.isArray(value.errors)
			? value.errors.filter((entry): entry is string => typeof entry === "string")
			: [],
	};
}

function parseMcpRuntimeSnapshot(value: unknown): McpRuntimeSnapshot {
	if (!isRecord(value)) return { servers: [], errors: [] };
	const servers = Array.isArray(value.servers)
		? value.servers.flatMap((entry): McpRuntimeSnapshot["servers"] => {
				if (!isRecord(entry) || typeof entry.name !== "string") return [];
				const state =
					entry.state === "connected" ||
					entry.state === "disabled" ||
					entry.state === "failed" ||
					entry.state === "disconnected" ||
					entry.state === "needs-auth" ||
					entry.state === "starting"
						? entry.state
						: "unknown";
				const exposure =
					entry.exposure === "codemode" ||
					entry.exposure === "deferred" ||
					entry.exposure === "direct" ||
					entry.exposure === "hidden"
						? entry.exposure
						: "codemode";
				return [
					{
						name: entry.name,
						scope: typeof entry.scope === "string" ? entry.scope : "global",
						source: typeof entry.source === "string" ? entry.source : "",
						enabled: entry.enabled !== false,
						exposure,
						transport: typeof entry.transport === "string" ? entry.transport : "",
						state,
						tools: Array.isArray(entry.tools)
							? entry.tools.flatMap((tool) =>
									typeof tool === "string"
										? [{ name: tool }]
										: isRecord(tool) && typeof tool.name === "string"
											? [
													{
														name: tool.name,
														...(typeof tool.description === "string"
															? { description: tool.description }
															: {}),
													},
												]
											: [],
								)
							: [],
						...(typeof entry.error === "string" && entry.error ? { error: entry.error } : {}),
					},
				];
			})
		: [];
	return {
		servers,
		errors: Array.isArray(value.errors)
			? value.errors.filter((entry): entry is string => typeof entry === "string")
			: [],
	};
}

function parseContextUsage(value: unknown): AgentContextUsage | undefined {
	if (!isRecord(value) || typeof value.contextWindow !== "number" || value.contextWindow <= 0) return undefined;
	return {
		tokens: typeof value.tokens === "number" ? value.tokens : null,
		contextWindow: value.contextWindow,
		percent: typeof value.percent === "number" ? value.percent : null,
	};
}

function parseAgentSessionStats(value: unknown): AgentSessionStats {
	if (!isRecord(value) || typeof value.sessionId !== "string") throw new Error("Pi Session 统计信息无效");
	const tokens = isRecord(value.tokens) ? value.tokens : {};
	const number = (candidate: unknown): number =>
		typeof candidate === "number" && Number.isFinite(candidate) ? candidate : 0;
	const contextUsage = parseContextUsage(value.contextUsage);
	return {
		...(typeof value.sessionFile === "string" ? { sessionFile: value.sessionFile } : {}),
		sessionId: value.sessionId,
		userMessages: number(value.userMessages),
		assistantMessages: number(value.assistantMessages),
		toolCalls: number(value.toolCalls),
		toolResults: number(value.toolResults),
		totalMessages: number(value.totalMessages),
		tokens: {
			input: number(tokens.input),
			output: number(tokens.output),
			cacheRead: number(tokens.cacheRead),
			cacheWrite: number(tokens.cacheWrite),
			total: number(tokens.total),
		},
		cost: number(value.cost),
		...(contextUsage ? { contextUsage } : {}),
	};
}

function parseCacheWarmingDecision(value: unknown): CacheWarmingDecisionSummary | null {
	if (!isRecord(value)) return null;
	const number = (candidate: unknown): number | null =>
		typeof candidate === "number" && Number.isFinite(candidate) ? candidate : null;
	const warmCost = number(value.warmCost);
	const missCost = number(value.missCost);
	const continuationProbability = number(value.continuationProbability);
	const expectedSavings = number(value.expectedSavings);
	const action = value.action === "warm" || value.action === "stop" ? value.action : null;
	if (
		warmCost === null ||
		missCost === null ||
		continuationProbability === null ||
		expectedSavings === null ||
		!action ||
		typeof value.updatedAt !== "string"
	) {
		return null;
	}
	return { warmCost, missCost, continuationProbability, expectedSavings, action, updatedAt: value.updatedAt };
}

function sessionEntryText(value: unknown): string {
	if (typeof value === "string") return value;
	if (Array.isArray(value)) return value.map(sessionEntryText).filter(Boolean).join("\n");
	if (!isRecord(value)) return "";
	if (value.type === "text" && typeof value.text === "string") return value.text;
	if ("content" in value) return sessionEntryText(value.content);
	if (typeof value.summary === "string") return value.summary;
	if (typeof value.text === "string") return value.text;
	return "";
}

function flattenSessionTree(
	tree: unknown[],
	leafId: string | null,
	forkableIds: ReadonlySet<string>,
): AgentSessionNode[] {
	const result: AgentSessionNode[] = [];
	const visit = (value: unknown, depth: number): void => {
		if (!isRecord(value) || !isRecord(value.entry)) return;
		const entry = value.entry;
		if (typeof entry.id !== "string" || typeof entry.type !== "string") return;
		const message = isRecord(entry.message) ? entry.message : null;
		const role = message && typeof message.role === "string" ? message.role : undefined;
		const label = typeof value.label === "string" ? value.label : undefined;
		const rawText = message ? sessionEntryText(message.content) : sessionEntryText(entry);
		const fallbackText =
			entry.type === "model_change" && typeof entry.modelId === "string"
				? `模型：${typeof entry.provider === "string" ? `${entry.provider}/` : ""}${entry.modelId}`
				: entry.type === "thinking_level_change" && typeof entry.thinkingLevel === "string"
					? `推理等级：${entry.thinkingLevel}`
					: entry.type.replaceAll("_", " ");
		result.push({
			entryId: entry.id,
			parentId: typeof entry.parentId === "string" ? entry.parentId : null,
			type: entry.type,
			...(role ? { role } : {}),
			...(label ? { label } : {}),
			text: (rawText || label || fallbackText).trim(),
			...(typeof entry.timestamp === "string" ? { timestamp: entry.timestamp } : {}),
			depth,
			isLeaf: entry.id === leafId,
			forkable: forkableIds.has(entry.id),
		});
		const children = Array.isArray(value.children) ? value.children : [];
		for (const child of children) visit(child, depth + 1);
	};
	for (const root of tree) visit(root, 0);
	return result;
}

const SESSION_FILE_SUFFIX = ".jsonl";

function sessionPathKey(value: string): string {
	const resolved = path.resolve(value);
	return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

async function readSessionFileSummary(filePath: string, currentSessionId: string): Promise<AgentSessionSummary | null> {
	let raw: string;
	try {
		raw = await readFile(filePath, "utf8");
	} catch {
		return null;
	}
	let sessionId: string | null = null;
	let createdAt: string | null = null;
	let name: string | null = null;
	let preview = "";
	let messageCount = 0;
	for (const line of raw.split("\n")) {
		if (!line.trim()) continue;
		let entry: unknown;
		try {
			entry = JSON.parse(line);
		} catch {
			continue;
		}
		if (!isRecord(entry)) continue;
		if (entry.type === "session" && typeof entry.id === "string") {
			sessionId = entry.id;
			if (typeof entry.timestamp === "string") createdAt = entry.timestamp;
			continue;
		}
		if (entry.type === "session_info" && typeof entry.name === "string" && entry.name.trim()) {
			name = entry.name.trim();
			continue;
		}
		if (entry.type === "message") {
			messageCount += 1;
			const message = isRecord(entry.message) ? entry.message : null;
			if (!preview && message?.role === "user") {
				preview = sessionEntryText(message.content).trim().slice(0, 140);
			}
		}
	}
	if (!sessionId) return null;
	const info = await stat(filePath).catch(() => null);
	return {
		sessionId,
		name,
		preview,
		messageCount,
		createdAt,
		updatedAt: info ? new Date(info.mtimeMs).toISOString() : null,
		isCurrent: sessionId === currentSessionId,
	};
}

async function readSessionHeader(filePath: string): Promise<{ sessionId: string; cwd: string | null }> {
	let raw: string;
	try {
		raw = await readFile(filePath, "utf8");
	} catch {
		throw new Error("找不到要导入的 JSONL 会话文件");
	}
	const firstLine = raw.split(/\r?\n/, 1)[0]?.trim();
	if (!firstLine) throw new Error("JSONL 会话文件为空");
	let entry: unknown;
	try {
		entry = JSON.parse(firstLine);
	} catch {
		throw new Error("JSONL 会话文件头不是有效 JSON");
	}
	if (!isRecord(entry) || entry.type !== "session" || typeof entry.id !== "string" || !entry.id.trim()) {
		throw new Error("JSONL 文件不是 Pi Session");
	}
	return {
		sessionId: entry.id.trim(),
		cwd: typeof entry.cwd === "string" && entry.cwd.trim() ? entry.cwd.trim() : null,
	};
}

async function findSessionFileById(sessionDirectory: string, sessionId: string): Promise<string | null> {
	let fileNames: string[] = [];
	try {
		fileNames = (await readdir(sessionDirectory)).filter((name) => name.endsWith(SESSION_FILE_SUFFIX));
	} catch {
		return null;
	}
	for (const name of fileNames) {
		const filePath = path.join(sessionDirectory, name);
		const header = await readSessionHeader(filePath).catch(() => null);
		if (header?.sessionId === sessionId) return filePath;
	}
	return null;
}

async function importSessionFile(
	sourcePath: string,
	sessionDirectory: string,
): Promise<{ destinationPath: string; sessionId: string; copied: boolean }> {
	const source = path.resolve(sourcePath);
	const header = await readSessionHeader(source);
	const existing = await findSessionFileById(sessionDirectory, header.sessionId);
	if (existing) return { destinationPath: existing, sessionId: header.sessionId, copied: false };
	await mkdir(sessionDirectory, { recursive: true });
	const parsed = path.parse(source);
	let suffix = 0;
	let destinationPath = path.join(sessionDirectory, parsed.base);
	while (true) {
		try {
			await copyFile(source, destinationPath, constants.COPYFILE_EXCL);
			break;
		} catch (error) {
			if (
				typeof error !== "object" ||
				error === null ||
				!("code" in error) ||
				(error as { code?: unknown }).code !== "EEXIST"
			) {
				throw error;
			}
			suffix += 1;
			destinationPath = path.join(sessionDirectory, `${parsed.name}-${suffix}${parsed.ext}`);
		}
	}
	return { destinationPath, sessionId: header.sessionId, copied: true };
}

function selectedSessionFilePath(sessionDirectory: string): string {
	return path.join(path.dirname(sessionDirectory), "selected-session.json");
}

async function readSelectedSessionId(sessionDirectory: string): Promise<string | null> {
	try {
		const parsed: unknown = JSON.parse(await readFile(selectedSessionFilePath(sessionDirectory), "utf8"));
		return isRecord(parsed) && typeof parsed.sessionId === "string" && parsed.sessionId ? parsed.sessionId : null;
	} catch {
		return null;
	}
}

async function writeSelectedSessionId(sessionDirectory: string, sessionId: string | null): Promise<void> {
	const filePath = selectedSessionFilePath(sessionDirectory);
	if (!sessionId) {
		await rm(filePath, { force: true });
		return;
	}
	await mkdir(path.dirname(filePath), { recursive: true });
	await writeFile(filePath, `${JSON.stringify({ sessionId })}\n`, "utf8");
}

const TOOL_FAILURE_RECOVERY_PROMPT = [
	"# Tool Failure Recovery",
	"A denied, unavailable, or failed tool call is recoverable. Never end the turn silently only because a tool failed. Read the error, do not repeat the same blocked call unchanged, continue with an allowed path or a tool-free alternative when possible, and tell the user what was blocked if recovery is impossible.",
].join("\n");

function bundledPiPackageDir(repositoryRoot: string): string {
	return app.isPackaged
		? path.join(repositoryRoot, "coding-agent-package")
		: path.join(repositoryRoot, "packages", "coding-agent-runtime");
}

function bundledPiCliPath(repositoryRoot: string): string {
	return path.join(bundledPiPackageDir(repositoryRoot), "dist", "bundle", "cli.js");
}

function bundledPiRuntimeStatus(version: string): PiRuntimeStatus {
	return {
		bundledVersion: version,
		runningVersion: version,
		managedBy: "developer",
	};
}

class AgentManager {
	private readonly registry: AgentRegistry;
	private readonly repositoryRoot: string;
	private readonly runtimeRoot: string;
	private readonly writeLeases: ProjectWriteLeaseManager;
	private readonly settingsStore: AppSettingsStore;
	private readonly processes = new Map<string, PiRpcProcess>();
	private readonly sessionProcesses = new Map<string, PiRpcProcess>();
	private readonly sessionActivities = new Map<string, PiSessionActivity>();
	private readonly activeSessionPaths = new Map<string, string>();
	private readonly processAgents = new Map<string, StoredAgentInstance>();
	private readonly processStarts = new SingleFlightMap<string, PiRpcProcess>();
	private readonly pendingExtensionUiRequests = new Map<string, PendingExtensionUiRequest[]>();
	private readonly pendingSessionUiRequests = new Map<PiRpcProcess, PendingExtensionUiRequest[]>();
	/** Live session file/id per Pi process. Fork/new/clone/switch replace the session inside the
	 * same process, so the startProcess event closure reads this record instead of a copy frozen
	 * at process start; rekeySessionProcess keeps it in sync. WeakMap so stopped processes GC. */
	private readonly runtimeSessionByProcess = new WeakMap<PiRpcProcess, { sessionPath: string; sessionId: string }>();
	private readonly runtimeDiagnostics = new Map<string, AgentRuntimeDiagnostic[]>();
	private readonly builtinCommandsCache = new Map<string, AgentCommandOption[]>();
	private readonly recentDiagnosticsErrors: DiagnosticsErrorEntry[] = [];
	private resolveEnabledModelIds: ((patterns: string[] | null) => Promise<string[] | null>) | null = null;

	constructor(runtimeRoot: string, repositoryRoot: string, settingsStore: AppSettingsStore) {
		this.registry = new AgentRegistry(runtimeRoot);
		this.runtimeRoot = runtimeRoot;
		this.writeLeases = new ProjectWriteLeaseManager(runtimeRoot);
		this.repositoryRoot = repositoryRoot;
		this.settingsStore = settingsStore;
	}

	get repositoryPath(): string {
		return this.repositoryRoot;
	}

	setModelScopeResolver(resolver: (patterns: string[] | null) => Promise<string[] | null>): void {
		this.resolveEnabledModelIds = resolver;
	}

	private sessionProcessKey(agentId: string, sessionPath: string): string {
		return `${agentId}\u0000${sessionPathKey(sessionPath)}`;
	}

	private clearSessionActivitiesForAgent(agentId: string): void {
		const activeSessionKey = this.activeSessionPaths.get(agentId);
		if (activeSessionKey) this.sessionActivities.delete(activeSessionKey);
		const prefix = `${agentId}\u0000`;
		for (const key of this.sessionProcesses.keys()) {
			if (key.startsWith(prefix)) this.sessionActivities.delete(key.slice(prefix.length));
		}
	}

	decorate(project: ProjectSummary): Promise<ProjectSummary> {
		return this.registry.decorateProject(project);
	}

	async create(input: CreateAgentInput): Promise<ProjectSummary> {
		const project = await openProject(input.projectRoot);
		const workItem = project.lanes
			.find((lane) => lane.kind === input.lane)
			?.workItems.find((item) => item.id === input.workItemId);
		const slot = workItem?.agentSlots.find((candidate) => candidate.role === input.role);
		if (!workItem || !slot) throw new Error("Agent slot not found");
		if (project.id !== input.projectId) throw new Error("Project ID 与项目路径不匹配");
		if (workItem.lane !== input.lane) throw new Error("Work Item Lane 不匹配");
		if (path.resolve(workItem.directoryPath) !== path.resolve(input.workItemDirectory)) {
			throw new Error("Work Item 路径不匹配");
		}
		assertPathInside(project.codepiddyPath, workItem.directoryPath, "Work Item 路径");
		const [realCodepiddyPath, realWorkItemPath] = await Promise.all([
			realpath(project.codepiddyPath),
			realpath(workItem.directoryPath),
		]);
		assertPathInside(realCodepiddyPath, realWorkItemPath, "Work Item 真实路径");
		await this.registry.create(input);
		return this.decorate(await openProject(input.projectRoot));
	}

	async prompt(input: SendAgentPromptInput): Promise<SendAgentPromptResult> {
		const agent = await this.resolve(input);
		const activeProcess = await this.ensureProcess(agent);
		for (const process of this.processesForAgent(agent.id)) {
			if (process === activeProcess) continue;
			const stateResponse = await process.getState().catch(() => null);
			const state = isRecord(stateResponse?.data) ? stateResponse.data : {};
			if (state.isStreaming === true || state.isCompacting === true) {
				throw new Error("另一个 Pi Session 正在回复。请等它结束，或切回该 Session 停止后再发送。");
			}
		}
		const needsWriteLease = agent.role !== "requirement-analysis";
		if (needsWriteLease) {
			await this.writeLeases.acquire({
				projectId: agent.projectId,
				agentInstanceId: agent.id,
				workItemId: agent.workItemId,
				role: agent.role,
			});
		}
		try {
			const process = activeProcess;
			await this.registry.setStatus(agent, "running");
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "agent_status", status: "running" },
			});
			const blockImages = input.images?.length ? await this.settingsStore.getPiBlockImages() : false;
			await process.prompt(input.message, input.streamingBehavior, blockImages ? undefined : input.images);
			return { imagesBlocked: blockImages, blockedImageCount: blockImages ? (input.images?.length ?? 0) : 0 };
		} catch (error) {
			if (needsWriteLease) await this.writeLeases.release(agent.projectId, agent.id);
			throw error;
		}
	}

	getWriteLeaseStatus(projectId: string) {
		return this.writeLeases.inspect(projectId);
	}

	async clearStaleWriteLease(projectId: string) {
		await this.writeLeases.clearStale(projectId);
		return this.writeLeases.inspect(projectId);
	}

	async getCommands(input: AgentInstanceLocator): Promise<AgentCommandOption[]> {
		const rpc = await this.ensureProcess(await this.resolve(input));
		// 提示词模板与技能的正文一并带给渲染层：实时气泡展开看正文，
		// 历史条目没有命令名，只能靠正文反向匹配出是哪条提示词（见 prompt-template.ts）。
		const MAX_COMMAND_CONTENT = 200_000;
		const remote = await Promise.all(
			(await rpc.getCommands()).map(async (command): Promise<AgentCommandOption> => {
				let content: string | undefined;
				if ((command.source === "prompt" || command.source === "skill") && command.sourceInfo?.path) {
					try {
						const body = parsePromptTemplate(await readFile(command.sourceInfo.path, "utf8")).body;
						if (body) content = body.slice(0, MAX_COMMAND_CONTENT);
					} catch {}
				}
				return {
					name: command.name,
					command: `/${command.name}`,
					description: command.description,
					...(command.argumentHint ? { argumentHint: command.argumentHint } : {}),
					source: command.source,
					...(content ? { content } : {}),
				};
			}),
		);
		const packageDir = bundledPiPackageDir(this.repositoryRoot);
		// stock Pi 的 `get_commands` 只返回扩展与 Skill，不含内置命令，所以内置项
		// 一律走 `loadPiBuiltinCommands` —— 它直接读当前运行的那份 Pi 的
		// slash-commands.js，不碰 Pi 源码，因此用户从 npm 升级后菜单依然是全的。
		return remote.some((command) => command.source === "builtin")
			? mergePiCommands(remote, [])
			: mergePiCommands(remote, await this.piBuiltinCommands(packageDir));
	}

	async listSkills(input: AgentInstanceLocator): Promise<AgentSkillSummary[]> {
		const rpc = await this.ensureProcess(await this.resolve(input));
		const commands = await rpc.getCommands();
		return commands
			.filter((command) => command.source === "skill")
			.map((command) => {
				const info = command.sourceInfo;
				const source: AgentSkillSummary["source"] =
					info?.origin === "package" ? "package" : (info?.scope ?? "user");
				const sourceLabel = source === "package" ? info?.source || "package" : source;
				return {
					id: info?.path || command.name,
					name: command.name,
					description: command.description ?? "",
					filePath: info?.path ?? "",
					source,
					sourceLabel,
				};
			})
			.sort((left, right) => left.source.localeCompare(right.source) || left.name.localeCompare(right.name));
	}

	private async piBuiltinCommands(packageDir: string): Promise<AgentCommandOption[]> {
		let builtins = this.builtinCommandsCache.get(packageDir);
		if (!builtins) {
			builtins = await loadPiBuiltinCommands(
				packageDir,
				process.env.CODEPIDDY_NODE_EXECUTABLE ?? (app.isPackaged ? process.execPath : "node"),
			);
			this.builtinCommandsCache.set(packageDir, builtins);
		}
		return builtins;
	}

	async runMcpAction(input: McpActionInput): Promise<McpActionResult> {
		const packaged = app.isPackaged;
		const externalCli = Boolean(process.env.CODEPIDDY_PI_CLI);
		const compiledRuntime = packaged || !externalCli;
		const cliPath = process.env.CODEPIDDY_PI_CLI ?? bundledPiCliPath(this.repositoryRoot);
		const nodeExecutable = process.env.CODEPIDDY_NODE_EXECUTABLE ?? (packaged ? process.execPath : "node");
		const args = [
			...(compiledRuntime
				? [cliPath]
				: [
						"--import",
						pathToFileURL(path.join(this.repositoryRoot, "node_modules", "tsx", "dist", "loader.mjs")).href,
						cliPath,
					]),
			"mcp",
			input.action,
			...(input.name ? [input.name] : []),
			...(input.action === "list" ? ["--json"] : []),
			...(input.action === "login" ? ["--timeout", "300"] : []),
		];
		const env: NodeJS.ProcessEnv = {
			...process.env,
			...(packaged ? { ELECTRON_RUN_AS_NODE: "1" } : {}),
			...(await this.settingsStore.getProviderEnv()),
			...(await this.settingsStore.getMcpEnv()),
			...(compiledRuntime
				? {
						PI_PACKAGE_DIR: bundledPiPackageDir(this.repositoryRoot),
					}
				: {}),
		};
		return new Promise<McpActionResult>((resolve, reject) => {
			const child = spawn(nodeExecutable, args, {
				cwd: this.repositoryRoot,
				env,
				stdio: ["ignore", "pipe", "pipe"],
				windowsHide: true,
			});
			let stdout = "";
			let stderr = "";
			const appendStdout = (chunk: Buffer): void => {
				stdout = `${stdout}${chunk.toString("utf8")}`.slice(-64 * 1024);
			};
			const appendStderr = (chunk: Buffer): void => {
				stderr = `${stderr}${chunk.toString("utf8")}`.slice(-64 * 1024);
			};
			child.stdout.on("data", appendStdout);
			child.stderr.on("data", appendStderr);
			child.once("error", reject);
			child.once("exit", (code) => {
				const stdoutText = stdout.trim();
				const stderrText = stderr.trim();
				const text = stdoutText || stderrText;
				if (input.action === "list") {
					let snapshot: McpRuntimeSnapshot;
					try {
						snapshot = parseMcpRuntimeSnapshot(JSON.parse(stdoutText || "{}") as unknown);
					} catch {
						snapshot = { servers: [], errors: [stderrText || stdoutText || "Pi MCP list returned no JSON"] };
					}
					resolve({ output: text, snapshot });
				} else if (code === 0) {
					resolve({ output: text });
				} else {
					reject(new Error(text || `Pi MCP ${input.action} exited with code ${code ?? "unknown"}`));
				}
			});
		});
	}

	async getModelSelection(input: AgentInstanceLocator): Promise<AgentModelSelection> {
		const process = await this.ensureProcess(await this.resolve(input));
		const [stateResponse, modelsRaw, levels] = await Promise.all([
			process.getState(),
			process.getAvailableModels(),
			process.getAvailableThinkingLevels(),
		]);
		const data = stateResponse.data as Record<string, unknown>;
		const current = data.model as Record<string, unknown>;
		const parseModel = (value: unknown): AgentModelOption | null => {
			if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
			const model = value as Record<string, unknown>;
			if (typeof model.provider !== "string" || typeof model.id !== "string") return null;
			return {
				provider: model.provider,
				id: model.id,
				name: typeof model.name === "string" ? model.name : model.id,
				reasoning: model.reasoning === true,
				...(typeof model.label === "string" && model.label.trim() ? { label: model.label.trim() } : {}),
				...(typeof model.rank === "number" && Number.isFinite(model.rank) ? { rank: model.rank } : {}),
			};
		};
		const model = parseModel(current);
		if (!model) throw new Error("当前模型信息不可用");
		const enabledModelPatterns = await this.settingsStore.getEnabledModels();
		const enabledModelIds = this.resolveEnabledModelIds
			? await this.resolveEnabledModelIds(enabledModelPatterns)
			: enabledModelPatterns;
		return {
			model,
			thinkingLevel: typeof data.thinkingLevel === "string" ? data.thinkingLevel : "off",
			availableThinkingLevels: levels,
			availableModels: modelsRaw.map(parseModel).filter((item): item is AgentModelOption => item !== null),
			enabledModelIds,
			enabledModelPatterns,
		};
	}

	async setModel(input: SetAgentModelInput): Promise<AgentModelSelection> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		await process.setModel(input.provider, input.modelId);
		// 模型切换成功即已恢复：进程启动时「恢复不了原模型」的警告不再成立，清掉，渲染层刷新后横幅随之消失。
		this.runtimeDiagnostics.delete(agent.id);
		await this.broadcastHistory(agent, process);
		return this.getModelSelection(input);
	}

	async getModelScope(input: AgentInstanceLocator): Promise<AgentModelScope> {
		const selection = await this.getModelSelection(input);
		return {
			enabledModelIds: selection.enabledModelIds,
			availableModels: selection.availableModels,
			applyPending: false,
		};
	}

	async refreshModelScope(input: AgentInstanceLocator): Promise<AgentModelRefreshResult> {
		const agent = await this.resolve(input);
		const process = this.processes.get(agent.id);
		let applyPending = false;
		if (process) {
			const stateResponse = await process.getState();
			const state = isRecord(stateResponse.data) ? stateResponse.data : {};
			if (state.isStreaming === true || state.isCompacting === true) {
				applyPending = true;
			} else {
				await this.reconnect(input);
			}
		}
		const selection = await this.getModelSelection(input);
		return {
			selection,
			scope: {
				enabledModelIds: selection.enabledModelIds,
				availableModels: selection.availableModels,
				applyPending,
			},
		};
	}

	async setModelScope(input: SetAgentModelScopeInput): Promise<AgentModelScope> {
		const agent = await this.resolve(input);
		const selection = await this.getModelSelection(input);
		await this.settingsStore.setEnabledModels(input.enabledModelIds);
		const process = this.processes.get(agent.id);
		let applyPending = false;
		if (process?.isRunning) {
			const stateResponse = await process.getState();
			const state = isRecord(stateResponse.data) ? stateResponse.data : {};
			if (state.isStreaming === true || state.isCompacting === true) {
				applyPending = true;
			} else {
				await this.reconnect(input);
			}
		}
		return {
			enabledModelIds: input.enabledModelIds,
			availableModels: selection.availableModels,
			applyPending,
		};
	}

	async setThinking(input: SetAgentThinkingInput): Promise<AgentModelSelection> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		await process.setThinkingLevel(input.level);
		await this.broadcastHistory(agent, process);
		return this.getModelSelection(input);
	}

	/**
	 * 界面历史必须用完整会话条目（get_entries），不能用 get_messages：
	 * 后者返回压缩后的 LLM 上下文，会话 compact 后前缀消息会消失。保留原生
	 * 条目而不是只提取 message，renderer 才能显示 compaction / model_change /
	 * thinking_level_change 等时间线事件。
	 */
	private async historyEntries(process: PiRpcProcess): Promise<unknown[]> {
		return process.getEntries();
	}

	private async broadcastHistory(
		agent: StoredAgentInstance,
		process: PiRpcProcess,
		sessionPath?: string,
	): Promise<void> {
		this.broadcast({
			agentInstanceId: agent.id,
			projectId: agent.projectId,
			workItemId: agent.workItemId,
			role: agent.role,
			...(sessionPath ? { piSessionPath: sessionPath } : {}),
			event: { type: "agent_history", entries: await this.historyEntries(process) },
		});
	}

	async activate(input: AgentInstanceLocator): Promise<void> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		await this.persistCurrentSession(agent, process);
		this.broadcast({
			agentInstanceId: agent.id,
			projectId: agent.projectId,
			workItemId: agent.workItemId,
			role: agent.role,
			event: { type: "agent_history", entries: await this.historyEntries(process) },
		});
		const sessionRequests = this.pendingSessionUiRequests.get(process) ?? [];
		const pendingExtensionUiRequest = firstPendingExtensionRequest(
			sessionRequests.length > 0 ? sessionRequests : this.pendingExtensionUiRequests.get(agent.id),
		);
		if (pendingExtensionUiRequest) {
			this.pendingExtensionUiRequests.set(agent.id, sessionRequests);
			if (agent.status !== "waiting") await this.registry.setStatus(agent, "waiting");
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "agent_status", status: "waiting" },
			});
			return;
		}
		const stateResponse = await process.getState();
		const state = isRecord(stateResponse.data) ? stateResponse.data : {};
		const activity = state.isCompacting === true ? "compacting" : state.isStreaming === true ? "running" : "idle";
		const sessionFile = typeof state.sessionFile === "string" ? state.sessionFile : "";
		if (sessionFile) {
			this.sessionActivities.set(sessionPathKey(sessionFile), activity);
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				piSessionPath: sessionFile,
				event: { type: "pi_session_status", status: activity },
			});
		}
		const status = activity === "idle" ? "idle" : "running";
		if (agent.status !== status) await this.registry.setStatus(agent, status);
		this.broadcast({
			agentInstanceId: agent.id,
			projectId: agent.projectId,
			workItemId: agent.workItemId,
			role: agent.role,
			event: { type: "agent_status", status },
		});
	}

	async cloneSession(input: AgentInstanceLocator): Promise<void> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		await process.cloneCurrentSession();
		await this.rekeySessionProcess(agent, process);
		await this.persistCurrentSession(agent, process);
		this.broadcast({
			agentInstanceId: agent.id,
			projectId: agent.projectId,
			workItemId: agent.workItemId,
			role: agent.role,
			event: { type: "agent_history", entries: await this.historyEntries(process) },
		});
	}

	private async sessionSnapshot(process: PiRpcProcess): Promise<AgentSessionSnapshot> {
		const [stateResponse, treeResult, forkMessages, stats] = await Promise.all([
			process.getState(),
			process.getSessionTree(),
			process.getForkMessages(),
			process.getSessionStats(),
		]);
		const state = isRecord(stateResponse.data) ? stateResponse.data : {};
		const contextUsage = parseContextUsage(stats.contextUsage);
		return {
			sessionId: typeof state.sessionId === "string" ? state.sessionId : "",
			...(typeof state.sessionName === "string" ? { sessionName: state.sessionName } : {}),
			...(typeof state.sessionFile === "string" ? { sessionFile: state.sessionFile } : {}),
			messageCount: typeof state.messageCount === "number" ? state.messageCount : 0,
			pendingMessageCount: typeof state.pendingMessageCount === "number" ? state.pendingMessageCount : 0,
			isStreaming: state.isStreaming === true,
			isCompacting: state.isCompacting === true,
			...(contextUsage ? { contextUsage } : {}),
			leafId: treeResult.leafId,
			nodes: flattenSessionTree(
				treeResult.tree,
				treeResult.leafId,
				new Set(forkMessages.map((message) => message.entryId)),
			),
		};
	}

	async getSessionSnapshot(input: AgentInstanceLocator): Promise<AgentSessionSnapshot> {
		return this.sessionSnapshot(await this.ensureProcess(await this.resolve(input)));
	}

	private async listSessions(process: PiRpcProcess, agent: StoredAgentInstance): Promise<AgentSessionSummary[]> {
		const stateResponse = await process.getState();
		const state = isRecord(stateResponse.data) ? stateResponse.data : {};
		const currentSessionId = typeof state.sessionId === "string" ? state.sessionId : "";
		let fileNames: string[] = [];
		try {
			fileNames = (await readdir(agent.sessionDirectory)).filter((name) => name.endsWith(SESSION_FILE_SUFFIX));
		} catch {
			fileNames = [];
		}
		const summaries = await Promise.all(
			fileNames.map((name) => readSessionFileSummary(path.join(agent.sessionDirectory, name), currentSessionId)),
		);
		return summaries
			.filter((summary): summary is AgentSessionSummary => summary !== null)
			.sort((left, right) => (right.updatedAt ?? "").localeCompare(left.updatedAt ?? ""));
	}

	async legacySessionDirectories(projectRoot: string): Promise<string[]> {
		const agents = await this.registry.listForProjectRoot(projectRoot);
		return [...new Set(agents.map((agent) => agent.sessionDirectory))];
	}

	async decoratePiSessions(projectRoot: string, sessions: PiSessionSummary[]): Promise<PiSessionSummary[]> {
		const agents = await this.registry.listForProjectRoot(projectRoot);
		const selectedSessionIds = new Set<string>();
		for (const agent of agents) {
			const selectedSessionId = await readSelectedSessionId(agent.sessionDirectory);
			if (selectedSessionId) selectedSessionIds.add(selectedSessionId);
		}
		return sessions.map((session) => {
			const pathKey = sessionPathKey(session.path);
			const selected = selectedSessionIds.has(session.sessionId);
			const activity = this.sessionActivities.get(pathKey) ?? "idle";
			return { ...session, activity, ...(selected ? { selected: true } : {}) };
		});
	}

	async stopPiSessionForPath(projectRoot: string, sessionPath: string): Promise<void> {
		const agents = await this.registry.listForProjectRoot(projectRoot);
		for (const agent of agents) {
			const key = this.sessionProcessKey(agent.id, sessionPath);
			const process = this.sessionProcesses.get(key);
			if (!process) continue;
			this.sessionProcesses.delete(key);
			this.pendingSessionUiRequests.delete(process);
			if (this.processes.get(agent.id) === process) {
				this.processes.delete(agent.id);
				this.processAgents.delete(agent.id);
				this.activeSessionPaths.delete(agent.id);
			}
			this.sessionActivities.delete(sessionPathKey(sessionPath));
			await process.stop().catch(() => undefined);
		}
	}

	async getOrCreateProjectAgent(projectRoot: string): Promise<AgentInstanceLocator> {
		const project = await openProject(projectRoot);
		const existing = await this.registry.get(project.id, "pi-session", "coding");
		if (existing) {
			return {
				agentInstanceId: existing.id,
				projectId: project.id,
				workItemId: existing.workItemId,
				role: existing.role,
			};
		}
		const agent = await this.registry.create({
			projectRoot,
			projectId: project.id,
			workItemId: "pi-session",
			workItemDirectory: path.join(this.runtimeRoot, "projects", project.id, "work-items", "pi-session"),
			lane: "requirements",
			role: "coding",
		});
		return { agentInstanceId: agent.id, projectId: project.id, workItemId: "pi-session", role: "coding" };
	}

	async switchPiSession(input: SwitchPiSessionInput, cwdOverride?: string): Promise<void> {
		const agent = await this.resolve(await this.getOrCreateProjectAgent(input.projectRoot));
		const requestedSessionPath = path.resolve(input.sessionPath);
		const currentProcess = this.processes.get(agent.id);
		if (currentProcess?.isRunning) {
			const currentStateResponse = await currentProcess.getState();
			const currentState = isRecord(currentStateResponse.data) ? currentStateResponse.data : {};
			const currentSessionPath =
				typeof currentState.sessionFile === "string" ? path.resolve(currentState.sessionFile) : "";
			if (currentSessionPath && sessionPathKey(currentSessionPath) === sessionPathKey(requestedSessionPath)) {
				await this.persistCurrentSession(agent, currentProcess);
				await this.broadcastHistory(agent, currentProcess, requestedSessionPath);
				return;
			}
		}

		// Pi 的 switch_session 会 teardown 当前 runtime，正在生成的回复也会被中止。
		// 桌面端改为每个 Session 独立进程：切换只是把目标进程设为当前视图，原进程继续执行。
		const requestedSessionKey = sessionPathKey(requestedSessionPath);
		const previousActiveSessionPath = this.activeSessionPaths.get(agent.id);
		// Gate the old process immediately. Starting the target process can take
		// hundreds of milliseconds; events from the still-running source session
		// must not be projected into the new active transcript during that window.
		this.activeSessionPaths.set(agent.id, requestedSessionKey);
		let targetProcess: PiRpcProcess;
		try {
			targetProcess = await this.ensureSessionProcess(agent, requestedSessionPath, cwdOverride);
		} catch (error) {
			if (previousActiveSessionPath) this.activeSessionPaths.set(agent.id, previousActiveSessionPath);
			else this.activeSessionPaths.delete(agent.id);
			throw error;
		}
		const targetProcessKey = this.sessionProcessKey(agent.id, requestedSessionPath);
		if (this.sessionProcesses.get(targetProcessKey) === targetProcess) {
			this.sessionProcesses.delete(targetProcessKey);
			this.sessionProcesses.set(targetProcessKey, targetProcess);
		}
		this.processes.set(agent.id, targetProcess);
		this.processAgents.set(agent.id, agent);
		this.activeSessionPaths.set(agent.id, requestedSessionKey);
		const pendingUiRequests = this.pendingSessionUiRequests.get(targetProcess);
		if (pendingUiRequests?.length) this.pendingExtensionUiRequests.set(agent.id, pendingUiRequests);
		else this.pendingExtensionUiRequests.delete(agent.id);
		await this.persistCurrentSession(agent, targetProcess);
		const targetStateResponse = await targetProcess.getState();
		const targetState = isRecord(targetStateResponse.data) ? targetStateResponse.data : {};
		const targetActivity =
			targetState.isCompacting === true ? "compacting" : targetState.isStreaming === true ? "running" : "idle";
		const targetStatus = targetActivity === "idle" ? "idle" : "running";
		this.sessionActivities.set(requestedSessionKey, targetActivity);
		await this.registry.setStatus(agent, targetStatus);
		this.broadcast({
			agentInstanceId: agent.id,
			projectId: agent.projectId,
			workItemId: agent.workItemId,
			role: agent.role,
			piSessionPath: requestedSessionPath,
			event: { type: "pi_session_status", status: targetActivity },
		});
		this.broadcast({
			agentInstanceId: agent.id,
			projectId: agent.projectId,
			workItemId: agent.workItemId,
			role: agent.role,
			piSessionPath: requestedSessionPath,
			event: { type: "agent_status", status: targetStatus },
		});
		await this.broadcastHistory(agent, targetProcess, requestedSessionPath);
		await this.retireIdleSessionProcesses(targetProcess);
	}

	/**
	 * Bound the number of warm Pi processes kept alive across session switches.
	 * Each kept process is a full Node runtime, so the budget is global rather
	 * than per-agent: at most 2 non-empty idle processes per agent and 4 warm
	 * processes in total. Empty sessions keep a smaller separate allowance
	 * because restarting one makes Pi append another model/thinking init pair.
	 * Map insertion order is oldest-first (the switch target is reinserted), so
	 * eviction walks newest-first and keeps the most recently used runtimes.
	 * Processes that are streaming/compacting or are any agent's current
	 * process are never stopped here.
	 */
	private async retireIdleSessionProcesses(keep: PiRpcProcess): Promise<void> {
		const MAX_WARM_PER_AGENT = 2;
		const MAX_EMPTY_PER_AGENT = 2;
		const MAX_WARM_TOTAL = 4;
		const currentProcesses = new Set(this.processes.values());
		const candidates = [...this.sessionProcesses.entries()].filter(
			([, process]) => process !== keep && !currentProcesses.has(process),
		);
		if (candidates.length === 0) return;
		const states = await Promise.all(
			candidates.map(async ([key, process]) => {
				const stateResponse = await process.getState().catch(() => null);
				const state = isRecord(stateResponse?.data) ? stateResponse.data : {};
				return {
					key,
					process,
					busy: state.isStreaming === true || state.isCompacting === true,
					empty: state.messageCount === 0,
				};
			}),
		);
		const keptPerAgent = new Map<string, number>();
		const keptEmptyPerAgent = new Map<string, number>();
		let keptTotal = 0;
		const evicted: Array<{ key: string; process: PiRpcProcess }> = [];
		for (let index = states.length - 1; index >= 0; index -= 1) {
			const entry = states[index]!;
			if (entry.busy) {
				keptTotal += 1;
				continue;
			}
			const agentId = entry.key.slice(0, entry.key.indexOf("\u0000"));
			const counters = entry.empty ? keptEmptyPerAgent : keptPerAgent;
			const limit = entry.empty ? MAX_EMPTY_PER_AGENT : MAX_WARM_PER_AGENT;
			const used = counters.get(agentId) ?? 0;
			if (used >= limit || keptTotal >= MAX_WARM_TOTAL) {
				evicted.push(entry);
				continue;
			}
			counters.set(agentId, used + 1);
			keptTotal += 1;
		}
		for (const entry of evicted) {
			this.sessionProcesses.delete(entry.key);
			await entry.process.stop().catch(() => undefined);
		}
	}

	async listProjectSessions(input: ListProjectSessionsInput): Promise<ProjectSessionSummary[]> {
		const result: ProjectSessionSummary[] = [];
		for (const locator of input.agents) {
			const agent = await this.registry.get(locator.projectId, locator.workItemId, locator.role);
			if (!agent || agent.id !== locator.agentInstanceId) continue;
			const selectedSessionId = await readSelectedSessionId(agent.sessionDirectory);
			let fileNames: string[] = [];
			try {
				fileNames = (await readdir(agent.sessionDirectory)).filter((name) => name.endsWith(SESSION_FILE_SUFFIX));
			} catch {
				fileNames = [];
			}
			const summaries = await Promise.all(
				fileNames.map((name) =>
					readSessionFileSummary(path.join(agent.sessionDirectory, name), selectedSessionId ?? ""),
				),
			);
			for (const summary of summaries) {
				if (!summary) continue;
				result.push({
					...summary,
					agentInstanceId: agent.id,
					projectId: locator.projectId,
					workItemId: locator.workItemId,
					role: locator.role,
				});
			}
		}
		return result.sort((left, right) => (right.updatedAt ?? "").localeCompare(left.updatedAt ?? ""));
	}

	async listAgentSessions(input: AgentInstanceLocator): Promise<AgentSessionSummary[]> {
		const agent = await this.resolve(input);
		return this.listSessions(await this.ensureProcess(agent), agent);
	}

	private async resolveSessionFile(agent: StoredAgentInstance, sessionId: string): Promise<string> {
		const filePath = await findSessionFileById(agent.sessionDirectory, sessionId);
		if (filePath) return filePath;
		throw new Error("找不到指定的会话");
	}

	private async sessionSwitchResult(
		process: PiRpcProcess,
		agent: StoredAgentInstance,
	): Promise<AgentSessionSwitchResult> {
		return {
			snapshot: await this.sessionSnapshot(process),
			sessions: await this.listSessions(process, agent),
		};
	}

	async newAgentSession(input: AgentInstanceLocator): Promise<AgentSessionSwitchResult> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		const result = await process.newSession();
		if (!result.cancelled) {
			await this.rekeySessionProcess(agent, process);
			await this.persistCurrentSession(agent, process);
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "agent_history", entries: await this.historyEntries(process) },
			});
		}
		return this.sessionSwitchResult(process, agent);
	}

	async switchAgentSession(input: SwitchAgentSessionInput): Promise<AgentSessionSwitchResult> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		const sessionFile = await this.resolveSessionFile(agent, input.sessionId);
		const result = await process.switchSession(sessionFile);
		if (!result.cancelled) {
			await this.rekeySessionProcess(agent, process);
			await this.persistCurrentSession(agent, process);
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "agent_history", entries: await this.historyEntries(process) },
			});
		}
		return this.sessionSwitchResult(process, agent);
	}

	async deleteAgentSession(input: SwitchAgentSessionInput): Promise<AgentSessionSummary[]> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		const stateResponse = await process.getState();
		const state = isRecord(stateResponse.data) ? stateResponse.data : {};
		if (state.sessionId === input.sessionId) throw new Error("不能删除当前正在使用的会话");
		const sessionFile = await this.resolveSessionFile(agent, input.sessionId);
		await rm(sessionFile, { force: true });
		const selectedSessionId = await readSelectedSessionId(agent.sessionDirectory);
		if (selectedSessionId === input.sessionId) await writeSelectedSessionId(agent.sessionDirectory, null);
		return this.listSessions(process, agent);
	}

	async importSession(
		input: AgentInstanceLocator & { sessionPath: string },
	): Promise<AgentSessionSwitchResult | null> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		const imported = await importSessionFile(input.sessionPath, agent.sessionDirectory);
		try {
			const result = await process.switchSession(imported.destinationPath);
			if (result.cancelled) {
				if (imported.copied) await rm(imported.destinationPath, { force: true });
				return null;
			}
			await this.rekeySessionProcess(agent, process);
			await this.persistCurrentSession(agent, process);
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "agent_history", entries: await this.historyEntries(process) },
			});
			return this.sessionSwitchResult(process, agent);
		} catch (error) {
			if (imported.copied) await rm(imported.destinationPath, { force: true });
			throw error;
		}
	}

	async getSessionStats(input: AgentInstanceLocator): Promise<AgentSessionStats> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		const stats = parseAgentSessionStats(await process.getSessionStats());
		return { ...stats, cacheWarming: await this.readCacheWarmingStatus(agent) };
	}

	async getAgentRuntimeDiagnostics(input: AgentInstanceLocator): Promise<AgentRuntimeDiagnostic[]> {
		const agent = await this.resolve(input);
		return [...(this.runtimeDiagnostics.get(agent.id) ?? [])];
	}

	private modelCatalogPath(agentInstanceId: string): string {
		return path.join(this.runtimeRoot, "model-catalog", `${agentInstanceId}.json`);
	}

	private toolInventoryPath(agentInstanceId: string): string {
		return path.join(this.runtimeRoot, "tool-inventory", `${agentInstanceId}.json`);
	}

	async getModelCatalog(input: AgentInstanceLocator): Promise<SpecialModelCatalogSnapshot | null> {
		const agent = await this.resolve(input);
		try {
			return parseSpecialModelCatalogSnapshot(JSON.parse(await readFile(this.modelCatalogPath(agent.id), "utf8")));
		} catch (error) {
			if (isRecord(error) && error.code === "ENOENT") return null;
			throw error;
		}
	}

	async getToolInventory(input: AgentInstanceLocator): Promise<AgentToolInventorySnapshot | null> {
		const agent = await this.resolve(input);
		try {
			return parseAgentToolInventorySnapshot(JSON.parse(await readFile(this.toolInventoryPath(agent.id), "utf8")));
		} catch (error) {
			if (isRecord(error) && error.code === "ENOENT") return null;
			throw error;
		}
	}

	/**
	 * Pi 1.0.1 的 RPC 不返回 session.cacheWarmingStatus，只通过扩展事件暴露每次决策。
	 * 扩展把最近一次决策写到 runtimeRoot/cache-warming/<agent>.json，这里读取后并入会话统计。
	 */
	private cacheWarmingStatusPath(agentInstanceId: string): string {
		return path.join(this.runtimeRoot, "cache-warming", `${agentInstanceId}.json`);
	}

	private async readCacheWarmingStatus(agent: StoredAgentInstance): Promise<AgentSessionStats["cacheWarming"]> {
		const settings = await this.settingsStore.getCacheWarmingSettings();
		let decision: CacheWarmingDecisionSummary | null = null;
		try {
			decision = parseCacheWarmingDecision(
				JSON.parse(await readFile(this.cacheWarmingStatusPath(agent.id), "utf8")),
			);
		} catch {
			decision = null;
		}
		return { ...settings, decision };
	}

	async getDiagnosticsAgentSnapshot(locator?: AgentInstanceLocator): Promise<DiagnosticsAgentSnapshot | null> {
		if (!locator) return null;
		const agent = await this.resolve(locator);
		const process = this.processes.get(agent.id);
		let state: Record<string, unknown> | null = null;
		let stats: AgentSessionStats | null = null;
		if (process?.isRunning) {
			try {
				const stateResponse = await process.getState();
				state = isRecord(stateResponse.data) ? stateResponse.data : null;
			} catch (error) {
				this.recordDiagnosticsError("agent-state", error);
			}
			try {
				stats = parseAgentSessionStats(await process.getSessionStats());
			} catch (error) {
				this.recordDiagnosticsError("agent-session-stats", error);
			}
		}
		const selectedSessionId = await readSelectedSessionId(agent.sessionDirectory);
		const stateSessionFile = typeof state?.sessionFile === "string" ? state.sessionFile : null;
		const sessionFile =
			stateSessionFile ??
			(selectedSessionId ? await findSessionFileById(agent.sessionDirectory, selectedSessionId) : null);
		const sessionSummary = sessionFile
			? await readSessionFileSummary(
					sessionFile,
					selectedSessionId ?? (typeof state?.sessionId === "string" ? state.sessionId : ""),
				)
			: null;
		return {
			locator,
			status: agent.status,
			sessionDirectory: agent.sessionDirectory,
			sessionFile,
			sessionSummary,
			state,
			stats,
		};
	}

	getRuntimeStats(): RuntimeStats {
		const memory = process.memoryUsage();
		return {
			piProcessCount: this.sessionProcesses.size,
			currentProcessCount: this.processes.size,
			mainHeapUsedBytes: memory.heapUsed,
			mainRssBytes: memory.rss,
		};
	}

	getRecentDiagnosticsErrors(): DiagnosticsErrorEntry[] {
		return [...this.recentDiagnosticsErrors];
	}

	async forkSession(input: ForkAgentSessionInput): Promise<ForkAgentSessionResult> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		const result = await process.forkAt(input.entryId);
		if (!result.cancelled) {
			await this.rekeySessionProcess(agent, process);
			await this.persistCurrentSession(agent, process);
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "agent_history", entries: await this.historyEntries(process) },
			});
		}
		return {
			selectedText: result.text,
			cancelled: result.cancelled,
			snapshot: await this.sessionSnapshot(process),
		};
	}

	async shareSession(input: AgentInstanceLocator): Promise<ShareAgentSessionResult> {
		const agent = await this.resolve(input);
		const rpcProcess = await this.ensureProcess(agent);
		const stateResponse = await rpcProcess.getState();
		const state = isRecord(stateResponse.data) ? stateResponse.data : {};
		const sessionFile = typeof state.sessionFile === "string" ? state.sessionFile : "";
		if (!sessionFile) throw new Error("当前 Session 没有可分享的 JSONL 文件");

		const tempDir = await mkdtemp(path.join(tmpdir(), "codepiddy-share-"));
		try {
			const htmlFile = path.join(tempDir, "session.html");
			await rpcProcess.exportHtml(htmlFile);
			const packageDir = bundledPiPackageDir(this.repositoryRoot);
			const helperPath = app.isPackaged
				? path.join(this.repositoryRoot, "extensions", "pi-share-helper.mjs")
				: path.join(app.getAppPath(), "dist", "runtime-extensions", "pi-share-helper.mjs");
			const nodeExecutable = process.env.CODEPIDDY_NODE_EXECUTABLE ?? (app.isPackaged ? process.execPath : "node");
			const githubCliPath = await this.settingsStore.getGitHubCliPath();
			const destination = await this.settingsStore.getSessionShareDestination();
			const args = [
				helperPath,
				"--package-dir",
				packageDir,
				"--agent-dir",
				resolvePiAgentDir(),
				"--session-file",
				sessionFile,
				"--html-file",
				htmlFile,
				"--cwd",
				agent.projectRoot,
				"--destination",
				destination,
				...(githubCliPath ? ["--gh-path", githubCliPath] : []),
			];
			return await new Promise<ShareAgentSessionResult>((resolve, reject) => {
				const child = spawn(nodeExecutable, args, {
					cwd: this.repositoryRoot,
					env: {
						...process.env,
						ELECTRON_RUN_AS_NODE: "1",
						PI_PACKAGE_DIR: packageDir,
					},
					stdio: ["ignore", "pipe", "pipe"],
					windowsHide: true,
				});
				let stdout = "";
				let stderr = "";
				child.stdout.on("data", (chunk: Buffer) => {
					stdout = `${stdout}${chunk.toString("utf8")}`.slice(-128 * 1024);
				});
				child.stderr.on("data", (chunk: Buffer) => {
					stderr = `${stderr}${chunk.toString("utf8")}`.slice(-128 * 1024);
				});
				child.once("error", reject);
				child.once("exit", (code) => {
					const lastLine = stdout
						.split(/\r?\n/)
						.map((line) => line.trim())
						.filter(Boolean)
						.at(-1);
					if (code !== 0) {
						reject(new Error(stderr.trim() || "分享会话失败"));
						return;
					}
					try {
						const parsed = JSON.parse(lastLine ?? "") as ShareAgentSessionResult;
						if (
							(parsed.provider !== "radius" && parsed.provider !== "github") ||
							typeof parsed.viewerUrl !== "string" ||
							!parsed.viewerUrl
						) {
							throw new Error("分享服务返回的数据无效");
						}
						resolve(parsed);
					} catch (error) {
						reject(error instanceof Error ? error : new Error("分享服务返回的数据无效"));
					}
				});
			});
		} finally {
			await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
		}
	}

	async reset(input: ResetAgentInput): Promise<ProjectSummary> {
		const agent = await this.resolve(input);
		if (path.resolve(agent.projectRoot) !== path.resolve(input.projectRoot)) throw new Error("项目路径不匹配");
		if (path.resolve(agent.workItemDirectory) !== path.resolve(input.workItemDirectory)) {
			throw new Error("Work Item 路径不匹配");
		}
		if (agent.lane !== input.lane) throw new Error("Work Item Lane 不匹配");
		const processes = this.processesForAgent(agent.id);
		this.processes.delete(agent.id);
		this.processAgents.delete(agent.id);
		this.activeSessionPaths.delete(agent.id);
		this.pendingExtensionUiRequests.delete(agent.id);
		this.runtimeDiagnostics.delete(agent.id);
		for (const [key, process] of [...this.sessionProcesses]) {
			if (!key.startsWith(`${agent.id}\u0000`)) continue;
			this.sessionProcesses.delete(key);
			this.pendingSessionUiRequests.delete(process);
		}
		await Promise.all(processes.map((process) => process.stop().catch(() => undefined)));
		if (agent.role !== "requirement-analysis") await this.writeLeases.release(agent.projectId, agent.id);
		await this.registry.reset(input);
		return this.decorate(await openProject(input.projectRoot));
	}

	async respondToExtensionUi(input: ExtensionUiResponseInput): Promise<void> {
		const queued = this.pendingExtensionUiRequests.get(input.agentInstanceId);
		const pending = queued?.find((request) => request.requestId === input.requestId);
		if (!pending) return;
		const process = this.processes.get(input.agentInstanceId);
		if (!process) {
			this.pendingExtensionUiRequests.delete(input.agentInstanceId);
			return;
		}
		if (input.cancelled !== true) {
			if (pending.method === "select" && (input.value === undefined || !pending.options.includes(input.value))) {
				throw new Error("Extension UI 选择值不在允许选项中");
			}
			if (pending.method === "confirm" && typeof input.confirmed !== "boolean") {
				throw new Error("确认请求必须提交布尔值");
			}
			if ((pending.method === "input" || pending.method === "editor") && input.value === undefined) {
				throw new Error("Extension UI 输入请求缺少 value");
			}
		}
		await process.respondToExtensionUi({
			id: input.requestId,
			...(input.value === undefined ? {} : { value: input.value }),
			...(input.confirmed === undefined ? {} : { confirmed: input.confirmed }),
			...(input.cancelled === undefined ? {} : { cancelled: input.cancelled }),
		});
		const remaining = removePendingExtensionRequest(
			this.pendingExtensionUiRequests.get(input.agentInstanceId),
			input.requestId,
		);
		if (remaining.length > 0) this.pendingExtensionUiRequests.set(input.agentInstanceId, remaining);
		else this.pendingExtensionUiRequests.delete(input.agentInstanceId);
		const sessionRemaining = removePendingExtensionRequest(
			this.pendingSessionUiRequests.get(process),
			input.requestId,
		);
		if (sessionRemaining.length > 0) this.pendingSessionUiRequests.set(process, sessionRemaining);
		else this.pendingSessionUiRequests.delete(process);
	}

	async getPendingExtensionUiRequest(input: AgentInstanceLocator): Promise<PendingExtensionUiRequest | null> {
		await this.resolve(input);
		return firstPendingExtensionRequest(this.pendingExtensionUiRequests.get(input.agentInstanceId));
	}

	async abort(input: AgentInstanceLocator): Promise<void> {
		const process = this.processes.get(input.agentInstanceId);
		const pending = firstPendingExtensionRequest(this.pendingExtensionUiRequests.get(input.agentInstanceId));
		if (process && pending) {
			await process.respondToExtensionUi({ id: pending.requestId, cancelled: true });
			this.pendingExtensionUiRequests.delete(input.agentInstanceId);
			this.pendingSessionUiRequests.delete(process);
		}
		if (process) await process.abort();
	}

	async reconnect(input: AgentInstanceLocator): Promise<void> {
		const agent = await this.resolve(input);
		this.broadcast({
			agentInstanceId: agent.id,
			projectId: agent.projectId,
			workItemId: agent.workItemId,
			role: agent.role,
			event: { type: "process_recovery_start", attempt: 1, manual: true },
		});
		const current = this.processes.get(agent.id);
		// 在停掉旧进程之前记下它当前所在会话；重连要恢复的就是这个会话，
		// 不能走 --continue（会跳到同目录最近修改的会话，当前看的旧会话会被顶掉）。
		let resumeSessionPath = current ? (this.runtimeSessionByProcess.get(current)?.sessionPath ?? "") : "";
		if (current && !resumeSessionPath) {
			try {
				const stateResponse = await current.getState();
				const state = isRecord(stateResponse.data) ? stateResponse.data : {};
				if (typeof state.sessionFile === "string" && state.sessionFile) {
					resumeSessionPath = path.resolve(state.sessionFile);
				}
			} catch {}
		}
		const pending = firstPendingExtensionRequest(this.pendingExtensionUiRequests.get(agent.id));
		if (current && pending) await current.respondToExtensionUi({ id: pending.requestId, cancelled: true });
		this.pendingExtensionUiRequests.delete(agent.id);
		this.processes.delete(agent.id);
		this.processAgents.delete(agent.id);
		if (current) await current.stop();
		if (agent.role !== "requirement-analysis") await this.writeLeases.release(agent.projectId, agent.id);
		try {
			const process = resumeSessionPath
				? await this.ensureSessionProcess(agent, resumeSessionPath)
				: await this.ensureProcess(agent);
			await this.persistCurrentSession(agent, process);
			await this.registry.setStatus(agent, "idle");
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "process_recovered", manual: true },
			});
		} catch (error) {
			await this.registry.setStatus(agent, "failed");
			throw error;
		}
	}

	async compact(input: AgentInstanceLocator): Promise<void> {
		try {
			await (await this.ensureProcess(await this.resolve(input))).compact();
		} catch (error) {
			if (!isCompactionCancellationError(error)) throw error;
		}
	}

	async invokeBuiltinCommand(input: InvokeAgentBuiltinCommandInput): Promise<AgentBuiltinCommandResult> {
		const agent = await this.resolve(input);
		const process = await this.ensureProcess(agent);
		const args = input.args.trim();
		const broadcastHistory = async (): Promise<void> => {
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "agent_history", entries: await this.historyEntries(process) },
			});
		};
		if (input.name === "compact") {
			return compactSessionCommand((customInstructions) => process.compact(customInstructions), args || undefined);
		}
		if (input.name === "clone") {
			await process.cloneCurrentSession();
			await this.rekeySessionProcess(agent, process);
			await this.persistCurrentSession(agent, process);
			await broadcastHistory();
			return { message: "已克隆当前 Pi Session。", sessionReset: true };
		}
		if (input.name === "copy") {
			const copiedText = await process.getLastAssistantText();
			if (!copiedText) return { message: "当前 Session 还没有可复制的 Assistant 消息。" };
			return { copiedText, message: "已复制最后一条 Assistant 消息。" };
		}
		if (input.name === "name") {
			if (!args) {
				const stateResponse = await process.getState();
				const state = isRecord(stateResponse.data) ? stateResponse.data : {};
				const sessionName = typeof state.sessionName === "string" ? state.sessionName.trim() : "";
				return {
					message: sessionName ? `当前 Session 名称：${sessionName}` : "当前 Session 尚未命名。",
				};
			}
			await process.setSessionName(args);
			return { message: `Session 已命名为：${args}` };
		}
		if (input.name === "new") {
			const result = await process.newSession();
			if (result.cancelled) return { message: "创建新 Session 已取消。" };
			await this.persistCurrentSession(agent, process);
			await broadcastHistory();
			return { message: "已创建新的 Pi Session。", sessionReset: true };
		}
		if (input.name === "resume") {
			let sessionPath = args;
			if (!sessionPath) {
				const selected = await dialog.showOpenDialog({
					title: "恢复 Pi Session",
					properties: ["openFile"],
					filters: [{ name: "Pi Session", extensions: ["jsonl"] }],
				});
				sessionPath = selected.filePaths[0] ?? "";
				if (selected.canceled || !sessionPath) return { message: "恢复 Session 已取消。" };
			}
			const result = await process.switchSession(sessionPath);
			if (result.cancelled) return { message: "恢复 Session 已取消。" };
			await this.persistCurrentSession(agent, process);
			await broadcastHistory();
			return {
				message: `已恢复 Pi Session：${sessionPath}`,
				sessionReset: true,
			};
		}
		if (input.name === "export") {
			if (args.toLowerCase().endsWith(".jsonl")) {
				const stateResponse = await process.getState();
				const state = isRecord(stateResponse.data) ? stateResponse.data : {};
				if (typeof state.sessionFile !== "string") throw new Error("当前 Session 没有可导出的 JSONL 文件");
				const destination = path.resolve(agent.projectRoot, args);
				await copyFile(state.sessionFile, destination);
				shell.showItemInFolder(destination);
				return { message: `Session 已导出：${destination}` };
			}
			const exportedPath = await process.exportHtml(args || undefined);
			shell.showItemInFolder(exportedPath);
			return { message: `Session 已导出：${exportedPath}` };
		}
		if (input.name === "trust") {
			return { message: "项目信任由 CodePIddy 客户端设置页维护；修改后需要重启当前 Agent 才会重新加载项目资源。" };
		}
		if (input.name === "changelog") {
			const [desktopManifestText, piManifestText] = await Promise.all([
				readFile(path.join(this.repositoryRoot, "packages", "codepiddy-desktop", "package.json"), "utf8"),
				readFile(path.join(bundledPiPackageDir(this.repositoryRoot), "package.json"), "utf8"),
			]);
			const desktopManifest = JSON.parse(desktopManifestText) as { version?: string };
			const piManifest = JSON.parse(piManifestText) as { version?: string };
			return {
				message: `CodePIddy ${desktopManifest.version ?? "unknown"}\nPi Coding Agent ${piManifest.version ?? "unknown"}\n\nPi 内置 runtime 不随 npm 包携带 CHANGELOG；最新版本说明请查看 https://pi.dev/changelog。`,
			};
		}
		if (input.name === "hotkeys") {
			return {
				message:
					"CodePIddy 快捷键：Enter 发送；Shift+Enter 换行；Esc 中断当前 Agent 或关闭弹窗；模型选择器中使用 ↑/↓ 和 Enter。",
			};
		}
		if (input.name === "quit") {
			setTimeout(() => app.quit(), 100);
			return { message: "正在退出 CodePIddy。" };
		}
		if (input.name === "reload") {
			// 原本靠私有 `reload` 命令让 Pi 原地重载 Extensions/Skills/Prompts。
			// 补丁删除后改走重启：Pi 以 `--session-dir <agent.sessions> --continue`
			// 启动，每个 Agent 的会话目录独立，所以重启后 `--continue` 恢复的正是
			// 当前这个会话。
			//
			// 代价是进行中的回复会随进程一起没了，所以先做空闲门禁：只在 Agent 空闲时重启。
			// 这不是可有可无的体验优化 —— 即便用原生 `reload()`，它内部也会
			// `emitSessionShutdownEvent` + `_buildRuntime` 拆掉重建运行时，中途调用一样不安全。
			if (agent.status === "running" || agent.status === "waiting") {
				throw new Error("Agent 正在输出或等待授权，此时重启会丢掉当前回复。请先停止它再执行 /reload。");
			}
			await this.reconnect(input);
			return { message: "Pi 已重启，Extensions、Skills、Prompts 和 Context 已重新加载。", commandsChanged: true };
		}
		throw new Error(`当前桌面客户端不支持 Pi 内置命令：/${input.name}`);
	}

	private async resolve(locator: AgentInstanceLocator): Promise<StoredAgentInstance> {
		const agent = await this.registry.get(locator.projectId, locator.workItemId, locator.role);
		if (!agent || agent.id !== locator.agentInstanceId) throw new Error("Agent instance not found");
		return agent;
	}

	private async ensureProcess(agent: StoredAgentInstance): Promise<PiRpcProcess> {
		const existing = this.processes.get(agent.id);
		if (existing?.isRunning) return existing;
		if (existing) {
			this.processes.delete(agent.id);
			this.processAgents.delete(agent.id);
		}
		return this.processStarts.run(agent.id, async () => {
			// 进程不在时不要直接 --continue：那会恢复同目录最近的会话，用户当前选的旧会话会被
			// 最近会话顶掉（手动重连、重启后激活、进程死后 prompt 走这里时都会串会话）。
			// 先按已持久化的选中会话 id 找文件，找不到才回落到 --continue 的原行为。
			const selectedSessionId = await readSelectedSessionId(agent.sessionDirectory);
			const selectedPath = selectedSessionId
				? await findSessionFileById(agent.sessionDirectory, selectedSessionId)
				: null;
			return this.startProcess(agent, selectedPath ?? undefined);
		});
	}

	/**
	 * Re-point the process maps at the process's actual current session file.
	 * fork/new/switch run inside the same Pi process, so without this the map
	 * keeps keying the process under the previous session's path.
	 */
	private async rekeySessionProcess(agent: StoredAgentInstance, process: PiRpcProcess): Promise<void> {
		try {
			const stateResponse = await process.getState();
			const state = isRecord(stateResponse.data) ? stateResponse.data : {};
			const sessionFile =
				typeof state.sessionFile === "string" && state.sessionFile ? path.resolve(state.sessionFile) : "";
			const record = this.runtimeSessionByProcess.get(process);
			if (!sessionFile) {
				// Unknown current file: clear the path so event routing falls back to
				// "is this the agent's current process" instead of the stale start-up path.
				if (record) record.sessionPath = "";
				return;
			}
			if (record) {
				record.sessionPath = sessionFile;
				record.sessionId = typeof state.sessionId === "string" ? state.sessionId : record.sessionId;
			}
			for (const [key, mapped] of [...this.sessionProcesses.entries()]) {
				if (mapped === process) this.sessionProcesses.delete(key);
			}
			this.sessionProcesses.set(this.sessionProcessKey(agent.id, sessionFile), process);
			this.activeSessionPaths.set(agent.id, sessionPathKey(sessionFile));
		} catch {
			// The verify-on-reuse path in ensureSessionProcess covers a failed rekey.
			// Clear the frozen start-up path for the same fallback reason as above:
			// a stale path makes every later event look like it belongs to a
			// background session and nothing is broadcast (fork-then-silence bug).
			const record = this.runtimeSessionByProcess.get(process);
			if (record) record.sessionPath = "";
		}
	}

	private async ensureSessionProcess(
		agent: StoredAgentInstance,
		sessionPath: string,
		cwdOverride?: string,
	): Promise<PiRpcProcess> {
		const key = this.sessionProcessKey(agent.id, sessionPath);
		const existing = this.sessionProcesses.get(key);
		if (existing?.isRunning) {
			// A Pi process can change its current session in place (fork / new /
			// switch inside the same process), leaving this map key pointing at a
			// process whose actual session file is a different one. Reusing it here
			// would show the forked (truncated) history for the original session.
			const stateResponse = await existing.getState().catch(() => null);
			const state = isRecord(stateResponse?.data) ? stateResponse.data : {};
			const actualPath =
				typeof state.sessionFile === "string" && state.sessionFile ? path.resolve(state.sessionFile) : "";
			if (!actualPath || sessionPathKey(actualPath) === sessionPathKey(sessionPath)) return existing;
			this.sessionProcesses.delete(key);
		} else if (existing) {
			this.sessionProcesses.delete(key);
		}
		const startKey = cwdOverride ? `${key}\u0000cwd:${sessionPathKey(cwdOverride)}` : key;
		return this.processStarts.run(startKey, () => this.startProcess(agent, sessionPath, cwdOverride));
	}

	private async persistCurrentSession(agent: StoredAgentInstance, process: PiRpcProcess): Promise<void> {
		const stateResponse = await process.getState();
		const state = isRecord(stateResponse.data) ? stateResponse.data : {};
		const sessionId = typeof state.sessionId === "string" ? state.sessionId : "";
		const sessionFile = typeof state.sessionFile === "string" ? state.sessionFile : "";
		const header = sessionId && sessionFile ? await readSessionHeader(sessionFile).catch(() => null) : null;
		await writeSelectedSessionId(agent.sessionDirectory, header?.sessionId === sessionId ? sessionId : null);
	}

	private async startProcess(
		agent: StoredAgentInstance,
		requestedSessionPath?: string,
		cwdOverride?: string,
	): Promise<PiRpcProcess> {
		const packaged = app.isPackaged;
		const externalCli = Boolean(process.env.CODEPIDDY_PI_CLI);
		const compiledRuntime = packaged || !externalCli;
		const extensionRoot = packaged
			? path.join(this.repositoryRoot, "extensions")
			: path.join(app.getAppPath(), "dist", "runtime-extensions");
		const cliPath = process.env.CODEPIDDY_PI_CLI ?? bundledPiCliPath(this.repositoryRoot);
		const nodeExecutable = process.env.CODEPIDDY_NODE_EXECUTABLE ?? (packaged ? process.execPath : "node");
		const extensionArgs = [
			"--extension",
			compiledRuntime
				? path.join(extensionRoot, "review.js")
				: path.join(this.repositoryRoot, "packages", "codepiddy-review-extension", "index.ts"),
			"--extension",
			compiledRuntime
				? path.join(extensionRoot, "retry.js")
				: path.join(this.repositoryRoot, "packages", "codepiddy-retry-extension", "index.ts"),
			"--extension",
			compiledRuntime
				? path.join(extensionRoot, "cache-warming.js")
				: path.join(this.repositoryRoot, "packages", "codepiddy-cache-warming-extension", "index.ts"),
			"--extension",
			compiledRuntime
				? path.join(extensionRoot, "model-catalog.js")
				: path.join(this.repositoryRoot, "packages", "codepiddy-model-catalog-extension", "index.ts"),
		];
		const rpc = new PiRpcProcess({
			command: nodeExecutable,
			cwd: agent.projectRoot,
			env: {
				...(packaged ? { ELECTRON_RUN_AS_NODE: "1" } : {}),
				...(await this.settingsStore.getProviderEnv()),
				...(await this.settingsStore.getMcpEnv()),
				TSX_TSCONFIG_PATH: path.join(this.repositoryRoot, "tsconfig.json"),
				...(compiledRuntime ? { PI_PACKAGE_DIR: bundledPiPackageDir(this.repositoryRoot) } : {}),
				// shellPath 不走环境变量：Pi 原生从 settings.json 读，AppSettingsStore.setShellPath
				// 已写进 PI_CODING_AGENT_DIR/settings.json。曾经传的 PI_SHELL_PATH 需要 Pi 源码里的
				// 私有补丁，用户从 npm 升级 Pi 后失效且无人察觉。
				CODEPIDDY_CACHE_WARMING_STATUS_PATH: this.cacheWarmingStatusPath(agent.id),
				CODEPIDDY_MODEL_CATALOG_PATH: this.modelCatalogPath(agent.id),
				CODEPIDDY_TOOL_INVENTORY_PATH: this.toolInventoryPath(agent.id),
			},
			args:
				requestedSessionPath && cwdOverride
					? [
							...(compiledRuntime
								? []
								: [
										"--import",
										pathToFileURL(path.join(this.repositoryRoot, "node_modules", "tsx", "dist", "loader.mjs"))
											.href,
									]),
							path.join(extensionRoot, "pi-session-rpc-helper.mjs"),
							"--package-dir",
							bundledPiPackageDir(this.repositoryRoot),
							"--agent-dir",
							resolvePiAgentDir(),
							"--cwd",
							cwdOverride,
							"--session-path",
							requestedSessionPath,
							...extensionArgs,
							"--append-system-prompt",
							TOOL_FAILURE_RECOVERY_PROMPT,
						]
					: [
							...(compiledRuntime
								? [cliPath]
								: [
										"--import",
										pathToFileURL(path.join(this.repositoryRoot, "node_modules", "tsx", "dist", "loader.mjs"))
											.href,
										cliPath,
									]),
							"--mode",
							"rpc",
							...(requestedSessionPath ? ["--session", requestedSessionPath] : ["--continue"]),
							...extensionArgs,
							"--append-system-prompt",
							TOOL_FAILURE_RECOVERY_PROMPT,
						],
		});
		const runtimeSession = {
			sessionPath: requestedSessionPath ? path.resolve(requestedSessionPath) : "",
			sessionId: "",
		};
		this.runtimeSessionByProcess.set(rpc, runtimeSession);
		const broadcastSessionActivity = (activity: PiSessionActivity): void => {
			if (!runtimeSession.sessionPath) return;
			const key = sessionPathKey(runtimeSession.sessionPath);
			this.sessionActivities.set(key, activity);
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				...(runtimeSession.sessionId ? { piSessionId: runtimeSession.sessionId } : {}),
				piSessionPath: runtimeSession.sessionPath,
				event: { type: "pi_session_status", status: activity },
			});
		};
		rpc.onEvent((event) => {
			const active =
				this.processes.get(agent.id) === rpc &&
				(!runtimeSession.sessionPath ||
					this.activeSessionPaths.get(agent.id) === sessionPathKey(runtimeSession.sessionPath));
			if (event.type === "runtime_diagnostic" && isRecord(event.diagnostic)) {
				const diagnostic = event.diagnostic;
				if (
					(diagnostic.source === "models" || diagnostic.source === "runtime") &&
					(diagnostic.level === "info" || diagnostic.level === "warning" || diagnostic.level === "error") &&
					typeof diagnostic.message === "string" &&
					typeof diagnostic.createdAt === "string"
				) {
					const current = this.runtimeDiagnostics.get(agent.id) ?? [];
					if (
						!current.some((entry) => entry.source === diagnostic.source && entry.message === diagnostic.message)
					) {
						this.runtimeDiagnostics.set(agent.id, [
							...current,
							{
								source: diagnostic.source,
								level: diagnostic.level,
								message: diagnostic.message,
								createdAt: diagnostic.createdAt,
							},
						]);
					}
				}
			}
			if (
				event.type === "extension_ui_request" &&
				typeof event.id === "string" &&
				(event.method === "select" ||
					event.method === "confirm" ||
					event.method === "input" ||
					event.method === "editor")
			) {
				const pendingRequest: PendingExtensionUiRequest = {
					agentInstanceId: agent.id,
					projectId: agent.projectId,
					workItemId: agent.workItemId,
					role: agent.role,
					requestId: event.id,
					method: event.method,
					title: typeof event.title === "string" ? event.title : "需要确认",
					message: typeof event.message === "string" ? event.message : "",
					options: Array.isArray(event.options)
						? event.options.filter((option): option is string => typeof option === "string")
						: [],
					placeholder: typeof event.placeholder === "string" ? event.placeholder : "",
					prefill: typeof event.prefill === "string" ? event.prefill : "",
					createdAt: new Date().toISOString(),
				};
				this.pendingSessionUiRequests.set(
					rpc,
					appendPendingExtensionRequest(this.pendingSessionUiRequests.get(rpc), pendingRequest),
				);
				if (active) {
					this.pendingExtensionUiRequests.set(
						agent.id,
						appendPendingExtensionRequest(this.pendingExtensionUiRequests.get(agent.id), pendingRequest),
					);
				}
			}
			if (active) {
				this.broadcast({
					agentInstanceId: agent.id,
					projectId: agent.projectId,
					workItemId: agent.workItemId,
					role: agent.role,
					...(runtimeSession.sessionId ? { piSessionId: runtimeSession.sessionId } : {}),
					...(runtimeSession.sessionPath ? { piSessionPath: runtimeSession.sessionPath } : {}),
					event,
				});
			}
			if (event.type === "agent_start" || event.type === "turn_start" || event.type === "tool_execution_start") {
				broadcastSessionActivity("running");
				if (agent.role !== "requirement-analysis") void this.writeLeases.heartbeat(agent.projectId, agent.id);
			}
			if (event.type === "compaction_start") {
				broadcastSessionActivity("compacting");
				if (active) void this.registry.setStatus(agent, "running");
			}
			if (event.type === "agent_settled") {
				broadcastSessionActivity("idle");
				this.pendingSessionUiRequests.delete(rpc);
				if (active) this.pendingExtensionUiRequests.delete(agent.id);
				if (active) void this.registry.setStatus(agent, "idle");
				if (agent.role !== "requirement-analysis") void this.writeLeases.release(agent.projectId, agent.id);
			} else if (
				event.type === "extension_ui_request" &&
				(event.method === "select" ||
					event.method === "confirm" ||
					event.method === "input" ||
					event.method === "editor")
			) {
				broadcastSessionActivity("waiting");
				if (active) void this.registry.setStatus(agent, "waiting");
			} else if (event.type === "compaction_end") {
				const activity = event.willRetry === true ? "running" : "idle";
				broadcastSessionActivity(activity);
				if (active) void this.registry.setStatus(agent, activity === "running" ? "running" : "idle");
			} else if (event.type === "process_error" || event.type === "process_exit") {
				this.pendingSessionUiRequests.delete(rpc);
				if (active) this.pendingExtensionUiRequests.delete(agent.id);
				if (runtimeSession.sessionPath) {
					this.sessionProcesses.delete(this.sessionProcessKey(agent.id, runtimeSession.sessionPath));
					if (event.expected !== true) broadcastSessionActivity("failed");
				}
				if (event.expected === true) return;
				if (typeof event.error === "string" && event.error)
					this.recordDiagnosticsError("agent-process", event.error);
				if (!active) return;
				this.processes.delete(agent.id);
				this.processAgents.delete(agent.id);
				this.activeSessionPaths.delete(agent.id);
				if (agent.role !== "requirement-analysis") void this.writeLeases.release(agent.projectId, agent.id);
				if (event.type === "process_error") void rpc.stop().catch(() => undefined);
				void this.recoverProcess(agent, runtimeSession.sessionPath || undefined);
			}
		});
		this.runtimeDiagnostics.delete(agent.id);
		try {
			await rpc.start();
			const stateResponse = await rpc.getState();
			const state = isRecord(stateResponse.data) ? stateResponse.data : {};
			runtimeSession.sessionId = typeof state.sessionId === "string" ? state.sessionId : "";
			runtimeSession.sessionPath =
				typeof state.sessionFile === "string" && state.sessionFile
					? path.resolve(state.sessionFile)
					: runtimeSession.sessionPath;
			if (runtimeSession.sessionPath) {
				this.sessionProcesses.set(this.sessionProcessKey(agent.id, runtimeSession.sessionPath), rpc);
				this.activeSessionPaths.set(agent.id, sessionPathKey(runtimeSession.sessionPath));
				broadcastSessionActivity(
					state.isCompacting === true ? "compacting" : state.isStreaming === true ? "running" : "idle",
				);
			}
			this.processes.set(agent.id, rpc);
			this.processAgents.set(agent.id, agent);
			const entries = await this.historyEntries(rpc);
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				...(runtimeSession.sessionId ? { piSessionId: runtimeSession.sessionId } : {}),
				...(runtimeSession.sessionPath ? { piSessionPath: runtimeSession.sessionPath } : {}),
				event: { type: "agent_history", entries },
			});
			return rpc;
		} catch (error) {
			this.recordDiagnosticsError("agent-process-start", error);
			if (this.processes.get(agent.id) === rpc) this.processes.delete(agent.id);
			this.processAgents.delete(agent.id);
			if (runtimeSession.sessionPath)
				this.sessionProcesses.delete(this.sessionProcessKey(agent.id, runtimeSession.sessionPath));
			await rpc.stop().catch(() => undefined);
			throw error;
		}
	}

	private async recoverProcess(agent: StoredAgentInstance, sessionPath?: string): Promise<void> {
		for (let attempt = 1; attempt <= 2; attempt++) {
			this.broadcast({
				agentInstanceId: agent.id,
				projectId: agent.projectId,
				workItemId: agent.workItemId,
				role: agent.role,
				event: { type: "process_recovery_start", attempt, maxAttempts: 2, manual: false },
			});
			await new Promise((resolve) => setTimeout(resolve, attempt * 750));
			if (this.processes.get(agent.id)?.isRunning) return;
			try {
				if (sessionPath) await this.ensureSessionProcess(agent, sessionPath);
				else await this.ensureProcess(agent);
				await this.registry.setStatus(agent, "idle");
				this.broadcast({
					agentInstanceId: agent.id,
					projectId: agent.projectId,
					workItemId: agent.workItemId,
					role: agent.role,
					event: { type: "process_recovered", attempt, manual: false },
				});
				return;
			} catch (error) {
				this.recordDiagnosticsError("agent-process-recovery", error);
				this.broadcast({
					agentInstanceId: agent.id,
					projectId: agent.projectId,
					workItemId: agent.workItemId,
					role: agent.role,
					event: {
						type: "process_recovery_failed",
						attempt,
						maxAttempts: 2,
						error: error instanceof Error ? error.message : String(error),
					},
				});
			}
		}
		await this.registry.setStatus(agent, "failed");
	}

	private processesForAgent(agentId: string): PiRpcProcess[] {
		const prefix = `${agentId}\u0000`;
		const result = new Set<PiRpcProcess>();
		const active = this.processes.get(agentId);
		if (active) result.add(active);
		for (const [key, process] of this.sessionProcesses) {
			if (key.startsWith(prefix)) result.add(process);
		}
		return [...result];
	}

	async removeWorkItem(projectId: string, workItemId: string): Promise<void> {
		const agents = [...this.processAgents.entries()].filter(
			([, agent]) => agent.projectId === projectId && agent.workItemId === workItemId,
		);
		await Promise.all(
			agents.map(async ([agentId, agent]) => {
				const processes = this.processesForAgent(agentId);
				this.clearSessionActivitiesForAgent(agentId);
				this.processes.delete(agentId);
				this.processAgents.delete(agentId);
				this.activeSessionPaths.delete(agentId);
				this.pendingExtensionUiRequests.delete(agentId);
				for (const [key] of [...this.sessionProcesses]) {
					if (key.startsWith(`${agentId}\u0000`)) this.sessionProcesses.delete(key);
				}
				await Promise.all(
					processes.map((process) => {
						this.pendingSessionUiRequests.delete(process);
						return process.stop().catch(() => undefined);
					}),
				);
				if (agent.role !== "requirement-analysis") await this.writeLeases.release(projectId, agentId);
			}),
		);
		await this.registry.deleteWorkItem(projectId, workItemId);
	}

	async stopProject(projectId: string): Promise<void> {
		const agentIds = [...this.processAgents.entries()]
			.filter(([, agent]) => agent.projectId === projectId)
			.map(([agentId]) => agentId);
		await Promise.all(
			agentIds.map(async (agentId) => {
				const processes = this.processesForAgent(agentId);
				this.clearSessionActivitiesForAgent(agentId);
				this.processes.delete(agentId);
				this.processAgents.delete(agentId);
				this.activeSessionPaths.delete(agentId);
				this.pendingExtensionUiRequests.delete(agentId);
				for (const [key] of [...this.sessionProcesses]) {
					if (key.startsWith(`${agentId}\u0000`)) this.sessionProcesses.delete(key);
				}
				await Promise.all(
					processes.map((process) => {
						this.pendingSessionUiRequests.delete(process);
						return process.stop().catch(() => undefined);
					}),
				);
				await this.writeLeases.release(projectId, agentId);
			}),
		);
	}

	async stopAll(): Promise<void> {
		const entries = [...this.processes.entries()];
		const processAgentIds = new Map<PiRpcProcess, string>();
		for (const [agentId, process] of entries) processAgentIds.set(process, agentId);
		for (const [key, process] of this.sessionProcesses) {
			const agentId = key.slice(0, key.indexOf("\u0000"));
			if (agentId) processAgentIds.set(process, agentId);
		}
		const allProcesses = [...processAgentIds.keys()];
		for (const agentId of new Set(processAgentIds.values())) this.clearSessionActivitiesForAgent(agentId);
		this.processes.clear();
		this.sessionProcesses.clear();
		this.activeSessionPaths.clear();
		this.processAgents.clear();
		this.pendingExtensionUiRequests.clear();
		this.pendingSessionUiRequests.clear();
		await Promise.all(
			allProcesses.map(async (process) => {
				await process.stop();
				const agentId = processAgentIds.get(process);
				if (!agentId) return;
				for (const project of await this.registry.listAgentLocations(agentId)) {
					await this.writeLeases.release(project.projectId, agentId);
				}
			}),
		);
	}

	private recordDiagnosticsError(source: string, error: unknown): void {
		this.recentDiagnosticsErrors.push({
			timestamp: new Date().toISOString(),
			source,
			message: error instanceof Error ? error.message : String(error),
		});
		if (this.recentDiagnosticsErrors.length > 50)
			this.recentDiagnosticsErrors.splice(0, this.recentDiagnosticsErrors.length - 50);
	}

	private broadcast(event: AgentClientEvent): void {
		for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channels.agentEvent, event);
	}
}

function createWindow(stateStore: RecentProjectStore): BrowserWindow {
	const stored = stateStore.getWindowState();
	const storedBounds = stored
		? { x: stored.x, y: stored.y, width: Math.max(900, stored.width), height: Math.max(620, stored.height) }
		: null;
	const visibleBounds =
		storedBounds &&
		screen.getAllDisplays().some((display) => {
			const intersectionWidth = Math.max(
				0,
				Math.min(storedBounds.x + storedBounds.width, display.workArea.x + display.workArea.width) -
					Math.max(storedBounds.x, display.workArea.x),
			);
			const intersectionHeight = Math.max(
				0,
				Math.min(storedBounds.y + storedBounds.height, display.workArea.y + display.workArea.height) -
					Math.max(storedBounds.y, display.workArea.y),
			);
			return intersectionWidth >= 160 && intersectionHeight >= 120;
		})
			? storedBounds
			: null;
	/**
	 * Windows 11 22H2（build 22621）起才有系统背景材质。侧栏毛玻璃由这层材质提供，
	 * 渲染层只叠 tint + sheen；旧系统或关闭透明效果时退回实色 rail。
	 */
	const windowMaterial = resolveWindowMaterial({
		platform: process.platform,
		systemVersion: process.getSystemVersion(),
		prefersReducedTransparency: nativeTheme.prefersReducedTransparency || nativeTheme.inForcedColorsMode,
	});
	const useBackgroundMaterial = windowMaterial === "acrylic";
	const window = new BrowserWindow({
		width: visibleBounds?.width ?? 1320,
		height: visibleBounds?.height ?? 860,
		...(visibleBounds ? { x: visibleBounds.x, y: visibleBounds.y } : {}),
		minWidth: 900,
		minHeight: 620,
		backgroundColor: useBackgroundMaterial ? "#00000000" : "#ffffff",
		...(process.platform === "win32"
			? {
					titleBarStyle: "hidden" as const,
					titleBarOverlay: {
						color: useBackgroundMaterial ? "#00000000" : "#ffffff",
						symbolColor: "#17181a",
						height: 34,
					},
					...(useBackgroundMaterial ? { backgroundMaterial: "acrylic" as const } : {}),
				}
			: {}),
		show: false,
		autoHideMenuBar: true,
		title: "CodePIddy",
		icon: path.join(app.getAppPath(), "resources", "icons", "codepiddy-icon-1024.png"),
		webPreferences: {
			contextIsolation: true,
			nodeIntegration: false,
			preload: path.join(app.getAppPath(), "dist", "preload", "index.cjs"),
			sandbox: true,
			additionalArguments: [`--codepiddy-window-material=${windowMaterial}`],
		},
	});
	window.once("ready-to-show", () => window.show());
	let rendererRecoveryAttempts = 0;
	let rendererStableTimer: NodeJS.Timeout | null = null;
	window.webContents.on("did-finish-load", () => {
		if (rendererStableTimer) clearTimeout(rendererStableTimer);
		rendererStableTimer = setTimeout(() => {
			rendererRecoveryAttempts = 0;
			rendererStableTimer = null;
		}, 10_000);
	});
	window.webContents.on("render-process-gone", (_event, details) => {
		const crashRecord = { at: new Date().toISOString(), reason: details.reason, exitCode: details.exitCode };
		console.error(`[renderer-process-gone] ${JSON.stringify(crashRecord)}`);
		void appendFile(
			path.join(app.getPath("userData"), "renderer-crash.log"),
			`${JSON.stringify(crashRecord)}\n`,
		).catch(() => undefined);
		if (details.reason === "clean-exit" || rendererRecoveryAttempts >= 2) return;
		rendererRecoveryAttempts += 1;
		setTimeout(() => {
			if (!window.isDestroyed()) window.reload();
		}, 250);
	});
	window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
	const rendererUrl = process.env.CODEPIDDY_RENDERER_URL;
	const allowedOrigin = rendererUrl ? new URL(rendererUrl).origin : "file://";
	window.webContents.on("will-navigate", (event, destination) => {
		const allowed = rendererUrl ? new URL(destination).origin === allowedOrigin : destination.startsWith("file://");
		if (!allowed) event.preventDefault();
	});
	if (rendererUrl) void window.loadURL(rendererUrl);
	else void window.loadFile(path.join(app.getAppPath(), "dist", "renderer", "index.html"));
	if (stored?.maximized) window.once("ready-to-show", () => window.maximize());
	let saveTimer: NodeJS.Timeout | null = null;
	const scheduleWindowStateSave = (): void => {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => {
			const bounds = window.getNormalBounds();
			stateStore.saveWindowState({ ...bounds, maximized: window.isMaximized() });
		}, 250);
	};
	window.on("resize", scheduleWindowStateSave);
	window.on("move", scheduleWindowStateSave);
	window.on("maximize", scheduleWindowStateSave);
	window.on("unmaximize", scheduleWindowStateSave);
	window.on("closed", () => {
		if (saveTimer) clearTimeout(saveTimer);
		if (rendererStableTimer) clearTimeout(rendererStableTimer);
	});
	return window;
}

function registerIpcHandlers(
	agentManager: AgentManager,
	settingsStore: AppSettingsStore,
	piResourceManager: PiResourceManager,
	piSessionManager: PiSessionManager,
	recentProjects: RecentProjectStore,
	piAuthManager: PiAuthManager,
	piTrustManager: PiTrustManager,
	llamaCppManager: LlamaCppManager,
	diagnosticsManager: DiagnosticsManager,
	appUpdaterManager: AppUpdaterManager,
	getPiRuntimeStatus: () => PiRuntimeStatus,
	repositoryRoot: string,
): void {
	const openedProjects = new Map<string, string>();
	const rootKey = (projectRoot: string): string =>
		process.platform === "win32" ? path.resolve(projectRoot).toLowerCase() : path.resolve(projectRoot);
	const decorateRoot = async (rawProjectRoot: unknown) => {
		const projectRoot = parseProjectRoot(rawProjectRoot);
		const project = await agentManager.decorate(await openProject(projectRoot));
		openedProjects.set(rootKey(project.rootPath), project.id);
		await recentProjects.record(project);
		return project;
	};
	const requireOpenProjectRoot = (rawProjectRoot: unknown): string => {
		const projectRoot = parseProjectRoot(rawProjectRoot);
		if (!openedProjects.has(rootKey(projectRoot))) throw new Error("项目尚未在 CodePIddy 中打开");
		return projectRoot;
	};
	const shareSettingsStatus = async (): Promise<ShareSettingsStatus> => {
		const providers = await piAuthManager.listProviders();
		return {
			destination: await settingsStore.getSessionShareDestination(),
			radius: providers.find((provider) => provider.id === "radius") ?? null,
			githubCli: getGitHubCliStatus(await settingsStore.getGitHubCliPath()),
		};
	};
	const validateWorkItemInput = (raw: unknown): ArchiveWorkItemInput => {
		const input = parseArchiveWorkItemInput(raw);
		return { ...input, projectRoot: requireOpenProjectRoot(input.projectRoot) };
	};
	const promptTemplateManager = new PromptTemplateManager(resolvePiAgentDir());
	const piPackageManager = new PiPackageManager({
		helperPath: app.isPackaged
			? path.join(repositoryRoot, "extensions", "pi-package-helper.mjs")
			: path.join(app.getAppPath(), "dist", "runtime-extensions", "pi-package-helper.mjs"),
		nodeExecutable: process.env.CODEPIDDY_NODE_EXECUTABLE ?? (app.isPackaged ? process.execPath : "node"),
		agentDir: resolvePiAgentDir(),
		resolvePackageDir: async () => bundledPiPackageDir(repositoryRoot),
		isProjectTrusted: async (projectRoot) => {
			const status = await piTrustManager.getStatus(projectRoot);
			return !status.requiresTrust || status.decision === true;
		},
	});
	const assertWorkspaceMutationAllowed = async (rawProjectId: string): Promise<void> => {
		const status = await agentManager.getWriteLeaseStatus(rawProjectId);
		if (status.lease && !status.stale) {
			throw new Error("当前 Agent 正在写入项目；请等待本轮完成或停止 Agent 后再修改文件");
		}
	};

	ipcMain.handle(channels.listRecentProjects, () => recentProjects.list());
	ipcMain.handle(channels.reorderRecentProjects, (_event, rawProjectRoots: unknown) => {
		if (!Array.isArray(rawProjectRoots)) throw new Error("项目排序无效");
		const projectRoots = rawProjectRoots
			.slice(0, 200)
			.flatMap((value) => (typeof value === "string" && value.trim() ? [parseProjectRoot(value)] : []));
		return recentProjects.reorder(projectRoots);
	});
	ipcMain.handle(channels.getStartupProject, async () => {
		const projectRoot = await recentProjects.getActiveProjectRoot();
		if (!projectRoot) return null;
		try {
			return await decorateRoot(projectRoot);
		} catch {
			await recentProjects.clearActiveProject(projectRoot);
			return null;
		}
	});
	ipcMain.handle(channels.closeProject, async (_event, rawProjectRoot: unknown) => {
		const projectRoot = requireOpenProjectRoot(rawProjectRoot);
		const project = await openProject(projectRoot);
		stopProjectTerminals(projectRoot);
		await agentManager.stopProject(project.id);
		openedProjects.delete(rootKey(projectRoot));
		await recentProjects.clearActiveProject(projectRoot);
		return recentProjects.list();
	});
	ipcMain.handle(channels.openRecentProject, async (_event, rawProjectRoot: unknown) => {
		const projectRoot = parseProjectRoot(rawProjectRoot);
		const recent = await recentProjects.list();
		if (!recent.some((item) => rootKey(item.rootPath) === rootKey(projectRoot)))
			throw new Error("最近项目记录不存在");
		return decorateRoot(projectRoot);
	});
	ipcMain.handle(channels.forgetRecentProject, (_event, rawProjectRoot: unknown) =>
		recentProjects.forget(parseProjectRoot(rawProjectRoot)),
	);
	ipcMain.handle(channels.openProject, async () => {
		const testProjectRoot = !app.isPackaged ? process.env.CODEPIDDY_TEST_PROJECT_ROOT?.trim() : undefined;
		if (testProjectRoot) return decorateRoot(testProjectRoot);
		const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
		const selectedPath = result.filePaths[0];
		if (result.canceled || !selectedPath) return null;
		return decorateRoot(selectedPath);
	});
	ipcMain.handle(channels.refreshProject, (_event, rawProjectRoot: unknown) =>
		decorateRoot(requireOpenProjectRoot(rawProjectRoot)),
	);
	ipcMain.handle(channels.getProjectTrustStatus, (_event, rawProjectRoot: unknown) =>
		piTrustManager.getStatus(requireOpenProjectRoot(rawProjectRoot)),
	);
	ipcMain.handle(channels.setProjectTrust, (_event, raw: unknown) => {
		const input = parseSetProjectTrustInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return piTrustManager.set(input);
	});
	ipcMain.handle(channels.createWorkItem, async (_event, raw: unknown) => {
		const input = parseCreateWorkItemInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return agentManager.decorate(await createWorkItem(input));
	});
	ipcMain.handle(channels.archiveWorkItem, async (_event, raw: unknown) =>
		agentManager.decorate(await archiveWorkItem(validateWorkItemInput(raw))),
	);
	ipcMain.handle(channels.restoreWorkItem, async (_event, raw: unknown) =>
		agentManager.decorate(await restoreWorkItem(validateWorkItemInput(raw))),
	);
	ipcMain.handle(channels.renameWorkItem, async (_event, raw: unknown) => {
		const input = parseRenameWorkItemInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return agentManager.decorate(await renameWorkItem(input));
	});
	ipcMain.handle(channels.deleteWorkItem, async (_event, raw: unknown) => {
		const input = validateWorkItemInput(raw);
		const project = await agentManager.decorate(await openProject(input.projectRoot));
		const item = project.lanes
			.find((lane) => lane.kind === input.lane)
			?.workItems.find((candidate) => candidate.id === input.workItemId);
		for (const slot of item?.agentSlots ?? []) {
			if (slot.currentInstanceId) recentProjects.deleteAgentUiState(slot.currentInstanceId);
		}
		await agentManager.removeWorkItem(project.id, input.workItemId);
		return agentManager.decorate(await deleteWorkItem(input));
	});
	ipcMain.handle(channels.getAgentModelSelection, (_event, raw: unknown) =>
		agentManager.getModelSelection(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.getAgentModelScope, (_event, raw: unknown) =>
		agentManager.getModelScope(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.refreshAgentModelScope, (_event, raw: unknown) =>
		agentManager.refreshModelScope(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.getAgentModelCatalog, (_event, raw: unknown) =>
		agentManager.getModelCatalog(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.getAgentToolInventory, (_event, raw: unknown) =>
		agentManager.getToolInventory(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.getAgentCommands, (_event, raw: unknown) =>
		agentManager.getCommands(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.listPiResources, (_event, raw: unknown) =>
		piResourceManager.listResources(parseListPiResourcesInput(raw)),
	);
	ipcMain.handle(channels.setPiModelScope, (_event, raw: unknown) =>
		piResourceManager.setModelScope(parseSetPiModelScopeInput(raw)),
	);
	ipcMain.handle(channels.listProjectSessions, (_event, raw: unknown) =>
		agentManager.listProjectSessions(parseListProjectSessionsInput(raw)),
	);
	ipcMain.handle(channels.listPiSessions, (_event, raw: unknown) =>
		piSessionManager.listSessions(parseListPiSessionsInput(raw)),
	);
	ipcMain.handle(channels.createPiSession, (_event, raw: unknown) =>
		piSessionManager.createSession(parseCreatePiSessionInput(raw)),
	);
	ipcMain.handle(channels.renamePiSession, (_event, raw: unknown) =>
		piSessionManager.renameSession(parseRenamePiSessionInput(raw)),
	);
	ipcMain.handle(channels.deletePiSession, (_event, raw: unknown) =>
		piSessionManager.deleteSession(parseDeletePiSessionInput(raw)),
	);
	ipcMain.handle(channels.switchPiSession, (_event, raw: unknown) => {
		const input = parseSwitchPiSessionInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return piSessionManager.switchSession(input);
	});
	ipcMain.handle(channels.ensureProjectAgent, (_event, raw: unknown) =>
		agentManager.getOrCreateProjectAgent(parseProjectRoot(raw)),
	);
	ipcMain.handle(channels.settingsListSkills, (_event, raw: unknown) =>
		agentManager.listSkills(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.settingsOpenUserSkills, async () => {
		const directory = path.join(resolvePiAgentDir(), "skills");
		await mkdir(directory, { recursive: true });
		const error = await shell.openPath(directory);
		if (error) throw new Error(error);
	});
	ipcMain.handle(channels.settingsOpenProjectSkills, async (_event, rawProjectRoot: unknown) => {
		const directory = path.join(requireOpenProjectRoot(rawProjectRoot), ".pi", "skills");
		await mkdir(directory, { recursive: true });
		const error = await shell.openPath(directory);
		if (error) throw new Error(error);
	});
	ipcMain.handle(channels.getProjectWriteLeaseStatus, (_event, rawProjectId: unknown) =>
		agentManager.getWriteLeaseStatus(parseProjectId(rawProjectId)),
	);
	ipcMain.handle(channels.clearStaleProjectWriteLease, (_event, rawProjectId: unknown) =>
		agentManager.clearStaleWriteLease(parseProjectId(rawProjectId)),
	);
	ipcMain.handle(channels.setAgentModel, (_event, raw: unknown) =>
		agentManager.setModel(parseSetAgentModelInput(raw)),
	);
	ipcMain.handle(channels.setAgentModelScope, (_event, raw: unknown) =>
		agentManager.setModelScope(parseSetAgentModelScopeInput(raw)),
	);
	ipcMain.handle(channels.setAgentThinking, (_event, raw: unknown) =>
		agentManager.setThinking(parseSetAgentThinkingInput(raw)),
	);
	ipcMain.handle(channels.createAgent, async (_event, raw: unknown) => {
		const input = parseCreateAgentInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return agentManager.create(input);
	});
	ipcMain.handle(channels.activateAgent, (_event, raw: unknown) => agentManager.activate(parseAgentLocator(raw)));
	ipcMain.handle(channels.sendAgentPrompt, (_event, raw: unknown) =>
		agentManager.prompt(parseSendAgentPromptInput(raw)),
	);
	ipcMain.handle(channels.abortAgent, (_event, raw: unknown) => agentManager.abort(parseAgentLocator(raw)));
	ipcMain.handle(channels.reconnectAgent, (_event, raw: unknown) => agentManager.reconnect(parseAgentLocator(raw)));
	ipcMain.handle(channels.compactAgent, (_event, raw: unknown) => agentManager.compact(parseAgentLocator(raw)));
	ipcMain.handle(channels.invokeAgentBuiltinCommand, (_event, raw: unknown) =>
		agentManager.invokeBuiltinCommand(parseInvokeAgentBuiltinCommandInput(raw)),
	);
	ipcMain.handle(channels.cloneAgentSession, (_event, raw: unknown) =>
		agentManager.cloneSession(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.getAgentSessionSnapshot, (_event, raw: unknown) =>
		agentManager.getSessionSnapshot(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.getAgentRuntimeDiagnostics, (_event, raw: unknown) =>
		agentManager.getAgentRuntimeDiagnostics(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.listAgentSessions, (_event, raw: unknown) =>
		agentManager.listAgentSessions(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.newAgentSession, (_event, raw: unknown) =>
		agentManager.newAgentSession(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.switchAgentSession, (_event, raw: unknown) =>
		agentManager.switchAgentSession(parseSwitchAgentSessionInput(raw)),
	);
	ipcMain.handle(channels.deleteAgentSession, (_event, raw: unknown) =>
		agentManager.deleteAgentSession(parseSwitchAgentSessionInput(raw)),
	);
	ipcMain.handle(channels.importAgentSession, async (_event, raw: unknown) => {
		const locator = parseAgentLocator(raw);
		const selected = await dialog.showOpenDialog({
			title: "导入 Pi Session",
			properties: ["openFile"],
			filters: [{ name: "Pi Session", extensions: ["jsonl"] }],
		});
		const sessionPath = selected.filePaths[0];
		if (selected.canceled || !sessionPath) return null;
		return agentManager.importSession({ ...locator, sessionPath });
	});
	ipcMain.handle(channels.getAgentSessionStats, (_event, raw: unknown) =>
		agentManager.getSessionStats(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.forkAgentSession, (_event, raw: unknown) =>
		agentManager.forkSession(parseForkAgentSessionInput(raw)),
	);
	ipcMain.handle(channels.shareAgentSession, (_event, raw: unknown) =>
		agentManager.shareSession(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.listAuthProviders, () => piAuthManager.listProviders());
	ipcMain.handle(channels.startAuthLogin, (_event, raw: unknown) => {
		if (!isRecord(raw)) throw new Error("登录参数无效");
		const providerId = typeof raw.providerId === "string" ? raw.providerId.trim() : "";
		const authType: AuthMethodType | null =
			raw.authType === "api_key" || raw.authType === "oauth" ? raw.authType : null;
		if (!providerId || !authType) throw new Error("登录参数无效");
		return piAuthManager.startLogin(providerId, authType);
	});
	ipcMain.handle(channels.respondAuthPrompt, (_event, raw: unknown) => {
		if (!isRecord(raw)) throw new Error("登录响应无效");
		const requestId = typeof raw.requestId === "string" ? raw.requestId : "";
		const promptId = typeof raw.promptId === "string" ? raw.promptId : "";
		if (!requestId || !promptId) throw new Error("登录响应无效");
		piAuthManager.respondPrompt({
			requestId,
			promptId,
			...(typeof raw.value === "string" ? { value: raw.value } : {}),
			...(raw.cancelled === true ? { cancelled: true } : {}),
		});
	});
	ipcMain.handle(channels.cancelAuthLogin, (_event, raw: unknown) => {
		if (typeof raw === "string") piAuthManager.cancelLogin(raw);
	});
	ipcMain.handle(channels.logoutAuthProvider, (_event, raw: unknown) => {
		if (typeof raw !== "string" || !raw.trim()) throw new Error("Provider ID 无效");
		return piAuthManager.logout(raw.trim());
	});
	ipcMain.handle(channels.resetAgent, async (_event, raw: unknown) => {
		const input = parseResetAgentInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		const project = await agentManager.reset(input);
		recentProjects.deleteAgentUiState(input.agentInstanceId);
		return project;
	});
	ipcMain.handle(channels.respondToExtensionUi, (_event, raw: unknown) =>
		agentManager.respondToExtensionUi(parseExtensionUiResponseInput(raw)),
	);
	ipcMain.handle(channels.getPendingExtensionUiRequest, (_event, raw: unknown) =>
		agentManager.getPendingExtensionUiRequest(parseAgentLocator(raw)),
	);
	ipcMain.handle(channels.searchProjectFiles, (_event, rawProjectRoot: unknown, rawQuery: unknown) =>
		searchProjectFiles(requireOpenProjectRoot(rawProjectRoot), parseBoundedText(rawQuery, "搜索内容", 500, true)),
	);
	ipcMain.handle(channels.listWorkspaceDir, (_event, rawProjectRoot: unknown, rawDir: unknown) =>
		listWorkspaceDir(requireOpenProjectRoot(rawProjectRoot), parseBoundedText(rawDir, "目录", 1000, true)),
	);
	ipcMain.handle(channels.readWorkspaceFile, (_event, rawProjectRoot: unknown, rawPath: unknown) =>
		readWorkspaceFile(requireOpenProjectRoot(rawProjectRoot), parseBoundedText(rawPath, "文件路径", 1000)),
	);
	ipcMain.handle(channels.statWorkspaceFile, (_event, rawProjectRoot: unknown, rawPath: unknown) =>
		statWorkspaceFile(requireOpenProjectRoot(rawProjectRoot), parseBoundedText(rawPath, "文件路径", 1000)),
	);
	ipcMain.handle(channels.workspaceFileExists, (_event, rawProjectRoot: unknown, rawPath: unknown) =>
		workspaceFileExists(requireOpenProjectRoot(rawProjectRoot), parseBoundedText(rawPath, "文件路径", 1000)),
	);
	ipcMain.handle(channels.writeWorkspaceFile, async (_event, raw: unknown) => {
		const input = parseWorkspaceWriteFileInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		await assertWorkspaceMutationAllowed(input.projectId);
		return writeWorkspaceFile(input.projectRoot, input.relativePath, input.content);
	});
	ipcMain.handle(channels.createWorkspaceEntry, async (_event, raw: unknown) => {
		const input = parseWorkspaceCreateEntryInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		await assertWorkspaceMutationAllowed(input.projectId);
		return createWorkspaceEntry(input.projectRoot, input.relativePath, input.kind);
	});
	ipcMain.handle(channels.renameWorkspaceEntry, async (_event, raw: unknown) => {
		const input = parseWorkspaceRenameEntryInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		await assertWorkspaceMutationAllowed(input.projectId);
		return renameWorkspaceEntry(input.projectRoot, input.relativePath, input.nextRelativePath);
	});
	ipcMain.handle(channels.deleteWorkspaceEntry, async (_event, raw: unknown) => {
		const input = parseWorkspaceDeleteEntryInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		await assertWorkspaceMutationAllowed(input.projectId);
		return deleteWorkspaceEntry(input.projectRoot, input.relativePath);
	});
	ipcMain.handle(channels.copyWorkspaceEntry, async (_event, raw: unknown) => {
		const input = parseWorkspaceCopyEntryInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		await assertWorkspaceMutationAllowed(input.projectId);
		return copyWorkspaceEntry(input.projectRoot, input.sourceRelativePath, input.targetRelativePath, input.overwrite);
	});
	ipcMain.handle(channels.revealWorkspaceEntry, async (_event, raw: unknown) => {
		const input = parseWorkspaceRevealEntryInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		const absolute = await resolveWorkspaceEntryPath(input.projectRoot, input.relativePath);
		if (input.kind === "dir") {
			const error = await shell.openPath(absolute);
			if (error) throw new Error(error);
			return;
		}
		shell.showItemInFolder(absolute);
	});
	// 用系统默认程序打开文件：给无法内联预览的格式（老 .doc/.ppt、任意二进制）留出口。
	ipcMain.handle(channels.openWorkspaceEntry, async (_event, raw: unknown) => {
		const input = parseWorkspaceRevealEntryInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		const absolute = await resolveWorkspaceEntryPath(input.projectRoot, input.relativePath);
		const error = await shell.openPath(absolute);
		if (error) throw new Error(error);
	});
	ipcMain.handle(channels.startTerminal, (event, raw: unknown): TerminalSessionInfo => {
		const input = parseTerminalStartInput(raw);
		const projectRoot = requireOpenProjectRoot(input.projectRoot);
		stopTerminalSession(input.terminalId);
		const resolved = resolveTerminalShell();
		const ptyProcess = pty.spawn(resolved.command, resolved.args, {
			name: "xterm-256color",
			cols: input.cols ?? DEFAULT_TERMINAL_COLS,
			rows: input.rows ?? DEFAULT_TERMINAL_ROWS,
			cwd: projectRoot,
			env: {
				...process.env,
				TERM: "xterm-256color",
				// 关掉 PowerShell 启动时的“有新版本可用”提示，保持终端首屏干净。
				POWERSHELL_UPDATECHECK: "Off",
			},
		});
		const session: TerminalSession = {
			terminalId: input.terminalId,
			projectRoot,
			ownerId: event.sender.id,
			shell: resolved.label,
			profileName: resolved.profileName,
			fontFamily: resolved.fontFamily,
			fontSize: resolved.fontSize,
			cursorStyle: resolved.cursorStyle,
			pty: ptyProcess,
		};
		terminalSessions.set(input.terminalId, session);
		const ownerId = event.sender.id;
		if (!terminalOwnerCleanupRegistered.has(ownerId)) {
			terminalOwnerCleanupRegistered.add(ownerId);
			event.sender.once("destroyed", () => {
				terminalOwnerCleanupRegistered.delete(ownerId);
				stopOwnerTerminals(ownerId);
			});
		}
		ptyProcess.onData((data) => sendTerminalEvent(session, { type: "data", data }));
		ptyProcess.onExit(({ exitCode }) => {
			sendTerminalEvent(session, { type: "exit", exitCode });
			terminalSessions.delete(input.terminalId);
		});
		return {
			terminalId: input.terminalId,
			shell: resolved.label,
			cwd: projectRoot,
			profileName: resolved.profileName,
			fontFamily: resolved.fontFamily,
			fontSize: resolved.fontSize,
			cursorStyle: resolved.cursorStyle,
		};
	});
	ipcMain.handle(channels.writeTerminal, (event, raw: unknown) => {
		const input = parseTerminalWriteInput(raw);
		const session = findOwnedTerminalSession(input.terminalId, event.sender.id);
		if (!session) return;
		try {
			session.pty.write(input.data);
		} catch {
			// 会话可能刚好在这条输入到达前退出。
		}
	});
	ipcMain.handle(channels.resizeTerminal, (event, raw: unknown) => {
		const input = tryParseTerminalResizeInput(raw);
		if (!input) return;
		const session = findOwnedTerminalSession(input.terminalId, event.sender.id);
		if (!session) return;
		try {
			session.pty.resize(input.cols, input.rows);
		} catch {
			// 会话可能已经退出。
		}
	});
	ipcMain.handle(channels.killTerminal, (event, rawTerminalId: unknown) => {
		const terminalId = parseTerminalId(rawTerminalId);
		const session = findOwnedTerminalSession(terminalId, event.sender.id);
		if (!session) return;
		stopTerminalSession(terminalId);
	});
	ipcMain.handle(channels.settingsStatus, () => settingsStore.status());
	ipcMain.handle(channels.piRuntimeStatus, getPiRuntimeStatus);
	ipcMain.handle(channels.piRuntimeRestart, () => {
		app.relaunch();
		app.quit();
	});
	ipcMain.handle(channels.diagnosticsInfo, () => diagnosticsManager.getInfo());
	ipcMain.handle(channels.runtimeStats, () => agentManager.getRuntimeStats());
	ipcMain.handle(channels.getAppUpdateState, () => appUpdaterManager.getState());
	ipcMain.handle(channels.checkAppUpdates, () => appUpdaterManager.checkForUpdates());
	ipcMain.handle(channels.downloadAppUpdate, () => appUpdaterManager.downloadUpdate());
	ipcMain.handle(channels.quitAndInstallAppUpdate, () => {
		appUpdaterManager.quitAndInstall();
	});
	ipcMain.handle(channels.diagnosticsExport, async (_event, raw: unknown) => {
		const input = parseDiagnosticsExportInput(raw);
		const timestamp = new Date().toISOString().replace(/[:.]/gu, "-");
		const selected = await dialog.showSaveDialog({
			title: "导出 CodePIddy 诊断包",
			defaultPath: path.join(app.getPath("downloads"), `codepiddy-diagnostics-${timestamp}.zip`),
			filters: [{ name: "ZIP 压缩包", extensions: ["zip"] }],
		});
		if (selected.canceled || !selected.filePath) return null;
		const result = await diagnosticsManager.export(input, selected.filePath);
		shell.showItemInFolder(result.filePath);
		return result;
	});
	ipcMain.handle(channels.settingsSaveShell, (_event, rawShellPath: unknown) =>
		settingsStore.setShellPath(parseBoundedText(rawShellPath, "Shell 路径", 1024)),
	);
	ipcMain.handle(channels.settingsSaveShellCommandPrefix, (_event, rawPrefix: unknown) =>
		settingsStore.setShellCommandPrefix(parseShellCommandPrefix(rawPrefix)),
	);
	ipcMain.handle(channels.settingsSaveCacheWarming, async (_event, raw: unknown) => {
		await settingsStore.setCacheWarmingSettings(parseCacheWarmingSettings(raw));
		return settingsStore.status();
	});
	ipcMain.handle(channels.settingsSavePiNotices, async (_event, raw: unknown) => {
		await settingsStore.setPiNoticesSettings(parsePiNoticesSettings(raw));
		return settingsStore.status();
	});
	ipcMain.handle(channels.settingsSaveBlockImages, async (_event, raw: unknown) => {
		if (typeof raw !== "boolean") throw new Error("blockImages must be a boolean");
		await settingsStore.setPiBlockImages(raw);
		return settingsStore.status();
	});
	ipcMain.handle(channels.settingsSaveHideThinkingBlock, async (_event, raw: unknown) => {
		if (typeof raw !== "boolean") throw new Error("hideThinkingBlock must be a boolean");
		await settingsStore.setPiHideThinkingBlock(raw);
		return settingsStore.status();
	});
	ipcMain.handle(channels.settingsSaveRetry, async (_event, raw: unknown) => {
		await settingsStore.setRetrySettings(parseRetrySettings(raw));
		return settingsStore.status();
	});
	ipcMain.handle(channels.settingsSaveContextCompaction, async (_event, raw: unknown) => {
		await settingsStore.setContextCompactionSettings(parseContextCompactionSettings(raw));
		return settingsStore.status();
	});
	ipcMain.handle(channels.settingsSaveCodemode, async (_event, raw: unknown) => {
		await settingsStore.setCodemodeSettings(parseCodemodeSettings(raw));
		return settingsStore.status();
	});
	ipcMain.handle(channels.settingsSaveTools, async (_event, raw: unknown) => {
		await settingsStore.setToolSettings(parseToolSettings(raw));
		return settingsStore.status();
	});
	ipcMain.handle(channels.settingsListPiPackages, (_event, rawProjectRoot?: unknown) =>
		piPackageManager.list(rawProjectRoot === undefined ? undefined : requireOpenProjectRoot(rawProjectRoot)),
	);
	ipcMain.handle(channels.settingsCheckPiPackageUpdates, (_event, rawProjectRoot?: unknown) =>
		piPackageManager.checkUpdates(rawProjectRoot === undefined ? undefined : requireOpenProjectRoot(rawProjectRoot)),
	);
	ipcMain.handle(channels.settingsInstallPiPackage, (_event, raw: unknown) => {
		const input: PiPackageActionInput = parsePiPackageActionInput(raw);
		if (input.projectRoot) input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return piPackageManager.install(input);
	});
	ipcMain.handle(channels.settingsRemovePiPackage, (_event, raw: unknown) => {
		const input: PiPackageActionInput = parsePiPackageActionInput(raw);
		if (input.projectRoot) input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return piPackageManager.remove(input);
	});
	ipcMain.handle(channels.settingsUpdatePiPackage, (_event, raw: unknown) => {
		const input: PiPackageActionInput = parsePiPackageActionInput(raw);
		if (input.projectRoot) input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return piPackageManager.update(input);
	});
	ipcMain.handle(channels.settingsSetPiPackageExtension, (_event, raw: unknown) => {
		const input: PiPackageExtensionInput = parsePiPackageExtensionInput(raw);
		if (input.projectRoot) input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return piPackageManager.setExtensionEnabled(input);
	});
	ipcMain.handle(channels.settingsChoosePiPackageLocalPath, async () => {
		const selected = await dialog.showOpenDialog({
			title: "选择 Pi Package 目录",
			properties: ["openDirectory"],
		});
		return selected.canceled ? null : (selected.filePaths[0] ?? null);
	});
	ipcMain.handle(channels.settingsListMcp, (_event, rawProjectRoot?: unknown) =>
		rawProjectRoot === undefined
			? settingsStore.listMcpServers()
			: settingsStore.listMcpServers(requireOpenProjectRoot(rawProjectRoot)),
	);
	ipcMain.handle(channels.settingsSaveMcp, (_event, raw: unknown) =>
		settingsStore.saveMcpServer(parseMcpServerInput(raw)),
	);
	ipcMain.handle(channels.settingsDeleteMcp, (_event, rawName: unknown) =>
		settingsStore.deleteMcpServer(parseBoundedText(rawName, "MCP 服务名", 100)),
	);
	ipcMain.handle(channels.settingsSaveMcpOverride, (_event, raw: unknown) => {
		const input = parseMcpProjectOverrideInput(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return settingsStore.saveMcpProjectOverride(input);
	});
	ipcMain.handle(channels.settingsDeleteMcpOverride, (_event, raw: unknown) => {
		const input = parseMcpProjectOverrideLocator(raw);
		input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		return settingsStore.deleteMcpProjectOverride(input);
	});
	ipcMain.handle(channels.settingsMcpAction, (_event, raw: unknown) =>
		agentManager.runMcpAction(parseMcpActionInput(raw)),
	);
	ipcMain.handle(channels.settingsListProviders, () => settingsStore.listProviders());
	ipcMain.handle(channels.settingsSaveProvider, (_event, raw: unknown) =>
		settingsStore.saveProvider(parseProviderInput(raw)),
	);
	ipcMain.handle(channels.settingsDeleteProvider, (_event, rawId: unknown) =>
		settingsStore.deleteProvider(parseBoundedText(rawId, "Provider ID", 100)),
	);
	ipcMain.handle(channels.llamaCppConfigGet, () => llamaCppManager.getConfig());
	ipcMain.handle(channels.llamaCppConfigSave, (_event, raw: unknown) =>
		llamaCppManager.saveConfig(parseSaveLlamaCppConfigInput(raw)),
	);
	ipcMain.handle(channels.llamaCppConfigClear, () => llamaCppManager.clearConfig());
	ipcMain.handle(channels.llamaCppStatus, () => llamaCppManager.getStatus());
	ipcMain.handle(channels.llamaCppAction, async (_event, raw: unknown) => {
		const input = parseRunLlamaCppActionInput(raw);
		const actionId = randomUUID();
		const broadcast = (event: LlamaCppActionEvent): void => {
			for (const contents of webContents.getAllWebContents()) contents.send(channels.llamaCppEvent, event);
		};
		try {
			const status = await llamaCppManager.runAction(input, (progress) => {
				if (!input.modelId) return;
				broadcast({
					type: "progress",
					actionId,
					modelId: input.modelId,
					...progress,
				});
			});
			broadcast({
				type: "complete",
				actionId,
				...(input.modelId ? { modelId: input.modelId } : {}),
				status,
			});
			return status;
		} catch (error) {
			broadcast({
				type: "error",
				actionId,
				...(input.modelId ? { modelId: input.modelId } : {}),
				error: error instanceof Error ? error.message : String(error),
			});
			throw error;
		}
	});
	ipcMain.handle(channels.llamaCppSearch, (_event, rawQuery: unknown) =>
		llamaCppManager.searchModels(parseBoundedText(rawQuery, "Hugging Face 搜索内容", 200)),
	);
	ipcMain.handle(channels.llamaCppDetails, (_event, rawModelId: unknown) =>
		llamaCppManager.getModelDetails(parseBoundedText(rawModelId, "Hugging Face 模型 ID", 300)),
	);
	ipcMain.handle(channels.settingsListPromptTemplates, async (_event, rawProjectRoot?: unknown) => {
		const projectRoot = rawProjectRoot === undefined ? undefined : requireOpenProjectRoot(rawProjectRoot);
		const packagePrompts = await piPackageManager.packagePromptFiles(projectRoot ?? process.cwd());
		return promptTemplateManager.list(projectRoot, packagePrompts);
	});
	ipcMain.handle(channels.settingsSavePromptTemplate, async (_event, raw: unknown) => {
		const input = parsePromptTemplateInput(raw);
		if (input.scope === "project") input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		const packagePrompts = await piPackageManager.packagePromptFiles(input.projectRoot ?? process.cwd());
		return promptTemplateManager.save(input, packagePrompts);
	});
	ipcMain.handle(channels.settingsDeletePromptTemplate, async (_event, raw: unknown) => {
		const input = parsePromptTemplateLocator(raw);
		if (input.scope === "project") input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		const packagePrompts = await piPackageManager.packagePromptFiles(input.projectRoot ?? process.cwd());
		return promptTemplateManager.delete(input, packagePrompts);
	});
	ipcMain.handle(channels.settingsOpenPromptTemplateFolder, async (_event, raw: unknown) => {
		const input = parsePromptTemplateFolderInput(raw);
		if (input.scope === "project") input.projectRoot = requireOpenProjectRoot(input.projectRoot);
		const directory = promptTemplateManager.resolveDirectory(input.scope, input.projectRoot);
		await mkdir(directory, { recursive: true });
		const error = await shell.openPath(directory);
		if (error) throw new Error(error);
	});
	ipcMain.handle(channels.settingsOpenPiConfig, async () => {
		const directory = path.join(app.getPath("home"), ".pi", "agent");
		await mkdir(directory, { recursive: true });
		const error = await shell.openPath(directory);
		if (error) throw new Error(error);
	});
	ipcMain.handle(channels.settingsShareGet, () => shareSettingsStatus());
	ipcMain.handle(channels.settingsShareChooseGitHubCli, async () => {
		const selected = await dialog.showOpenDialog({
			title: "选择 GitHub CLI",
			properties: ["openFile"],
			...(process.platform === "win32" ? { filters: [{ name: "GitHub CLI", extensions: ["exe"] }] } : {}),
		});
		return selected.canceled ? null : (selected.filePaths[0] ?? null);
	});
	ipcMain.handle(channels.settingsShareSetGitHubCliPath, async (_event, rawPath: unknown) => {
		const githubCliPath = parseBoundedText(rawPath, "GitHub CLI 路径", 2048, true);
		await settingsStore.setGitHubCliPath(githubCliPath || null);
		return shareSettingsStatus();
	});
	ipcMain.handle(channels.settingsShareSetDestination, async (_event, rawDestination: unknown) => {
		if (rawDestination !== "auto" && rawDestination !== "gist" && rawDestination !== "radius") {
			throw new Error("分享目标无效");
		}
		await settingsStore.setSessionShareDestination(rawDestination);
		return shareSettingsStatus();
	});
	ipcMain.handle(channels.openExternalUrl, async (_event, rawUrl: unknown) => {
		await shell.openExternal(parseExternalUrl(rawUrl));
	});
	// Main-process clipboard: renderer navigator.clipboard rejects with
	// "Document is not focused" whenever the window lacks OS focus.
	ipcMain.handle(channels.clipboardWriteText, (_event, raw: unknown) => {
		clipboard.writeText(parseClipboardText(raw));
	});
	ipcMain.handle(channels.clipboardWriteImage, async (_event, raw: unknown) => {
		const input = parseClipboardImage(raw);
		const bytes = Buffer.from(input.data, "base64");
		const image = nativeImage.createFromBuffer(bytes);
		if (image.isEmpty()) throw new Error("无法解码要复制的图片");
		await clipboard.write([new ClipboardItem({ [input.mimeType || "image/png"]: new Blob([bytes]) })]);
	});
	ipcMain.handle(channels.clipboardWriteFiles, async (_event, raw: unknown) => {
		const absolutePaths = parseClipboardFilePaths(raw);
		const uriList = absolutePaths.map((filePath) => pathToFileURL(filePath).href).join("\r\n");
		await clipboard.write([new ClipboardItem({ "text/uri-list": uriList, "text/plain": absolutePaths.join("\n") })]);
	});
	ipcMain.handle(channels.openWorkItemFolder, async (_event, raw: unknown) => {
		const input = validateWorkItemInput(raw);
		const project = await openProject(input.projectRoot);
		const item = project.lanes
			.find((candidate) => candidate.kind === input.lane)
			?.workItems.find((candidate) => candidate.id === input.workItemId);
		if (!item) throw new Error("Work Item 不存在");
		assertPathInside(project.codepiddyPath, item.directoryPath, "Work Item 路径");
		const [realCodepiddyPath, realWorkItemPath] = await Promise.all([
			realpath(project.codepiddyPath),
			realpath(item.directoryPath),
		]);
		assertPathInside(realCodepiddyPath, realWorkItemPath, "Work Item 真实路径");
		const error = await shell.openPath(realWorkItemPath);
		if (error) throw new Error(error);
	});
	ipcMain.handle(channels.getProjectUiState, (_event, rawProjectRoot: unknown) =>
		recentProjects.getProjectUiState(requireOpenProjectRoot(rawProjectRoot)),
	);
	ipcMain.handle(channels.saveProjectUiState, (_event, raw: unknown) => {
		const state = parseProjectUiState(raw);
		state.projectRoot = requireOpenProjectRoot(state.projectRoot);
		return recentProjects.saveProjectUiState(state);
	});
	ipcMain.handle(channels.getAgentUiState, (_event, rawAgentId: unknown) =>
		recentProjects.getAgentUiState(parseBoundedText(rawAgentId, "Agent Instance ID", 128)),
	);
	ipcMain.handle(channels.saveAgentUiState, (_event, raw: unknown) =>
		recentProjects.saveAgentUiState(parseAgentUiState(raw)),
	);
}

const userDataOverride = process.env.CODEPIDDY_USER_DATA?.trim();
if (userDataOverride) app.setPath("userData", path.resolve(userDataOverride));

let mainWindow: BrowserWindow | null = null;
const singleInstanceDisabled = !app.isPackaged && process.env.CODEPIDDY_DISABLE_SINGLE_INSTANCE === "1";
const hasSingleInstanceLock = singleInstanceDisabled || app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
	app.quit();
} else {
	app.on("second-instance", () => {
		if (!mainWindow || mainWindow.isDestroyed()) return;
		if (mainWindow.isMinimized()) mainWindow.restore();
		mainWindow.show();
		mainWindow.focus();
	});

	app.whenReady().then(async () => {
		Menu.setApplicationMenu(null);
		const repositoryRoot =
			process.env.CODEPIDDY_REPO_ROOT ??
			(app.isPackaged ? path.join(process.resourcesPath, "runtime") : path.resolve(app.getAppPath(), "..", ".."));
		const settingsStore = new AppSettingsStore(app.getPath("userData"));
		await settingsStore.ensurePiRetrySettings();
		await settingsStore.ensureCodemodeToolEnabled();
		await settingsStore.ensureShellPathNormalized();
		const recentProjects = new RecentProjectStore(app.getPath("userData"), {
			discoverKnownRoots: process.env.CODEPIDDY_DISABLE_PROJECT_DISCOVERY !== "1",
		});
		const bundledManifestPath = path.join(bundledPiPackageDir(repositoryRoot), "package.json");
		const bundledManifest = JSON.parse(await readFile(bundledManifestPath, "utf8")) as { version: string };
		const getPiRuntimeStatus = (): PiRuntimeStatus => bundledPiRuntimeStatus(bundledManifest.version);
		const agentManager = new AgentManager(app.getPath("userData"), repositoryRoot, settingsStore);
		const piAuthManager = new PiAuthManager({
			helperPath: app.isPackaged
				? path.join(repositoryRoot, "extensions", "pi-auth-helper.mjs")
				: path.join(app.getAppPath(), "dist", "runtime-extensions", "pi-auth-helper.mjs"),
			nodeExecutable: process.env.CODEPIDDY_NODE_EXECUTABLE ?? (app.isPackaged ? process.execPath : "node"),
			agentDir: resolvePiAgentDir(),
			resolvePackageDir: async () => bundledPiPackageDir(repositoryRoot),
			onEvent: (event) => {
				if (event.type === "auth_url") void shell.openExternal(event.url);
				mainWindow?.webContents.send(channels.authEvent, event);
			},
		});
		const piTrustManager = new PiTrustManager({
			helperPath: app.isPackaged
				? path.join(repositoryRoot, "extensions", "pi-trust-helper.mjs")
				: path.join(app.getAppPath(), "dist", "runtime-extensions", "pi-trust-helper.mjs"),
			nodeExecutable: process.env.CODEPIDDY_NODE_EXECUTABLE ?? (app.isPackaged ? process.execPath : "node"),
			agentDir: resolvePiAgentDir(),
			resolvePackageDir: async () => bundledPiPackageDir(repositoryRoot),
		});
		const llamaCppManager = new LlamaCppManager(resolvePiAgentDir());
		const piSessionManager = new PiSessionManager({
			helperPath: app.isPackaged
				? path.join(repositoryRoot, "extensions", "pi-session-helper.mjs")
				: path.join(app.getAppPath(), "dist", "runtime-extensions", "pi-session-helper.mjs"),
			nodeExecutable: process.env.CODEPIDDY_NODE_EXECUTABLE ?? (app.isPackaged ? process.execPath : "node"),
			packageDir: bundledPiPackageDir(repositoryRoot),
			agentDir: resolvePiAgentDir(),
			legacySessionDirectories: (projectRoot) => agentManager.legacySessionDirectories(projectRoot),
			switchCurrentSession: (input, cwdOverride) => agentManager.switchPiSession(input, cwdOverride),
			decorateSessions: (projectRoot, sessions) => agentManager.decoratePiSessions(projectRoot, sessions),
			beforeDeleteSession: (projectRoot, sessionPath) => agentManager.stopPiSessionForPath(projectRoot, sessionPath),
		});
		const piResourceManager = new PiResourceManager({
			helperPath: app.isPackaged
				? path.join(repositoryRoot, "extensions", "pi-resource-helper.mjs")
				: path.join(app.getAppPath(), "dist", "runtime-extensions", "pi-resource-helper.mjs"),
			nodeExecutable: process.env.CODEPIDDY_NODE_EXECUTABLE ?? (app.isPackaged ? process.execPath : "node"),
			packageDir: bundledPiPackageDir(repositoryRoot),
			agentDir: resolvePiAgentDir(),
			settingsStore,
		});
		agentManager.setModelScopeResolver((patterns) => piResourceManager.resolveEnabledModelIds(patterns));
		const diagnosticsManager = new DiagnosticsManager({
			agentDir: resolvePiAgentDir(),
			appVersion: app.getVersion(),
			getPiRuntimeStatus,
			listAuthProviders: () => piAuthManager.listProviders(),
			listConfiguredProviders: () => settingsStore.listProviders(),
			getMcpSnapshot: async () => {
				const result = await agentManager.runMcpAction({ action: "list" });
				return result.snapshot ?? { servers: [], errors: result.output ? [result.output] : [] };
			},
			getAgentSnapshot: (locator) => agentManager.getDiagnosticsAgentSnapshot(locator),
			getTrustStatus: (projectRoot) => (projectRoot ? piTrustManager.getStatus(projectRoot) : Promise.resolve(null)),
			getRecentErrors: () => agentManager.getRecentDiagnosticsErrors(),
		});
		const appUpdaterManager = new AppUpdaterManager({
			send: (state) => {
				for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channels.appUpdateEvent, state);
			},
		});
		registerIpcHandlers(
			agentManager,
			settingsStore,
			piResourceManager,
			piSessionManager,
			recentProjects,
			piAuthManager,
			piTrustManager,
			llamaCppManager,
			diagnosticsManager,
			appUpdaterManager,
			getPiRuntimeStatus,
			repositoryRoot,
		);
		mainWindow = createWindow(recentProjects);
		mainWindow.on("closed", () => {
			mainWindow = null;
		});
		const startupUpdateTimer = setTimeout(() => {
			void appUpdaterManager.checkForUpdates();
		}, 15_000);
		if (typeof startupUpdateTimer.unref === "function") startupUpdateTimer.unref();
		let shutdownStarted = false;
		app.on("before-quit", (event) => {
			if (shutdownStarted) return;
			event.preventDefault();
			shutdownStarted = true;
			stopAllTerminals();
			void agentManager.stopAll().finally(() => {
				recentProjects.close();
				app.quit();
			});
		});
		app.on("activate", () => {
			if (BrowserWindow.getAllWindows().length === 0) {
				mainWindow = createWindow(recentProjects);
				mainWindow.on("closed", () => {
					mainWindow = null;
				});
			}
		});
	});
}

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") app.quit();
});

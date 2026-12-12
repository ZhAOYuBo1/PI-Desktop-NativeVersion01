import type {
	AgentClientEvent,
	AgentCommandOption,
	AgentImageAttachment,
	AgentInstanceLocator,
	AgentModelSelection,
	AgentRole,
	AgentRuntimeDiagnostic,
	AgentSessionSnapshot,
	AgentSessionStats,
	AgentSlotSummary,
	AgentStatus,
	AuthClientEvent,
	AuthMethodType,
	AuthPromptRequest,
	AuthProviderSummary,
	CacheWarmingMode,
	CacheWarmingSettings,
	LaneKind,
	PendingExtensionUiRequest,
	PiNoticesSettings,
	PiRuntimeStatus,
	PiSessionSummary,
	ProjectSummary,
	ProjectTrustStatus,
	ProjectUiState,
	ProjectWriteLeaseStatus,
	PromptTemplateSummary,
	RecentProject,
	RetrySettings,
	SettingsStatus,
	ShareAgentSessionResult,
	WorkItemSummary,
} from "@codepiddy/shared";
import { COMPACTION_CANCELLED_MESSAGE, isCompactionCancellationError } from "@codepiddy/shared";
import {
	type ButtonHTMLAttributes,
	type CSSProperties,
	lazy,
	memo,
	type ReactNode,
	type Ref,
	Suspense,
	type SyntheticEvent,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import {
	appendPendingExtensionRequest,
	firstPendingExtensionRequest,
	removePendingExtensionRequest,
} from "../pending-extension-ui.ts";
import { ActivitySpark } from "./components/activity-spark.tsx";
import {
	activeToolActivityLabel,
	completedToolActivitySummary,
	thinkingActivityPreview,
} from "./components/activity-summary.ts";
import { AppIcon, type AppIconName } from "./components/app-icon.tsx";
import {
	type AssistantMessageStatus,
	assistantMessageStatus,
	assistantTextOrTerminalFallback,
	shouldKeepHistoryMessage,
} from "./components/assistant-message-status.ts";
import { assistantModelRouteLabel, formatUsageCost, sumTurnUsage } from "./components/assistant-turn-summary.ts";
import { ComposerTextarea } from "./components/composer-textarea.tsx";
import { resolveDesktopSettingsCommand } from "./components/desktop-settings-commands.ts";
import { FileMentionMenu } from "./components/FileMentionMenu.tsx";
import { isAbsoluteFilePath } from "./components/file-path.ts";
import { ImageAttachmentEditor } from "./components/ImageAttachmentEditor.tsx";
import {
	cachedImageCount,
	cachedImageUrl,
	imageDataUrl,
	releaseCachedImageUrls,
} from "./components/image-resource-cache.ts";
import { MessageContent } from "./components/message-content.tsx";
import { ModalShell } from "./components/modal-shell.tsx";
import { filterModelsBySearch } from "./components/model-search.ts";
import { PageFade } from "./components/page-fade.tsx";
import { PanelResizeHandle } from "./components/panel-resize-handle.tsx";
import { PiFlipLoader } from "./components/pi-flip-loader.tsx";
import { PiMark } from "./components/pi-mark.tsx";
import { PiReadyScreen } from "./components/pi-ready-screen.tsx";
import { ProcessDetailViewContext } from "./components/process-detail-view.ts";
import { expandPromptTemplateText, matchPromptTemplateText } from "./components/prompt-template.ts";
import { ProviderIcon } from "./components/provider-icon.tsx";
import { SessionShareDialog } from "./components/SessionShareDialog.tsx";
import { SessionStatsDialog } from "./components/SessionStatsDialog.tsx";
import { SlashCommandMenu } from "./components/SlashCommandMenu.tsx";
import { StreamStats } from "./components/StreamStats.tsx";
import { SelectMenu } from "./components/select-menu.tsx";
import { SessionExplorer } from "./components/session-explorer.tsx";
import { demoPiSessions, type PiSessionRow, sessionDisplayName } from "./components/session-sidebar.ts";
import {
	acceptsSessionSwitchEvent,
	remainingSessionSwitchLoadingMs,
	resolveSessionSwitchActivityState,
	sessionExplorerInteractionBusy,
	shouldApplySessionSnapshot,
} from "./components/session-switch-events.ts";
import { SettingsCheckbox } from "./components/settings-checkbox.tsx";
import { SettingsToastHost } from "./components/settings-toast-host.tsx";
import { showSettingsToast } from "./components/settings-toast-store.ts";
import { buildSidebarCatalog, type SidebarProjectGroup, sidebarProjectKey } from "./components/sidebar-catalog.ts";
import { StartupSplash } from "./components/startup-splash.tsx";
import { StateBlock } from "./components/state-block.tsx";
import {
	estimateTokens,
	extractStreamDurationMs,
	extractUsageOutput,
	extractUsageSummary,
	type FinalStreamStats,
} from "./components/stream-stats.ts";
import { ThinkingControl } from "./components/ThinkingControl.tsx";
import { ToolCallCard } from "./components/ToolCallCard.tsx";
import { thinkingLevelLabel } from "./components/thinking-levels.ts";
import { isToolPlaceholderText } from "./components/tool-display.ts";
import { extractToolResultImages } from "./components/tool-result-images.ts";
import { transcriptHistorySignature } from "./components/transcript-history-signature.ts";
import { TranscriptMinimap } from "./components/transcript-minimap.tsx";
import {
	normalizeThinkingDisplayMode,
	readTranscriptSmoothStreaming,
	readTranscriptThinkingDisplayMode,
	type ThinkingDisplayMode,
	writeTranscriptSmoothStreaming,
	writeTranscriptThinkingDisplayMode,
} from "./components/transcript-preferences.ts";
import { findTranscriptSearchMatches, transcriptItemMatches } from "./components/transcript-search.ts";
import { transcriptSearchRanges } from "./components/transcript-search-dom.ts";
import type { AssistantTranscriptPart, TranscriptItem } from "./components/transcript-types.ts";
import {
	clearTranscriptDisclosurePrefix,
	clearTranscriptDisclosuresExcept,
	readToolOutputExpanded,
	readTranscriptDisclosure,
	readTranscriptScrollState,
	TOOL_OUTPUT_EXPANDED_DISCLOSURE_KEY,
	type TranscriptScrollState,
	useToolOutputExpandedOverride,
	writeToolOutputExpanded,
	writeTranscriptDisclosure,
	writeTranscriptScrollState,
} from "./components/transcript-view-state.ts";
import {
	nextTranscriptVisibleLimit,
	TRANSCRIPT_RENDER_PAGE_SIZE,
	transcriptRenderStart,
} from "./components/transcript-window.ts";
import {
	buildInlineTranscriptBlocks,
	buildTranscriptTurnRows,
	findActiveTranscriptProcessBlockId,
	findFinalAssistantIds,
	findTranscriptTurnFooterIndex,
	formatTurnElapsed,
	groupTranscriptIntoTurns,
	hideLeadingSessionConfigurationEvents,
	processGroupElapsedMs,
	resolveProcessDisclosure,
	shouldShowTurnUsageFooter,
	type TranscriptBlockOptions,
	type TranscriptBlockProcess,
	type TranscriptEntryTiming,
	type TranscriptTurn,
	type TurnEntry,
} from "./components/turn-group.ts";
import { useComposerHistory } from "./components/use-composer-history.ts";
import { useSmoothText } from "./components/use-smooth-text.ts";
import { animateScrollElementTo, useTranscriptScroll } from "./components/use-transcript-scroll.ts";
import { WorkPanel } from "./components/WorkPanel.tsx";
import { toProjectRelativePath } from "./components/work-panel.ts";
import { demoProject } from "./demo-project.ts";
import { WORKSPACE_FILES_DRAG_TYPE } from "./workspace-drag.ts";

const LlamaCppSettings = lazy(() =>
	import("./components/LlamaCppSettings.tsx").then((module) => ({ default: module.LlamaCppSettings })),
);

// Settings panels are only rendered on the settings page; keep them out of the
// initial bundle and load their chunks on first settings open.
const CodemodeSettingsPanel = lazy(() =>
	import("./components/CodemodeSettingsPanel.tsx").then((module) => ({ default: module.CodemodeSettingsPanel })),
);
const CompactionSettingsPanel = lazy(() =>
	import("./components/CompactionSettingsPanel.tsx").then((module) => ({ default: module.CompactionSettingsPanel })),
);
const DiagnosticsSettings = lazy(() =>
	import("./components/DiagnosticsSettings.tsx").then((module) => ({ default: module.DiagnosticsSettings })),
);
const McpSettings = lazy(() =>
	import("./components/McpSettings.tsx").then((module) => ({ default: module.McpSettings })),
);
const ModelCatalogSettings = lazy(() =>
	import("./components/ModelCatalogSettings.tsx").then((module) => ({ default: module.ModelCatalogSettings })),
);
const ModelScopeSettings = lazy(() =>
	import("./components/ModelScopeSettings.tsx").then((module) => ({ default: module.ModelScopeSettings })),
);
const NativeSkillSettings = lazy(() =>
	import("./components/NativeSkillSettings.tsx").then((module) => ({ default: module.NativeSkillSettings })),
);
const PiPackageSettings = lazy(() =>
	import("./components/PiPackageSettings.tsx").then((module) => ({ default: module.PiPackageSettings })),
);
const ProjectTrustSettings = lazy(() =>
	import("./components/ProjectTrustSettings.tsx").then((module) => ({ default: module.ProjectTrustSettings })),
);
const PromptTemplateSettings = lazy(() =>
	import("./components/PromptTemplateSettings.tsx").then((module) => ({ default: module.PromptTemplateSettings })),
);
const ProviderSettings = lazy(() =>
	import("./components/ProviderSettings.tsx").then((module) => ({ default: module.ProviderSettings })),
);
const ShareSettings = lazy(() =>
	import("./components/ShareSettings.tsx").then((module) => ({ default: module.ShareSettings })),
);
const ToolSettingsPanel = lazy(() =>
	import("./components/ToolSettingsPanel.tsx").then((module) => ({ default: module.ToolSettingsPanel })),
);

const SIDEBAR_DEFAULT_WIDTH = 266;
/** Max simultaneously mounted transcript panes; older agents are evicted (transcript state dropped, history reloaded on return). */
const RETAINED_TRANSCRIPT_PANE_LIMIT = 4;
const SIDEBAR_MIN_WIDTH = 220;
const SIDEBAR_MAX_WIDTH = 420;
const MIN_PI_SESSION_SWITCH_LOADING_MS = 420;
const SIDEBAR_EXPANDED_PROJECTS_STORAGE_KEY = "codepiddy.sidebar.expandedProjects";

function clampSidebarWidth(value: number): number {
	return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(value)));
}

function loadStoredSidebarWidth(): number {
	try {
		const stored = Number(window.localStorage.getItem("codepiddy.sidebar.width"));
		return Number.isFinite(stored) && stored > 0 ? clampSidebarWidth(stored) : SIDEBAR_DEFAULT_WIDTH;
	} catch {
		return SIDEBAR_DEFAULT_WIDTH;
	}
}

function loadStoredSidebarVisible(): boolean {
	try {
		return window.localStorage.getItem("codepiddy.sidebar.visible") !== "false";
	} catch {
		return true;
	}
}

function loadStoredExpandedSidebarProjectKeys(): Set<string> {
	try {
		const parsed: unknown = JSON.parse(window.localStorage.getItem(SIDEBAR_EXPANDED_PROJECTS_STORAGE_KEY) ?? "[]");
		return new Set(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : []);
	} catch {
		return new Set();
	}
}

type Selection =
	| { type: "welcome" }
	| { type: "project" }
	| { type: "settings" }
	| { type: "lane"; lane: LaneKind }
	| { type: "work-item"; lane: LaneKind; workItemId: string }
	| { type: "agent"; lane: LaneKind; workItemId: string; role: AgentSlotSummary["role"] };

function workspacePathsFromDrag(dataTransfer: DataTransfer): string[] {
	try {
		const parsed: unknown = JSON.parse(dataTransfer.getData(WORKSPACE_FILES_DRAG_TYPE));
		return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
	} catch {
		return [];
	}
}

interface ResetAgentDialogState {
	workItem: WorkItemSummary;
	slot: AgentSlotSummary;
}

interface SessionPanelState {
	agentInstanceId: string;
	projectId: string;
	workItemId: string;
	role: AgentRole;
	snapshot: AgentSessionSnapshot;
}

interface SessionStatsDialogState {
	locator: AgentInstanceLocator;
}

interface SessionShareDialogState {
	locator: AgentInstanceLocator;
	result: ShareAgentSessionResult | null;
	error: string | null;
}

interface PiSessionCwdDialogState {
	locator: AgentInstanceLocator;
	row: PiSessionRow;
	previousSessionId: string | null;
	projectRoot: string;
}

interface PiSessionActionTarget {
	projectRoot: string;
	row: PiSessionRow;
}

interface ExtensionDialogState {
	agentInstanceId: string;
	projectId: string;
	workItemId: string;
	role: AgentRole;
	requestId: string;
	method: "select" | "confirm" | "input" | "editor";
	title: string;
	message: string;
	options: string[];
	placeholder: string;
	value: string;
}

interface ToolRecoveryOffer {
	toolName: string;
	reason: string;
}

function extensionDialogFromRequest(request: PendingExtensionUiRequest): ExtensionDialogState {
	return {
		agentInstanceId: request.agentInstanceId,
		projectId: request.projectId,
		workItemId: request.workItemId,
		role: request.role,
		requestId: request.requestId,
		method: request.method,
		title: request.title,
		message: request.message,
		options: request.options,
		placeholder: request.placeholder,
		value: request.prefill,
	};
}

interface AgentActivity {
	label: string;
	kind: "working" | "tool" | "compaction" | "retry" | "waiting" | "reconnecting";
	queued: number;
}

function agentActivityForSessionState(
	state: "idle" | "running" | "compacting" | "waiting" | "failed" | undefined,
): AgentActivity | null {
	if (state === "compacting") return { label: "正在压缩上下文", kind: "compaction", queued: 0 };
	if (state === "waiting") return { label: "等待 Pi 确认", kind: "waiting", queued: 0 };
	if (state === "running") return { label: "Pi 正在处理", kind: "working", queued: 0 };
	return null;
}

const _statusLabels: Record<AgentSlotSummary["status"], string> = {
	"not-created": "创建",
	idle: "空闲",
	running: "运行中",
	waiting: "等待",
	completed: "完成",
	failed: "失败",
};

const PROMPT_IMAGE_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_PROMPT_IMAGES = 8;
const MAX_PROMPT_IMAGE_BYTES = 10 * 1024 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sessionPathKey(value: string): string {
	const normalized = value.replace(/\\/g, "/").replace(/\/+$/, "");
	return /^[A-Za-z]:\//.test(normalized) ? normalized.toLowerCase() : normalized;
}

/** 更新最近项目元数据但不按最近打开时间重排侧栏。 */
function mergeRecentProjects(current: RecentProject[], fresh: RecentProject[]): RecentProject[] {
	const result = [...current];
	const indexByKey = new Map(current.map((item, index) => [sessionPathKey(item.rootPath), index]));
	for (const item of fresh) {
		const key = sessionPathKey(item.rootPath);
		const index = indexByKey.get(key);
		if (index !== undefined) {
			const existing = result[index];
			if (existing) result[index] = { ...existing, ...item };
			continue;
		}
		indexByKey.set(key, result.length);
		result.push(item);
	}
	return result;
}

function findAgentStatus(project: ProjectSummary | null, locator: AgentInstanceLocator): AgentStatus | null {
	for (const lane of project?.lanes ?? []) {
		for (const workItem of lane.workItems) {
			const slot = workItem.agentSlots.find(
				(candidate) => candidate.role === locator.role && candidate.currentInstanceId === locator.agentInstanceId,
			);
			if (slot) return slot.status;
		}
	}
	return null;
}

function extractMessageText(value: unknown): string {
	if (typeof value === "string") return value;
	if (Array.isArray(value)) return value.map(extractMessageText).filter(Boolean).join("\n");
	if (!isRecord(value)) return "";
	if (value.type === "text" && typeof value.text === "string") return value.text;
	if ("content" in value) return extractMessageText(value.content);
	return "";
}

function extractThinkingText(value: unknown): string {
	if (Array.isArray(value)) return value.map(extractThinkingText).filter(Boolean).join("\n");
	if (!isRecord(value)) return "";
	if (value.type === "thinking" && typeof value.thinking === "string") return value.thinking;
	if ("content" in value) return extractThinkingText(value.content);
	return "";
}

function extractMessageImages(value: unknown): AgentImageAttachment[] {
	const images: AgentImageAttachment[] = [];
	const visit = (current: unknown): void => {
		if (Array.isArray(current)) {
			for (const item of current) visit(item);
			return;
		}
		if (!isRecord(current)) return;
		if (
			current.type === "image" &&
			typeof current.data === "string" &&
			typeof current.mimeType === "string" &&
			PROMPT_IMAGE_MIME_TYPES.has(current.mimeType)
		) {
			const name =
				(typeof current.name === "string" && current.name.trim()) ||
				(typeof current.fileName === "string" && current.fileName.trim()) ||
				`图片 ${images.length + 1}`;
			images.push({
				id: `history-image-${images.length}-${current.data.slice(0, 12)}`,
				name,
				mimeType: current.mimeType as AgentImageAttachment["mimeType"],
				data: current.data,
			});
			return;
		}
		if ("content" in current) visit(current.content);
	};
	visit(value);
	return images;
}

async function imageAttachmentFromFile(file: File): Promise<AgentImageAttachment> {
	if (!PROMPT_IMAGE_MIME_TYPES.has(file.type)) throw new Error(`不支持的图片格式：${file.type || file.name}`);
	if (file.size > MAX_PROMPT_IMAGE_BYTES) throw new Error("单张图片不能超过 10MB");
	const bytes = new Uint8Array(await file.arrayBuffer());
	let binary = "";
	const chunkSize = 32_768;
	for (let offset = 0; offset < bytes.length; offset += chunkSize) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
	}
	return {
		id: crypto.randomUUID(),
		name: file.name || "clipboard-image",
		mimeType: file.type as AgentImageAttachment["mimeType"],
		data: btoa(binary),
	};
}

/** Pi 的 AssistantMessage 带 provider / model；存下来逐条展示，而不是回落到当前模型。 */
function assistantModelRef(value: unknown): { modelProvider?: string; modelId?: string; responseModel?: string } {
	if (!isRecord(value)) return {};
	const provider = typeof value.provider === "string" && value.provider.trim() ? value.provider : undefined;
	const modelId = typeof value.model === "string" && value.model.trim() ? value.model : undefined;
	const responseModel =
		typeof value.responseModel === "string" && value.responseModel.trim() ? value.responseModel : undefined;
	return {
		...(provider ? { modelProvider: provider } : {}),
		...(modelId ? { modelId } : {}),
		...(responseModel ? { responseModel } : {}),
	};
}

function buildModelLabels(models: AgentModelSelection["availableModels"] | undefined): Map<string, string> | undefined {
	if (!models || models.length === 0) return undefined;
	return new Map(models.map((model) => [`${model.provider}/${model.id}`, model.name]));
}

function finalizeAssistantTranscript(
	items: TranscriptItem[],
	assistantId: string | undefined,
	message: unknown,
	fallbackStatus: Exclude<AssistantMessageStatus, "streaming"> = "complete",
): TranscriptItem[] {
	if (!assistantId) return items;
	const messageRecord = isRecord(message) ? message : null;
	const status = messageRecord ? assistantMessageStatus(messageRecord) : fallbackStatus;
	const finalText = messageRecord ? extractMessageText(messageRecord.content) : "";
	const finalThinking = messageRecord ? extractThinkingText(messageRecord.content) : "";
	const finalParts = messageRecord ? assistantTranscriptParts(messageRecord.content) : [];
	const errorMessage =
		messageRecord && typeof messageRecord.errorMessage === "string" ? messageRecord.errorMessage : "";
	return items.flatMap((item) => {
		if (item.id !== assistantId || item.type !== "assistant") return [item];
		const text = finalText || item.text;
		const thinking = finalThinking || item.thinking;
		if (status === "complete" && !text && !thinking) return [];
		const usage = messageRecord ? extractUsageSummary(messageRecord) : null;
		const usageOutput = usage?.output ?? (messageRecord ? extractUsageOutput(messageRecord) : null);
		const statsTokens = usageOutput ?? estimateTokens(text.length);
		const messageDurationMs = extractStreamDurationMs(messageRecord);
		const thinkingLevel =
			messageRecord && typeof messageRecord.thinkingLevel === "string" && messageRecord.thinkingLevel.trim()
				? messageRecord.thinkingLevel
				: undefined;
		const messageTimestamp =
			messageRecord && typeof messageRecord.timestamp === "number" && Number.isFinite(messageRecord.timestamp)
				? messageRecord.timestamp
				: Date.now();
		return [
			{
				...item,
				...assistantModelRef(messageRecord),
				...(usage ? { usage } : {}),
				...(thinkingLevel ? { thinkingLevel } : {}),
				completedAt: messageTimestamp,
				...(finalParts.length > 0 ? { parts: finalParts } : {}),
				text: assistantTextOrTerminalFallback(text, status, errorMessage),
				...(thinking ? { thinking } : {}),
				status,
				...(statsTokens > 0
					? {
							streamStats: {
								tokens: statsTokens,
								estimated: usageOutput === null,
								...(usage ? { usage } : {}),
								...(messageDurationMs !== null
									? { elapsedMs: messageDurationMs }
									: typeof item.streamStartedAt === "number"
										? { elapsedMs: Math.max(0, Date.now() - item.streamStartedAt) }
										: {}),
							} satisfies FinalStreamStats,
						}
					: {}),
			},
		];
	});
}

/** 会话历史里的 timestamp 是 Unix 毫秒数（AgentMessage 定义），在线消息才带 ISO 字符串。 */
function historyTimestamp(message: Record<string, unknown>): string | null {
	const value = message.timestamp;
	if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString();
	if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return value;
	return null;
}

/**
 * 取 tool result 里的 unified patch。review 扩展会在 Write / Edit 完成后写入
 * details.patch；Pi core 自己的 Edit 结果也有 patch。没有 @@ 的 details.diff
 * 是旧版展示格式，不能当 diff 解析。
 */
function patchFromDetails(details: unknown): string | null {
	if (!isRecord(details)) return null;
	if (typeof details.patch === "string" && details.patch.includes("@@")) return details.patch;
	if (typeof details.diff === "string" && details.diff.includes("@@")) return details.diff;
	return null;
}

function extractToolResultPatch(result: unknown): string | null {
	return isRecord(result) ? patchFromDetails(result.details) : null;
}

function extractToolResultDetails(result: unknown): unknown {
	return isRecord(result) ? result.details : undefined;
}

/**
 * Pi 的 assistant message 把工具调用放在有序 content 部件里
 * （`{ type: "toolCall", id, name, arguments }`），紧跟其后的 toolResult message
 * 只带 toolCallId，不带参数。这里先把部件里的名字和参数收起来，历史工具卡
 * 才不会在刷新后只剩 toolName、args 为空。
 */
function collectToolCallArguments(messages: unknown[]): Map<string, { name: string; args: string }> {
	const result = new Map<string, { name: string; args: string }>();
	for (const rawMessage of messages) {
		const message =
			isRecord(rawMessage) && rawMessage.type === "message" && isRecord(rawMessage.message)
				? rawMessage.message
				: rawMessage;
		if (!isRecord(message) || message.role !== "assistant" || !Array.isArray(message.content)) continue;
		for (const part of message.content) {
			if (!isRecord(part) || part.type !== "toolCall") continue;
			const id = typeof part.id === "string" ? part.id : null;
			if (!id) continue;
			const name = typeof part.name === "string" && part.name ? part.name : "tool";
			const rawArguments = part.arguments;
			const args =
				typeof rawArguments === "string"
					? rawArguments
					: rawArguments === undefined
						? ""
						: JSON.stringify(rawArguments, null, 2);
			result.set(id, { name, args });
		}
	}
	return result;
}

function toolCallPartArgs(value: unknown): string {
	if (typeof value === "string") return value;
	if (value === undefined) return "";
	try {
		return JSON.stringify(value, null, 2);
	} catch {
		return String(value);
	}
}

/**
 * Assistant content is ordered (`thinking` / `text` / `toolCall`). Keep the
 * order so the transcript can render the same sequence the model produced,
 * instead of collapsing thinking above all text.
 */
function assistantTranscriptParts(value: unknown): AssistantTranscriptPart[] {
	if (typeof value === "string") return value.trim() ? [{ type: "text", key: "text-0", text: value }] : [];
	if (!Array.isArray(value)) return [];
	const parts: AssistantTranscriptPart[] = [];
	for (const rawPart of value) {
		if (!isRecord(rawPart)) continue;
		if (rawPart.type === "thinking" && typeof rawPart.thinking === "string") {
			if (rawPart.thinking)
				parts.push({ type: "thinking", key: `thinking-${parts.length}`, text: rawPart.thinking });
			continue;
		}
		if (rawPart.type === "text" && typeof rawPart.text === "string") {
			if (rawPart.text) parts.push({ type: "text", key: `text-${parts.length}`, text: rawPart.text });
			continue;
		}
		if (rawPart.type === "toolCall" && typeof rawPart.id === "string") {
			parts.push({
				type: "toolCall",
				key: `toolCall-${parts.length}`,
				id: rawPart.id,
				name: typeof rawPart.name === "string" && rawPart.name ? rawPart.name : "tool",
				args: toolCallPartArgs(rawPart.arguments),
			});
		}
	}
	return parts;
}

function appendAssistantPart(
	parts: AssistantTranscriptPart[] | undefined,
	type: "thinking" | "text",
	delta: string,
): AssistantTranscriptPart[] {
	const next = [...(parts ?? [])];
	const last = next.at(-1);
	if (last?.type === type) {
		next[next.length - 1] = { type, key: last.key, text: last.text + delta };
	} else {
		next.push({ type, key: `${type}-${next.length}`, text: delta });
	}
	return next;
}

function partialAssistantParts(value: unknown): AssistantTranscriptPart[] | undefined {
	if (!isRecord(value) || !("content" in value)) return undefined;
	const parts = assistantTranscriptParts(value.content);
	return parts.length > 0 ? parts : undefined;
}

function hasRenderableAssistantParts(item: Extract<TranscriptItem, { type: "assistant" }>): boolean {
	return Boolean(
		item.parts?.some(
			(part) =>
				(part.type === "thinking" || part.type === "text") && part.text.trim() && !isToolPlaceholderText(part.text),
		),
	);
}

function assistantRenderableParts(item: Extract<TranscriptItem, { type: "assistant" }>): AssistantTranscriptPart[] {
	return item.parts?.length
		? item.parts
		: [
				...(item.thinking?.trim() && !isToolPlaceholderText(item.thinking)
					? [{ type: "thinking" as const, key: "thinking-fallback", text: item.thinking }]
					: []),
				...(item.text.trim() && !isToolPlaceholderText(item.text)
					? [{ type: "text" as const, key: "text-fallback", text: item.text }]
					: []),
			];
}

function historyEntryId(entry: Record<string, unknown>): string | undefined {
	return typeof entry.id === "string" && entry.id ? entry.id : undefined;
}

function historyEntryParentId(entry: Record<string, unknown>): string | null | undefined {
	if (entry.parentId === null) return null;
	return typeof entry.parentId === "string" ? entry.parentId : undefined;
}

function historyEntryTimestamp(entry: Record<string, unknown>): string | null {
	const value = entry.timestamp;
	if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString();
	if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return value;
	return null;
}

/**
 * 消息里只写了 basename 时（例如 `index.ts`），在项目里按文件名找精确同名项。
 * 唯一匹配才算数；找不到或有歧义都返回空数组，交给调用方提示。
 */
async function findProjectFileMatches(projectRoot: string, path: string): Promise<string[]> {
	const name = path.replace(/\\/g, "/").split("/").pop()?.toLowerCase() ?? "";
	if (!name) return [];
	try {
		const results = await window.codepiddy.searchProjectFiles(projectRoot, name);
		return results.filter((relative) => relative.replace(/\\/g, "/").split("/").pop()?.toLowerCase() === name);
	} catch {
		return [];
	}
}

function normalizeHistory(values: unknown[]): TranscriptItem[] {
	const items: TranscriptItem[] = [];
	const toolCallArguments = collectToolCallArguments(values);
	for (const [index, value] of values.entries()) {
		if (!isRecord(value)) continue;
		const entry = value;
		const entryId = historyEntryId(entry);
		const parentId = historyEntryParentId(entry);
		if (entry.type === "compaction") {
			const summary = typeof entry.summary === "string" ? entry.summary : "";
			const tokensBefore =
				typeof entry.tokensBefore === "number" && Number.isFinite(entry.tokensBefore) ? entry.tokensBefore : 0;
			const createdAt = historyEntryTimestamp(entry);
			items.push({
				id: entryId ?? `history-compaction-${index}`,
				type: "compaction",
				text: `上下文已压缩 · 压缩前 ${formatTokenCount(tokensBefore)} tokens`,
				summary,
				tokensBefore,
				...(entryId ? { entryId } : {}),
				...(parentId !== undefined ? { parentId } : {}),
				...(createdAt ? { createdAt } : {}),
			});
			continue;
		}
		if (entry.type === "context_edit") {
			const targetId = typeof entry.targetId === "string" ? entry.targetId : "";
			const replacement = extractMessageText(entry.replacement);
			const createdAt = historyEntryTimestamp(entry);
			items.push({
				id: entryId ?? `history-context-edit-${index}`,
				type: "context_edit",
				text: targetId ? `上下文条目已编辑 · ${targetId}` : "上下文条目已编辑",
				targetId,
				replacement,
				...(entryId ? { entryId } : {}),
				...(parentId !== undefined ? { parentId } : {}),
				...(createdAt ? { createdAt } : {}),
			});
			continue;
		}
		if (entry.type === "model_change") {
			const modelId = typeof entry.modelId === "string" ? entry.modelId : "unknown";
			const modelProvider = typeof entry.provider === "string" ? entry.provider : undefined;
			const createdAt = historyEntryTimestamp(entry);
			items.push({
				id: entryId ?? `history-model-change-${index}`,
				type: "model_change",
				text: `切换模型 · ${modelProvider ? `${modelProvider}/` : ""}${modelId}`,
				...(modelProvider ? { modelProvider } : {}),
				modelId,
				...(entryId ? { entryId } : {}),
				...(parentId !== undefined ? { parentId } : {}),
				...(createdAt ? { createdAt } : {}),
			});
			continue;
		}
		if (entry.type === "thinking_level_change") {
			const thinkingLevel = typeof entry.thinkingLevel === "string" ? entry.thinkingLevel : "unknown";
			const createdAt = historyEntryTimestamp(entry);
			items.push({
				id: entryId ?? `history-thinking-change-${index}`,
				type: "thinking_level_change",
				text: `思考强度 · ${thinkingLevel}`,
				thinkingLevel,
				...(entryId ? { entryId } : {}),
				...(parentId !== undefined ? { parentId } : {}),
				...(createdAt ? { createdAt } : {}),
			});
			continue;
		}
		if (entry.type === "branch_summary") {
			const summary = typeof entry.summary === "string" ? entry.summary : "";
			const createdAt = historyEntryTimestamp(entry);
			items.push({
				id: entryId ?? `history-branch-summary-${index}`,
				type: "system",
				text: summary ? `分支摘要\n\n${summary}` : "分支摘要",
				...(entryId ? { entryId } : {}),
				...(parentId !== undefined ? { parentId } : {}),
				...(createdAt ? { createdAt } : {}),
			});
			continue;
		}
		if (entry.type === "custom_message") {
			const text = extractMessageText(entry.content);
			if (text.trim()) {
				const createdAt = historyEntryTimestamp(entry);
				items.push({
					id: entryId ?? `history-custom-${index}`,
					type: "system",
					text,
					...(entryId ? { entryId } : {}),
					...(parentId !== undefined ? { parentId } : {}),
					...(createdAt ? { createdAt } : {}),
				});
			}
			continue;
		}
		const message =
			entry.type === "message"
				? isRecord(entry.message)
					? entry.message
					: null
				: typeof entry.role === "string"
					? entry
					: null;
		if (!message) continue;
		const text = extractMessageText(message.content);
		const images = extractMessageImages(message.content);
		const role = message.role;
		const thinking = role === "assistant" ? extractThinkingText(message.content) : "";
		const assistantParts = role === "assistant" ? assistantTranscriptParts(message.content) : [];
		const assistantStatus = role === "assistant" ? assistantMessageStatus(message) : "complete";
		const errorMessage = typeof message.errorMessage === "string" ? message.errorMessage : "";
		if (
			!shouldKeepHistoryMessage({
				role: typeof role === "string" ? role : "",
				text,
				thinking,
				hasUserImages: role === "user" && images.length > 0,
				hasToolImages: role === "toolResult" && images.length > 0,
				status: assistantStatus,
			})
		)
			continue;
		const createdAt = historyEntryTimestamp(entry) ?? historyTimestamp(message);
		if (role === "toolResult") {
			const patch = patchFromDetails(message.details);
			const toolCallId = typeof message.toolCallId === "string" ? message.toolCallId : "";
			const call = toolCallId ? toolCallArguments.get(toolCallId) : undefined;
			const usage = extractUsageSummary(message);
			items.push({
				id: toolCallId || `history-tool-${index}`,
				type: "tool",
				...(entryId ? { entryId } : {}),
				...(parentId !== undefined ? { parentId } : {}),
				name: (typeof message.toolName === "string" && message.toolName) || call?.name || "tool",
				args: call?.args ?? "",
				text: patch || text,
				details: message.details,
				...(images.length > 0 ? { images } : {}),
				...(usage ? { usage } : {}),
				status: "completed",
				isError: message.isError === true,
				...(typeof message.durationMs === "number" && Number.isFinite(message.durationMs)
					? { durationMs: Math.max(0, message.durationMs) }
					: {}),
				...(createdAt ? { completedAt: Date.parse(createdAt) } : {}),
			});
		} else if (role === "assistant") {
			const usage = extractUsageSummary(message);
			const historyUsage = usage?.output ?? extractUsageOutput(message);
			const historyTokens = historyUsage ?? estimateTokens(text.length);
			const historyDurationMs = extractStreamDurationMs(message);
			const thinkingLevel =
				typeof message.thinkingLevel === "string" && message.thinkingLevel.trim()
					? message.thinkingLevel
					: undefined;
			items.push({
				id: `history-${index}`,
				type: "assistant",
				...(entryId ? { entryId } : {}),
				...(parentId !== undefined ? { parentId } : {}),
				text: assistantTextOrTerminalFallback(text, assistantStatus, errorMessage),
				...(thinking ? { thinking } : {}),
				...(assistantParts.length > 0 ? { parts: assistantParts } : {}),
				status: assistantStatus,
				...(createdAt ? { createdAt } : {}),
				...(createdAt ? { completedAt: Date.parse(createdAt) } : {}),
				...(usage ? { usage } : {}),
				...(thinkingLevel ? { thinkingLevel } : {}),
				...(historyTokens > 0
					? {
							streamStats: {
								tokens: historyTokens,
								estimated: historyUsage === null,
								...(usage ? { usage } : {}),
								...(historyDurationMs !== null ? { elapsedMs: historyDurationMs } : {}),
							},
						}
					: {}),
				...assistantModelRef(message),
			});
		} else {
			items.push({
				id: `history-${index}`,
				type: role === "user" ? "user" : "system",
				...(entryId ? { entryId } : {}),
				...(parentId !== undefined ? { parentId } : {}),
				text,
				...(role === "user" && images.length > 0 ? { images } : {}),
				...(createdAt ? { createdAt } : {}),
			});
		}
	}
	return hideLeadingSessionConfigurationEvents(items);
}

/**
 * 历史事件是会话的权威快照，但流式中的 assistant 消息要到 message_end 才会
 * 进入 AgentMessage 列表，因此 get_messages 里看不到它。直接替换会把用户
 * 正在看的回复抹掉，随后 message_update 又从零拼一段。这里把仍在流式的
 * 本地条目接回历史尾部，流式增量才能继续追加而不是重建。
 */
function beginTranscriptHistoryMerge(
	current: TranscriptItem[],
	history: TranscriptItem[],
	activeAssistantId: string | undefined,
): TranscriptItem[] {
	if (!activeAssistantId) return history;
	const active = current.find((item) => item.id === activeAssistantId);
	if (!active || active.type !== "assistant") return history;
	if (history.some((item) => item.type === "assistant" && item.status === "streaming")) return history;
	const lastHistoryAssistant = [...history].reverse().find((item) => item.type === "assistant");
	const activeStartedAt = active.createdAt ? Date.parse(active.createdAt) : Number.NaN;
	const historyCompletedAt = lastHistoryAssistant?.createdAt ? Date.parse(lastHistoryAssistant.createdAt) : Number.NaN;
	const historyIsStale =
		Number.isFinite(activeStartedAt) && Number.isFinite(historyCompletedAt) && historyCompletedAt >= activeStartedAt;
	if (historyIsStale) return history;
	return [...history, active];
}

function formatMessageTime(value: string | undefined): string | null {
	if (!value) return null;
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return null;
	// 会话可能跨天，只有时分无法判断是哪一次；统一显示年月日时分。
	return new Intl.DateTimeFormat(undefined, {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
	}).format(date);
}

function normalizeMessageForkText(value: string): string {
	return value.replace(/\s+/g, " ").trim();
}

function buildTurnForkEntryMap(
	items: TranscriptItem[],
	snapshot: AgentSessionSnapshot | undefined,
): Map<string, string> {
	const result = new Map<string, string>();
	if (!snapshot) return result;
	const candidates = snapshot.nodes
		.filter((node) => node.forkable && node.role === "user" && normalizeMessageForkText(node.text))
		.map((node) => ({
			entryId: node.entryId,
			text: normalizeMessageForkText(node.text),
			timestamp: node.timestamp ? Date.parse(node.timestamp) : Number.NaN,
		}));
	const used = new Set<string>();
	let currentTurnEntryId: string | null = null;
	for (const item of items) {
		if (item.type === "assistant") {
			if (currentTurnEntryId) result.set(item.id, currentTurnEntryId);
			continue;
		}
		if (item.type !== "user") continue;
		const text = normalizeMessageForkText(item.text);
		if (!text) {
			currentTurnEntryId = null;
			continue;
		}
		const itemTimestamp = item.createdAt ? Date.parse(item.createdAt) : Number.NaN;
		const matches = candidates
			.filter((candidate) => !used.has(candidate.entryId) && candidate.text === text)
			.sort((left, right) => {
				const leftDistance =
					Number.isFinite(itemTimestamp) && Number.isFinite(left.timestamp)
						? Math.abs(left.timestamp - itemTimestamp)
						: Number.POSITIVE_INFINITY;
				const rightDistance =
					Number.isFinite(itemTimestamp) && Number.isFinite(right.timestamp)
						? Math.abs(right.timestamp - itemTimestamp)
						: Number.POSITIVE_INFINITY;
				return leftDistance - rightDistance;
			});
		const match = matches[0];
		if (!match) {
			currentTurnEntryId = null;
			continue;
		}
		used.add(match.entryId);
		currentTurnEntryId = match.entryId;
		result.set(item.id, match.entryId);
	}
	return result;
}

/**
 * 每轮末尾的低对比元信息：首行固定为时间、模型和思考级别，次行固定为 usage 与成本。
 * 历史消息按各自实际使用的模型取值，缺失字段不显示。
 */
function TurnUsageFooter({
	items,
	assistantModel,
	statsItem,
}: {
	items: readonly Extract<TranscriptItem, { type: "assistant" | "tool" }>[];
	assistantModel?: string;
	statsItem?: Extract<TranscriptItem, { type: "assistant" }>;
}) {
	const assistantItems = items.filter(
		(item): item is Extract<TranscriptItem, { type: "assistant" }> => item.type === "assistant",
	);
	const latest = [...assistantItems]
		.reverse()
		.find((item) => item.modelId || item.responseModel || item.usage || item.thinkingLevel);
	const model = assistantModel || latest?.modelId;
	const usage = sumTurnUsage(items);
	const timeItem = statsItem ?? assistantItems.at(-1);
	const messageTime = formatMessageTime(
		timeItem?.completedAt !== undefined ? new Date(timeItem.completedAt).toISOString() : timeItem?.createdAt,
	);
	const metaChips: string[] = [];
	if (model) metaChips.push(model);
	if (latest?.thinkingLevel) metaChips.push(`思考 ${latest.thinkingLevel}`);
	const usageChips: string[] = [];
	if (usage) {
		usageChips.push(`输入 ${formatTokenCount(usage.input)}`);
		usageChips.push(`输出 ${formatTokenCount(usage.output)}`);
		if (usage.cacheRead > 0) usageChips.push(`缓存读 ${formatTokenCount(usage.cacheRead)}`);
		if (usage.cacheWrite > 0) usageChips.push(`缓存写 ${formatTokenCount(usage.cacheWrite)}`);
		if (usage.reasoning > 0) usageChips.push(`推理 ${formatTokenCount(usage.reasoning)}`);
		usageChips.push(`合计 ${formatTokenCount(usage.total)}`);
		const costLabel = formatUsageCost(usage);
		if (costLabel) usageChips.push(costLabel);
	}
	if (metaChips.length === 0 && usageChips.length === 0 && !statsItem && !messageTime) return null;
	return (
		<div className="turn-usage-footer">
			<div className="turn-usage-summary">
				<div className="turn-usage-row turn-usage-meta">
					{messageTime ? <time className="turn-usage-time">{messageTime}</time> : null}
					{metaChips.map((chip, index) => (
						<span className="turn-usage-chip" key={`${index}:${chip}`} title={chip}>
							{chip}
						</span>
					))}
				</div>
				{usageChips.length > 0 ? (
					<div className="turn-usage-row turn-usage-metrics">
						{usageChips.map((chip, index) => (
							<span className="turn-usage-chip" key={`${index}:${chip}`} title={chip}>
								{chip}
							</span>
						))}
					</div>
				) : null}
			</div>
			{statsItem ? (
				<StreamStats
					status={statsItem.status}
					text={statsItem.text}
					streamStartedAt={statsItem.streamStartedAt}
					streamStats={statsItem.streamStats}
				/>
			) : null}
		</div>
	);
}

/** 与 Pi parseSkillBlock 同规则：技能块在用户消息开头，块后可带正文 */
function parseSkillBlockContent(
	text: string,
): { name: string; location: string; content: string; userMessage?: string } | null {
	const match = text.match(/^<skill name="([^"]+)" location="([^"]+)">\n([\s\S]*?)\n<\/skill>(?:\n\n([\s\S]+))?$/);
	if (!match) return null;
	return { name: match[1]!, location: match[2]!, content: match[3]!, userMessage: match[4]?.trim() || undefined };
}

/** 实时气泡兜底：用户刚发出的 /skill:<name> 原始文本先折成技能行，历史同步后换成真实技能块 */
function parseSkillInvocationContent(
	text: string,
): { name: string; location: string; content: string; userMessage?: string } | null {
	const match = text.match(/^\/skill:([^\s]+)(?:\s+([\s\S]*))?$/);
	if (!match) return null;
	return { name: match[1]!, location: "", content: match[2]?.trim() ?? "", userMessage: undefined };
}

function SkillBlockPart({
	name,
	location,
	content,
	sessionId,
	label = "技能",
	stateKey,
}: {
	name: string;
	location: string;
	content: string;
	sessionId: string;
	stateKey: string;
	label?: string;
}) {
	const sessionOverride = useToolOutputExpandedOverride(sessionId);
	const [manualOpen, setManualOpen] = useState<boolean | undefined>(() =>
		readTranscriptDisclosure(sessionId, stateKey),
	);
	useEffect(() => {
		setManualOpen(readTranscriptDisclosure(sessionId, stateKey));
	}, [sessionId, stateKey]);
	const previousSessionOverrideRef = useRef(sessionOverride);
	useEffect(() => {
		if (previousSessionOverrideRef.current === sessionOverride) return;
		previousSessionOverrideRef.current = sessionOverride;
		setManualOpen(readTranscriptDisclosure(sessionId, stateKey));
	}, [sessionId, stateKey, sessionOverride]);
	const open = manualOpen ?? sessionOverride ?? false;
	return (
		<div className={`skill-block${open ? " open" : ""}`}>
			<button
				type="button"
				className="skill-block-summary"
				aria-expanded={open}
				title={location}
				onClick={() => {
					const next = !open;
					writeTranscriptDisclosure(sessionId, stateKey, next);
					setManualOpen(next);
				}}
			>
				<PiMark className="pi-inline-mark" />
				<span>{`${label} · ${name}`}</span>
				{location ? <small>{location}</small> : null}
			</button>
			{open ? <div className="skill-block-content">{content}</div> : null}
		</div>
	);
}

function AssistantThinkingPart({
	text,
	mode,
	streaming,
	sessionId,
	stateKey,
	hideThinkingBlock,
}: {
	text: string;
	mode: ThinkingDisplayMode;
	streaming: boolean;
	sessionId: string;
	stateKey: string;
	hideThinkingBlock: boolean;
}) {
	const processDetailView = useContext(ProcessDetailViewContext);
	const sessionOverride = useToolOutputExpandedOverride(sessionId);
	const [manualOpen, setManualOpen] = useState<boolean | undefined>(() =>
		readTranscriptDisclosure(sessionId, stateKey),
	);
	useEffect(() => {
		setManualOpen(readTranscriptDisclosure(sessionId, stateKey));
	}, [sessionId, stateKey]);
	const previousSessionOverrideRef = useRef(sessionOverride);
	useEffect(() => {
		if (previousSessionOverrideRef.current === sessionOverride) return;
		previousSessionOverrideRef.current = sessionOverride;
		setManualOpen(readTranscriptDisclosure(sessionId, stateKey));
	}, [sessionId, stateKey, sessionOverride]);
	const open = !hideThinkingBlock && (manualOpen ?? sessionOverride ?? mode === "detailed");
	useEffect(() => {
		processDetailView?.reportExpanded(stateKey, open, manualOpen === true);
		return () => processDetailView?.reportExpanded(stateKey, false);
	}, [manualOpen, open, processDetailView, stateKey]);
	const preview = thinkingActivityPreview(text);
	if (hideThinkingBlock) return null;
	return (
		<div className={`thinking-block assistant-thinking-part${open ? " open" : ""}`}>
			<button
				type="button"
				className="thinking-summary"
				aria-expanded={open}
				title={preview}
				onClick={() => {
					const next = !open;
					writeTranscriptDisclosure(sessionId, stateKey, next);
					setManualOpen(next);
				}}
			>
				<PiMark className="pi-inline-mark" />
				<span>思考</span>
				<small aria-live={streaming ? "polite" : undefined}>{preview}</small>
			</button>
			{open ? <p>{text}</p> : null}
		</div>
	);
}

function AssistantTextPart({
	text,
	streaming,
	smoothStreaming,
	sessionId,
	disclosureScope,
	onOpenFile,
	onResolveFile,
}: {
	text: string;
	streaming: boolean;
	smoothStreaming: boolean;
	sessionId: string;
	disclosureScope: string;
	onOpenFile?: (path: string) => void;
	onResolveFile?: (path: string) => Promise<boolean>;
}) {
	const reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	const enabled = smoothStreaming && !reducedMotion;
	const displayText = useSmoothText(text, streaming, enabled);
	return (
		<div className="assistant-text-part">
			<MessageContent
				text={displayText}
				onOpenFile={onOpenFile}
				onResolveFile={onResolveFile}
				sessionId={sessionId}
				disclosureScope={disclosureScope}
			/>
		</div>
	);
}

function AssistantParts({
	parts,
	streaming,
	thinkingDisplayMode,
	hideThinkingBlock,
	smoothStreaming,
	sessionId,
	disclosureKeyPrefix,
	onOpenFile,
	onResolveFile,
}: {
	parts: AssistantTranscriptPart[];
	streaming: boolean;
	thinkingDisplayMode: ThinkingDisplayMode;
	smoothStreaming: boolean;
	sessionId: string;
	disclosureKeyPrefix: string;
	hideThinkingBlock: boolean;
	onOpenFile?: (path: string) => void;
	onResolveFile?: (path: string) => Promise<boolean>;
}) {
	const visibleParts = parts.filter(
		(part): part is Extract<AssistantTranscriptPart, { type: "thinking" | "text" }> =>
			part.type !== "toolCall" && part.text.trim().length > 0 && !isToolPlaceholderText(part.text),
	);
	if (visibleParts.length === 0) return null;
	return (
		<div className="assistant-parts">
			{visibleParts.map((part) =>
				part.type === "thinking" ? (
					<AssistantThinkingPart
						key={part.key}
						text={part.text}
						mode={thinkingDisplayMode}
						streaming={streaming}
						sessionId={sessionId}
						stateKey={`${disclosureKeyPrefix}:thinking:${part.key}`}
						hideThinkingBlock={hideThinkingBlock}
					/>
				) : (
					<AssistantTextPart
						key={part.key}
						text={part.text}
						streaming={streaming}
						smoothStreaming={smoothStreaming}
						sessionId={sessionId}
						disclosureScope={`${disclosureKeyPrefix}:text:${part.key}`}
						onOpenFile={onOpenFile}
						onResolveFile={onResolveFile}
					/>
				),
			)}
		</div>
	);
}

/** blob URL 失效（如缓存驱逐）时回退到原始 data URL，避免图片直接看不到。 */
function handleCachedImageError(image: AgentImageAttachment) {
	return (event: SyntheticEvent<HTMLImageElement>): void => {
		const img = event.currentTarget;
		const fallback = imageDataUrl(image);
		if (img.src !== fallback) img.src = fallback;
	};
}

async function writeTextToClipboard(text: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
	} catch (error) {
		if ("codepiddy" in window && typeof window.codepiddy.writeClipboardText === "function") {
			await window.codepiddy.writeClipboardText(text);
			return;
		}
		throw error;
	}
}

async function copyImageAttachment(image: AgentImageAttachment): Promise<void> {
	try {
		if (!navigator.clipboard.write || typeof ClipboardItem === "undefined") {
			throw new Error("当前环境不支持复制图片");
		}
		const binary = atob(image.data);
		const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
		const blob = new Blob([bytes], { type: image.mimeType || "image/png" });
		await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
	} catch (error) {
		if ("codepiddy" in window && typeof window.codepiddy.writeClipboardImage === "function") {
			await window.codepiddy.writeClipboardImage({ data: image.data, mimeType: image.mimeType });
			return;
		}
		throw error;
	}
}

const TranscriptMessage = memo(function TranscriptMessage({
	sessionId,
	item,
	invocationCommands,
	showMessageActions,
	forkEntryId,
	forkPending,
	onFork,
	onOpenFile,
	onResolveFile,
	onEditImage,
	thinkingDisplayMode,
	hideThinkingBlock,
	smoothStreaming,
}: {
	sessionId: string;
	item: Extract<TranscriptItem, { type: "user" | "assistant" | "system" }>;
	invocationCommands?: AgentCommandOption[];
	showMessageActions: boolean;
	forkEntryId?: string;
	forkPending?: boolean;
	onFork?(entryId: string): void;
	onOpenFile?(path: string): void;
	onResolveFile?(path: string): Promise<boolean>;
	onEditImage?(image: AgentImageAttachment): void;
	thinkingDisplayMode: ThinkingDisplayMode;
	hideThinkingBlock: boolean;
	smoothStreaming: boolean;
}) {
	const [copied, setCopied] = useState(false);
	const skillBlock =
		item.type === "user" ? (parseSkillBlockContent(item.text) ?? parseSkillInvocationContent(item.text)) : null;
	const invocationRest =
		item.type === "user" && item.invocationKind && item.invocationName
			? item.text.slice(item.text.indexOf(item.invocationName) + item.invocationName.length).trim()
			: "";
	// 重启后历史条目只剩提示词展开正文、没有命令名，靠模板正文反向匹配恢复折行；实时条目已在发送时打了标记，不走这里
	const userInvocationKind = item.type === "user" ? item.invocationKind : undefined;
	const historyPromptTemplate = useMemo(() => {
		if (item.type !== "user" || userInvocationKind || !invocationCommands?.length) return null;
		return matchPromptTemplateText(item.text, invocationCommands);
	}, [invocationCommands, userInvocationKind, item.text, item.type]);
	// 实时提示词气泡展开时显示展开后的正文（以前只显示参数，没填参数时展开是空的）
	const expandedPromptText =
		userInvocationKind === "prompt" ? expandPromptTemplateText(item.text, invocationCommands ?? []) : "";
	const invocationContent =
		expandedPromptText && expandedPromptText !== item.text ? expandedPromptText : invocationRest;
	// 实时技能气泡（/skill: 原始文本）展开时显示技能正文，参数留作正文下的用户消息，与历史同步后的技能块一致
	const liveSkillContent =
		item.type === "user" && skillBlock && !skillBlock.location
			? invocationCommands?.find(
					(command) => command.source === "skill" && command.name === `skill:${skillBlock.name}`,
				)?.content
			: undefined;
	const [imagePreviewIndex, setImagePreviewIndex] = useState<number | null>(null);
	const [copiedImageId, setCopiedImageId] = useState<string | null>(null);
	const copyText =
		item.text ||
		(item.type === "assistant"
			? (item.parts ?? [])
					.filter((part) => part.type === "text")
					.map((part) => part.text)
					.join("")
			: "");
	const systemOutputIsLong = item.type === "system" && (item.text.length > 360 || item.text.split("\n").length > 8);
	async function copyMessage(): Promise<void> {
		if (!copyText) return;
		try {
			await writeTextToClipboard(copyText);
			setCopied(true);
			setTimeout(() => setCopied(false), 1400);
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? `复制失败：${caught.message}` : "复制失败", "error");
		}
	}
	async function copyImage(image: AgentImageAttachment): Promise<void> {
		try {
			await copyImageAttachment(image);
			setCopiedImageId(image.id);
			setTimeout(() => setCopiedImageId(null), 1400);
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? `复制图片失败：${caught.message}` : "复制图片失败", "error");
		}
	}
	const messageImages = item.type === "user" ? (item.images ?? []) : [];
	const previewImage = imagePreviewIndex === null ? null : (messageImages[imagePreviewIndex] ?? null);
	return (
		<div
			className={`message message-${item.type} ${item.type === "assistant" ? `message-${item.status}` : ""}${item.type === "system" ? ` message-system-${item.tone ?? "info"}` : ""}`}
		>
			<div className="message-body">
				<div className={item.type === "user" ? "message-user-bubble" : "message-content-block"}>
					{item.type === "assistant" && hasRenderableAssistantParts(item) ? (
						<AssistantParts
							parts={assistantRenderableParts(item)}
							streaming={item.status === "streaming"}
							thinkingDisplayMode={thinkingDisplayMode}
							hideThinkingBlock={hideThinkingBlock}
							smoothStreaming={smoothStreaming}
							sessionId={sessionId}
							disclosureKeyPrefix={item.id}
							onOpenFile={onOpenFile}
							onResolveFile={onResolveFile}
						/>
					) : item.type === "assistant" && item.thinking && !isToolPlaceholderText(item.thinking) ? (
						<AssistantThinkingPart
							text={item.thinking}
							mode={thinkingDisplayMode}
							streaming={item.status === "streaming"}
							sessionId={sessionId}
							stateKey={`${item.id}:thinking-fallback`}
							hideThinkingBlock={hideThinkingBlock}
						/>
					) : null}
					{item.type === "user" && item.images?.length ? (
						<div className="message-image-grid">
							{item.images.map((image, index) => (
								<button
									key={image.id}
									type="button"
									className="message-image-button"
									title={image.name}
									aria-label={`预览图片 ${image.name}`}
									onClick={() => setImagePreviewIndex(index)}
								>
									<img
										src={cachedImageUrl(image)}
										alt={image.name}
										loading="lazy"
										decoding="async"
										onError={handleCachedImageError(image)}
									/>
								</button>
							))}
						</div>
					) : null}
					{item.type === "assistant" && hasRenderableAssistantParts(item) ? null : systemOutputIsLong ? (
						<details className="system-output-fold">
							<summary>
								<span>系统输出</span>
								<small>{item.text.length.toLocaleString()} 字符</small>
							</summary>
							<div className="system-output-content">
								<MessageContent
									text={item.text}
									onOpenFile={onOpenFile}
									onResolveFile={onResolveFile}
									sessionId={sessionId}
									disclosureScope={`${item.id}:system-fold`}
								/>
							</div>
						</details>
					) : skillBlock ? (
						<>
							<SkillBlockPart
								name={skillBlock.name}
								location={skillBlock.location}
								content={liveSkillContent ?? skillBlock.content}
								sessionId={sessionId}
								stateKey={`${item.id}:skill`}
							/>
							{liveSkillContent && skillBlock.content.trim() ? (
								<MessageContent
									text={skillBlock.content}
									onOpenFile={onOpenFile}
									onResolveFile={onResolveFile}
									sessionId={sessionId}
									disclosureScope={`${item.id}:skill-user`}
								/>
							) : skillBlock.userMessage ? (
								<MessageContent
									text={skillBlock.userMessage}
									onOpenFile={onOpenFile}
									onResolveFile={onResolveFile}
									sessionId={sessionId}
									disclosureScope={`${item.id}:skill-user`}
								/>
							) : null}
						</>
					) : item.type === "user" && item.invocationKind && item.invocationName ? (
						<SkillBlockPart
							label={item.invocationKind === "prompt" ? "提示词" : "命令"}
							name={item.invocationName}
							location=""
							content={invocationContent}
							sessionId={sessionId}
							stateKey={`${item.id}:invocation`}
						/>
					) : item.type === "user" && historyPromptTemplate ? (
						<SkillBlockPart
							label="提示词"
							name={historyPromptTemplate.name}
							location=""
							content={item.text.trim()}
							sessionId={sessionId}
							stateKey={`${item.id}:invocation`}
						/>
					) : item.text && !(item.type === "assistant" && isToolPlaceholderText(item.text)) ? (
						<MessageContent
							text={item.text}
							onOpenFile={onOpenFile}
							onResolveFile={onResolveFile}
							sessionId={sessionId}
							disclosureScope={`${item.id}:system`}
						/>
					) : null}
					{item.type === "user" && item.delivery ? (
						<small className="message-delivery">
							{item.delivery === "steer" ? "已追加到当前运行" : "已排队等待"}
						</small>
					) : null}
				</div>
				{showMessageActions && (item.text || forkEntryId) ? (
					<div className="message-actions">
						{item.type === "assistant" && forkEntryId ? (
							<button
								className="message-action message-fork"
								type="button"
								aria-label="从这一轮 Fork"
								title="从这一轮 Fork"
								disabled={forkPending}
								onClick={() => onFork?.(forkEntryId)}
							>
								<AppIcon name="branch" size={14} />
								<span>{forkPending ? "Fork 中…" : "Fork"}</span>
							</button>
						) : null}
						{copyText ? (
							<button
								className="message-action message-copy"
								type="button"
								aria-label="复制消息"
								title={copied ? "已复制" : "复制消息"}
								onClick={() => void copyMessage()}
							>
								<AppIcon name="copy" size={14} />
								<span>{copied ? "已复制" : "复制"}</span>
							</button>
						) : null}
					</div>
				) : null}
			</div>
			{previewImage
				? createPortal(
						<ModalShell
							title={previewImage.name}
							onClose={() => setImagePreviewIndex(null)}
							width="xl"
							className="message-image-preview-modal"
							footer={
								<div className="message-image-preview-footer">
									<button
										type="button"
										className="secondary-button message-image-copy-button"
										onClick={() => void copyImage(previewImage)}
									>
										<AppIcon name="copy" size={14} />
										{copiedImageId === previewImage.id ? "图片已复制" : "复制图片"}
									</button>
									{onEditImage ? (
										<button
											type="button"
											className="primary-button"
											onClick={() => {
												onEditImage(previewImage);
												setImagePreviewIndex(null);
											}}
										>
											<AppIcon name="edit" size={14} />
											编辑并附加到输入框
										</button>
									) : null}
									{messageImages.length > 1 ? (
										<div className="message-image-preview-navigation">
											<button
												type="button"
												disabled={imagePreviewIndex === 0}
												onClick={() => setImagePreviewIndex((current) => Math.max(0, (current ?? 0) - 1))}
											>
												上一张
											</button>
											<span>
												{(imagePreviewIndex ?? 0) + 1} / {messageImages.length}
											</span>
											<button
												type="button"
												disabled={imagePreviewIndex === messageImages.length - 1}
												onClick={() =>
													setImagePreviewIndex((current) =>
														Math.min(messageImages.length - 1, (current ?? 0) + 1),
													)
												}
											>
												下一张
											</button>
										</div>
									) : null}
								</div>
							}
						>
							<div className="message-image-preview">
								<img
									src={cachedImageUrl(previewImage)}
									alt={previewImage.name}
									decoding="async"
									onError={handleCachedImageError(previewImage)}
								/>
							</div>
						</ModalShell>,
						document.body,
					)
				: null}
		</div>
	);
});

const TranscriptEventRow = memo(function TranscriptEventRow({
	item,
}: {
	item: Extract<TranscriptItem, { type: "compaction" | "context_edit" | "model_change" | "thinking_level_change" }>;
}) {
	const icon: AppIconName =
		item.type === "compaction"
			? "compaction"
			: item.type === "context_edit"
				? "edit"
				: item.type === "model_change"
					? "model"
					: "thinking";
	return (
		<div className={`transcript-event-row transcript-event-${item.type}`} data-event-icon={icon}>
			<div className="transcript-event-rail" aria-hidden="true">
				<AppIcon name={icon} size={13} className="transcript-event-icon" />
			</div>
			<div className="transcript-event-body">
				<div className="transcript-event-title">{item.text}</div>
				{item.type === "compaction" && item.summary ? (
					<details className="transcript-event-disclosure">
						<summary>查看压缩摘要</summary>
						<pre>{item.summary}</pre>
					</details>
				) : null}
				{item.type === "context_edit" && item.replacement ? (
					<details className="transcript-event-disclosure">
						<summary>查看替换内容</summary>
						<pre>{item.replacement}</pre>
					</details>
				) : null}
				{item.type === "model_change" && item.modelProvider ? (
					<span className="transcript-event-meta">{item.modelProvider}</span>
				) : null}
				{item.type === "thinking_level_change" ? (
					<span className="transcript-event-meta">{thinkingLevelLabel(item.thinkingLevel)}</span>
				) : null}
			</div>
		</div>
	);
});

function transcriptBlockOptions(finalAssistantIds: ReadonlySet<string>): TranscriptBlockOptions<TranscriptItem> {
	const isProcessAssistant = (item: TranscriptItem): boolean =>
		item.type === "assistant" &&
		!finalAssistantIds.has(item.id) &&
		item.status !== "error" &&
		item.status !== "aborted";
	return {
		isProcessEntry: (item) => item.type === "tool" || isProcessAssistant(item),
		isBoundaryItem: (item) =>
			item.type === "user" ||
			item.type === "system" ||
			item.type === "compaction" ||
			item.type === "context_edit" ||
			item.type === "model_change" ||
			item.type === "thinking_level_change" ||
			(item.type === "assistant" && !isProcessAssistant(item)),
		isProcessError: (item) => item.type === "tool" && item.isError,
		timing: (item): TranscriptEntryTiming => {
			if (item.type === "tool") {
				return {
					...(item.startedAt !== undefined
						? { startedAt: item.startedAt }
						: item.completedAt !== undefined
							? { startedAt: item.completedAt }
							: {}),
					...(item.completedAt !== undefined ? { endedAt: item.completedAt } : {}),
				};
			}
			if (item.type === "assistant" && item.createdAt) {
				const startedAt = Date.parse(item.createdAt);
				if (!Number.isFinite(startedAt)) return {};
				const duration = item.streamStats?.elapsedMs;
				return {
					startedAt,
					...(item.completedAt !== undefined
						? { endedAt: item.completedAt }
						: typeof duration === "number" && Number.isFinite(duration) && duration > 0
							? { endedAt: startedAt + duration }
							: {}),
				};
			}
			return {};
		},
	};
}

function processDetailDisclosureKeys(block: TranscriptBlockProcess<TranscriptItem>): string[] {
	const keys = new Set<string>();
	for (const entry of block.entries) {
		const item = entry.item;
		if (item.type === "tool") {
			keys.add(`${item.id}:tool`);
			continue;
		}
		if (item.type !== "assistant") continue;
		for (const part of item.parts ?? []) {
			if (part.type === "thinking") keys.add(`${item.id}:thinking:${part.key}`);
		}
		if (item.thinking) keys.add(`${item.id}:thinking-fallback`);
	}
	return [...keys];
}

function InlineStatus({ activity }: { activity?: AgentActivity }) {
	const label = activity?.label ?? "Pi 正在运行";
	const kind = activity?.kind ?? "working";
	return (
		<div className="inline-status">
			<output className={`agent-activity activity-${kind}`} aria-live="polite">
				<ActivitySpark />
				<span className="activity-label">{label}</span>
				{activity && activity.queued > 0 ? <small>{activity.queued} 条排队</small> : null}
			</output>
		</div>
	);
}

function InlineProcessGroup({
	sessionId,
	block,
	active,
	forceOpen,
	activity,
	renderEntry,
}: {
	sessionId: string;
	block: TranscriptBlockProcess<TranscriptItem>;
	active: boolean;
	forceOpen: boolean;
	activity?: AgentActivity;
	renderEntry(entry: TurnEntry<TranscriptItem>): ReactNode;
}) {
	const disclosureKey = `process:${block.id}`;
	const detailHoldKey = `${disclosureKey}:detail-open`;
	const [manual, setManual] = useState<boolean | undefined>(() => readTranscriptDisclosure(sessionId, disclosureKey));
	const [detailHoldOpen, setDetailHoldOpen] = useState(
		() => readTranscriptDisclosure(sessionId, detailHoldKey) === true,
	);
	const [expandedDetails, setExpandedDetails] = useState<Map<string, boolean>>(
		() =>
			new Map(
				processDetailDisclosureKeys(block)
					.filter((key) => readTranscriptDisclosure(sessionId, key) === true)
					.map((key) => [key, true]),
			),
	);
	useEffect(() => {
		setManual(readTranscriptDisclosure(sessionId, disclosureKey));
	}, [disclosureKey, sessionId]);
	const reportExpanded = useCallback((key: string, expanded: boolean, persistParentOpen = false): void => {
		setExpandedDetails((current) => {
			if (!expanded) {
				if (!current.has(key)) return current;
				const next = new Map(current);
				next.delete(key);
				return next;
			}
			if (current.get(key) === persistParentOpen) return current;
			const next = new Map(current);
			next.set(key, persistParentOpen);
			return next;
		});
	}, []);
	const processDetailView = useMemo(() => ({ reportExpanded }), [reportExpanded]);
	const disclosureDecision = resolveProcessDisclosure({
		manualCollapsed: manual,
		active,
		errorCount: block.errorCount,
		detailHoldOpen,
		expandedDetails,
	});
	useEffect(() => {
		if (disclosureDecision.detailHoldAction === "open" && !detailHoldOpen) {
			writeTranscriptDisclosure(sessionId, detailHoldKey, true);
			setDetailHoldOpen(true);
		} else if (disclosureDecision.detailHoldAction === "closed" && detailHoldOpen) {
			writeTranscriptDisclosure(sessionId, detailHoldKey, false);
			setDetailHoldOpen(false);
		}
	}, [detailHoldKey, detailHoldOpen, disclosureDecision.detailHoldAction, sessionId]);
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!active) return;
		setNow(Date.now());
		const timer = window.setInterval(() => setNow(Date.now()), 1000);
		return () => window.clearInterval(timer);
	}, [active]);
	const sessionOverride = useToolOutputExpandedOverride(sessionId);
	const collapsed = forceOpen
		? false
		: manual !== undefined
			? manual
			: sessionOverride !== undefined
				? !sessionOverride
				: disclosureDecision.collapsed;
	// Ctrl+O 清掉全部人工状态并切换全局覆盖时，父组的人工收起/详情保持也要跟着重新读存储，
	// 否则旧的 manual 会一直盖住全局覆盖，表现为「按了 Ctrl+O 没反应」；子卡展开记录也要清，
	// 否则旧记录会把刚被清掉的 detailHold 又写回去。挂载时不能清：那是重启后恢复详情的依据。
	const previousSessionOverrideRef = useRef(sessionOverride);
	useEffect(() => {
		if (previousSessionOverrideRef.current === sessionOverride) return;
		previousSessionOverrideRef.current = sessionOverride;
		setManual(readTranscriptDisclosure(sessionId, disclosureKey));
		setDetailHoldOpen(readTranscriptDisclosure(sessionId, detailHoldKey) === true);
		setExpandedDetails(new Map());
	}, [sessionOverride, disclosureKey, detailHoldKey, sessionId]);
	useEffect(() => {
		if (!collapsed) return;
		if (sessionOverride !== undefined) return;
		const keys = new Set([...processDetailDisclosureKeys(block), ...expandedDetails.keys()]);
		for (const key of keys) writeTranscriptDisclosure(sessionId, key, false);
		for (const entry of block.entries) clearTranscriptDisclosurePrefix(sessionId, `${entry.item.id}:`);
		if (detailHoldOpen) {
			writeTranscriptDisclosure(sessionId, detailHoldKey, false);
			setDetailHoldOpen(false);
		}
		if (expandedDetails.size > 0) setExpandedDetails(new Map());
	}, [block, collapsed, detailHoldKey, detailHoldOpen, expandedDetails, sessionId, sessionOverride]);
	const startedAt = block.startedAt;
	const recordedEnd = block.endedAt;
	const elapsedMs = processGroupElapsedMs(active, now, startedAt, recordedEnd);
	const lastItem = block.entries.at(-1)?.item;
	const thinkingNow = active && lastItem?.type === "assistant" && lastItem.status === "streaming";
	const tools = block.entries.flatMap((entry) => (entry.item.type === "tool" ? [entry.item] : []));
	const runningTool = [...tools].reverse().find((tool) => tool.status === "running");
	const completedLabel = completedToolActivitySummary(tools.map((tool) => tool.name));
	const label = active
		? runningTool
			? activeToolActivityLabel(runningTool.name, runningTool.args)
			: completedLabel || activity?.label || (thinkingNow ? "正在思考" : "正在处理")
		: completedLabel || "思考过程";
	const toolCount = tools.length;
	const thinkingCount = block.entries.filter((entry) => entry.item.type === "assistant").length;
	return (
		<div
			className={`process-activity-group grouped${collapsed ? "" : " open"}${active ? " active" : ""}`}
			data-process-block-id={block.id}
		>
			<button
				type="button"
				className="tool-activity-header"
				aria-expanded={!collapsed}
				onClick={() => {
					const next = !collapsed;
					writeTranscriptDisclosure(sessionId, disclosureKey, next);
					setManual(next);
				}}
			>
				<span className="tool-activity-icon" aria-hidden="true">
					<PiMark className="pi-inline-mark" />
				</span>
				<span className={`tool-activity-label${active ? " running" : ""}`}>{label}</span>
				{active ? <ActivitySpark className="activity-spark-compact" /> : null}
				{elapsedMs !== null && Math.round(elapsedMs / 1000) > 0 ? (
					<>
						<span className="turn-sep" aria-hidden="true">
							·
						</span>
						<span className="tool-activity-count">{formatTurnElapsed(elapsedMs)}</span>
					</>
				) : null}
				{toolCount > 0 ? (
					<>
						<span className="turn-sep" aria-hidden="true">
							·
						</span>
						<span className="tool-activity-count">{toolCount} 个工具</span>
					</>
				) : null}
				{thinkingCount > 0 ? (
					<>
						<span className="turn-sep" aria-hidden="true">
							·
						</span>
						<span className="tool-activity-count">{thinkingCount} 段思考</span>
					</>
				) : null}
				{block.errorCount > 0 ? (
					<>
						<span className="turn-sep" aria-hidden="true">
							·
						</span>
						<span className="tool-activity-count">{block.errorCount} 个错误</span>
					</>
				) : null}
				<span className="tool-activity-caret" aria-hidden="true">
					<AppIcon name="caret" size={12} />
				</span>
			</button>
			{collapsed ? null : (
				<ProcessDetailViewContext.Provider value={processDetailView}>
					<div className="process-activity-body">{block.entries.map(renderEntry)}</div>
				</ProcessDetailViewContext.Provider>
			)}
		</div>
	);
}

const TranscriptTurns = memo(function TranscriptTurns({
	sessionId,
	items,
	assistantModel,
	modelLabels,
	activity,
	running,
	forkEntryIds,
	forkingEntryId,
	onFork,
	onOpenFile,
	onResolveFile,
	onEditImage,
	searchQuery,
	activeSearchItemId,
	invocationCommands,
	thinkingDisplayMode,
	hideThinkingBlock,
	smoothStreaming,
}: {
	sessionId: string;
	items: TranscriptItem[];
	assistantModel?: string;
	modelLabels?: Map<string, string>;
	activity?: AgentActivity;
	running: boolean;
	forkEntryIds: Map<string, string>;
	forkingEntryId: string | null;
	onFork(entryId: string): void;
	onOpenFile?(path: string): void;
	onResolveFile?(path: string): Promise<boolean>;
	onEditImage?(image: AgentImageAttachment): void;
	searchQuery?: string;
	activeSearchItemId?: string | null;
	invocationCommands: AgentCommandOption[];
	thinkingDisplayMode: ThinkingDisplayMode;
	hideThinkingBlock: boolean;
	smoothStreaming: boolean;
}) {
	const finalAssistantIds = useMemo(() => findFinalAssistantIds(items), [items]);
	const blocks = useMemo(
		() => buildInlineTranscriptBlocks(items, transcriptBlockOptions(finalAssistantIds)),
		[finalAssistantIds, items],
	);
	const turnRows = useMemo(() => buildTranscriptTurnRows(items), [items]);
	const footerTurnByIndex = new Map(
		turnRows.map((row) => [findTranscriptTurnFooterIndex(row.turn, finalAssistantIds), row.turn]),
	);
	let latestTurnStartIndex = 0;
	for (let index = items.length - 1; index >= 0; index -= 1) {
		if (items[index]?.type === "user") {
			latestTurnStartIndex = index;
			break;
		}
	}
	const keepsActivityWithLatestTurn = activity?.kind !== "compaction";
	let latestAssistantId: string | undefined;
	for (let index = items.length - 1; index >= 0; index -= 1) {
		const item = items[index];
		if (item?.type === "assistant") {
			latestAssistantId = item.id;
			break;
		}
	}
	const modelLabelFor = (item: TranscriptItem | undefined): string | undefined => {
		if (item?.type !== "assistant") return assistantModel;
		return item.modelId
			? (modelLabels?.get(`${item.modelProvider ?? ""}/${item.modelId}`) ?? item.modelId)
			: assistantModel;
	};
	const responseModelLabelFor = (item: TranscriptItem | undefined): string | undefined => {
		if (item?.type !== "assistant" || !item.responseModel) return undefined;
		return modelLabels?.get(`${item.modelProvider ?? ""}/${item.responseModel}`) ?? item.responseModel;
	};
	const renderFooter = (turn: TranscriptTurn<TranscriptItem> | undefined) => {
		if (!turn) return null;
		if (!shouldShowTurnUsageFooter(running, turn === turnRows.at(-1)?.turn)) return null;
		const usageItems = turn.entries
			.map((entry) => entry.item)
			.filter(
				(item): item is Extract<TranscriptItem, { type: "assistant" | "tool" }> =>
					item.type === "assistant" || item.type === "tool",
			);
		const assistantItems = usageItems.filter(
			(item): item is Extract<TranscriptItem, { type: "assistant" }> => item.type === "assistant",
		);
		const lastAssistant = assistantItems.at(-1);
		const statsItem = lastAssistant?.id === latestAssistantId ? lastAssistant : undefined;
		const requestedModel = modelLabelFor(lastAssistant ?? assistantItems.at(-1));
		const responseModel = responseModelLabelFor(lastAssistant ?? assistantItems.at(-1));
		return (
			<TurnUsageFooter
				items={usageItems}
				assistantModel={assistantModelRouteLabel(requestedModel, responseModel)}
				statsItem={statsItem}
			/>
		);
	};
	const renderEntry = (entry: TurnEntry<TranscriptItem>, showActions: boolean) => {
		const item = entry.item;
		const searchMatch = Boolean(searchQuery?.trim()) && transcriptItemMatches(item, searchQuery ?? "");
		return (
			<div
				className={`transcript-entry entry-${item.type}${searchMatch ? " is-search-match" : ""}${item.id === activeSearchItemId ? " is-search-active" : ""}`}
				data-transcript-index={entry.index}
				{...(item.type === "user" ? { "data-minimap-id": item.id } : {})}
				data-transcript-entry-id={item.id}
				key={item.id}
			>
				{item.type === "tool" ? (
					<ToolCallCard sessionId={sessionId} item={item} revealSearchMatch={item.id === activeSearchItemId} />
				) : item.type === "compaction" ||
					item.type === "context_edit" ||
					item.type === "model_change" ||
					item.type === "thinking_level_change" ? (
					<TranscriptEventRow item={item} />
				) : (
					<TranscriptMessage
						sessionId={sessionId}
						invocationCommands={invocationCommands}
						item={item}
						showMessageActions={
							item.type === "user" ||
							(showActions &&
								item.type === "assistant" &&
								item.status !== "streaming" &&
								finalAssistantIds.has(item.id))
						}
						forkEntryId={item.type === "assistant" ? forkEntryIds.get(item.id) : undefined}
						forkPending={forkEntryIds.get(item.id) === forkingEntryId}
						onFork={onFork}
						onOpenFile={onOpenFile}
						onResolveFile={onResolveFile}
						onEditImage={onEditImage}
						thinkingDisplayMode={thinkingDisplayMode}
						hideThinkingBlock={hideThinkingBlock}
						smoothStreaming={smoothStreaming}
					/>
				)}
			</div>
		);
	};
	const activeBlockId = keepsActivityWithLatestTurn
		? findActiveTranscriptProcessBlockId(blocks, latestTurnStartIndex, running)
		: null;
	const inlineActivity = activity && activity.kind !== "working" && activity.kind !== "tool" ? activity : undefined;
	// 首字到达前的空档（还没有 thinking 正文、工具或最终回答内容）：回复本该出现的位置放一行轻量状态，
	// 与 Codex 的「正在思考」一致；一旦有过程块或正文，状态改由过程组头承担，这里不再重复显示。
	const waitingForFirstOutput = Boolean(
		running &&
			activity?.kind === "working" &&
			!blocks.some(
				(block) => block.kind === "process" && block.entries.some((entry) => entry.index >= latestTurnStartIndex),
			) &&
			!(turnRows.at(-1)?.turn.entries ?? []).some((entry) => {
				const item = entry.item;
				return (
					item.type === "assistant" &&
					Boolean(item.text.trim() || item.thinking?.trim() || (item.parts?.length ?? 0) > 0)
				);
			}),
	);

	const hasActiveFinalAssistant = Boolean(
		keepsActivityWithLatestTurn &&
			running &&
			turnRows
				.at(-1)
				?.turn.entries.some(
					(entry) =>
						entry.item.type === "assistant" &&
						finalAssistantIds.has(entry.item.id) &&
						entry.index >= latestTurnStartIndex,
				),
	);
	return (
		<>
			{blocks.map((block) => {
				if (block.kind === "entry") {
					const turn = footerTurnByIndex.get(block.entry.index);
					const activeFinalAssistant =
						keepsActivityWithLatestTurn &&
						running &&
						block.entry.index >= latestTurnStartIndex &&
						block.entry.item.type === "assistant" &&
						finalAssistantIds.has(block.entry.item.id);
					return (
						<div className={`transcript-row row-${block.entry.item.type}`} key={block.id}>
							{activeFinalAssistant && inlineActivity ? <InlineStatus activity={inlineActivity} /> : null}
							{renderEntry(block.entry, block.entry.item.type === "assistant")}
							{renderFooter(turn)}
						</div>
					);
				}
				const endIndex = block.entries.at(-1)?.index ?? 0;
				const turn = footerTurnByIndex.get(endIndex);
				const active = running && block.id === activeBlockId;
				const forceOpen =
					Boolean(searchQuery?.trim()) &&
					block.entries.some((entry) => transcriptItemMatches(entry.item, searchQuery ?? ""));
				return (
					<div className="transcript-row row-process" key={block.id}>
						<InlineProcessGroup
							sessionId={sessionId}
							block={block}
							active={active}
							forceOpen={forceOpen}
							activity={active ? activity : undefined}
							renderEntry={(entry) => renderEntry(entry, false)}
						/>
						{renderFooter(turn)}
					</div>
				);
			})}
			{running && activeBlockId === null && !hasActiveFinalAssistant && inlineActivity ? (
				<InlineStatus activity={inlineActivity} />
			) : null}
			{waitingForFirstOutput ? (
				<InlineStatus
					activity={{
						kind: "working",
						queued: activity?.queued ?? 0,
						label: activity && activity.queued > 0 ? activity.label : "正在思考",
					}}
				/>
			) : null}
		</>
	);
});

function clientErrorMessage(caught: unknown, fallback: string): string {
	let message = caught instanceof Error ? caught.message : typeof caught === "string" ? caught : fallback;
	message = message.replace(/^Error invoking remote method '[^']+': Error:\s*/i, "");
	if (/Agent is already processing/i.test(message)) {
		return "Pi Agent 正在处理上一条消息。新消息会作为 steering 指令追加，请重试一次。";
	}
	if (/Timed out waiting for Pi RPC response/i.test(message)) {
		return `Pi RPC 响应超时：${message}`;
	}
	if (/Pi RPC process is not available|pipe.*closed|stdin/i.test(message)) {
		return "Pi Agent 连接已经断开，请重新打开当前 Agent 以恢复 Session。";
	}
	return message || fallback;
}

function IconButton({
	label,
	active,
	onClick,
	children,
	buttonRef,
	...buttonProps
}: {
	label: string;
	active?: boolean;
	onClick(): void;
	children: React.ReactNode;
	buttonRef?: Ref<HTMLButtonElement>;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children" | "onClick" | "title" | "type">) {
	return (
		<button
			{...buttonProps}
			ref={buttonRef}
			className={`icon-button${active ? " active" : ""}`}
			type="button"
			aria-label={label}
			title={label}
			aria-pressed={active === undefined ? undefined : active}
			onClick={onClick}
		>
			{children}
		</button>
	);
}

function formatTokenCount(value: number): string {
	return new Intl.NumberFormat(undefined, {
		notation: value >= 10_000 ? "compact" : "standard",
		maximumFractionDigits: value >= 10_000 ? 1 : 0,
	}).format(value);
}

function ContextGauge({ snapshot, onClick }: { snapshot?: AgentSessionSnapshot; onClick(): void }) {
	const usage = snapshot?.contextUsage;
	const percent =
		usage?.percent ?? (usage?.tokens === null || !usage ? null : (usage.tokens / usage.contextWindow) * 100);
	const level =
		percent !== null && percent >= 95
			? "critical"
			: percent !== null && percent >= 85
				? "high"
				: percent !== null && percent >= 70
					? "watch"
					: "normal";
	const label = usage
		? `${usage.tokens === null ? "—" : formatTokenCount(usage.tokens)} / ${formatTokenCount(usage.contextWindow)}`
		: "正在读取";
	const roundedPercent = percent === null ? null : Math.min(100, Math.max(0, percent));
	const percentLabel = roundedPercent === null ? "—" : String(Math.round(roundedPercent));
	const tooltip = usage
		? `上下文 ${label} · ${roundedPercent === null ? "等待下一次回复" : `已使用 ${Math.round(roundedPercent)}%`}`
		: "正在读取上下文容量";
	return (
		<button
			className={`context-gauge context-${level} ${usage ? "" : "context-unknown"}`}
			type="button"
			onClick={onClick}
			aria-label={`${tooltip}。点击查看 Session 统计`}
		>
			<span
				className="context-gauge-ring"
				style={{ background: `conic-gradient(var(--context-gauge-color) ${roundedPercent ?? 0}%, #d9ded9 0)` }}
				aria-hidden="true"
			/>
			<span className={`context-gauge-value${percentLabel.length > 2 ? " is-compact" : ""}`} aria-hidden="true">
				{percentLabel}
			</span>
			<span className="context-gauge-tooltip" role="tooltip">
				<strong>上下文容量</strong>
				<span>{label}</span>
				<small>{roundedPercent === null ? "等待下一次模型回复" : `已使用 ${Math.round(roundedPercent)}%`}</small>
			</span>
		</button>
	);
}

function transcriptScrollKey(agentId: string, sessionId: string): string {
	return `${agentId}:${sessionId}`;
}

/** 复制整段对话时只取用户与助手正文，跳过工具 / 系统条目。 */
function conversationPlainText(items: TranscriptItem[]): string {
	return items
		.flatMap((item) => {
			if (item.type === "user") return [`你：${item.text}`];
			if (item.type === "assistant" && item.text.trim()) return [`Pi：${item.text}`];
			return [];
		})
		.join("\n\n");
}

const demoMode = import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");

type SettingsSectionId =
	| "runtime"
	| "shell"
	| "tools"
	| "codemode"
	| "cache-warming"
	| "compaction"
	| "diagnostics"
	| "providers"
	| "llama"
	| "mcp"
	| "share"
	| "skills"
	| "prompts"
	| "packages"
	| "transcript";

const SETTINGS_NAV: { label: string; items: { id: SettingsSectionId; label: string; icon: AppIconName }[] }[] = [
	{
		label: "常规",
		items: [
			{ id: "runtime", label: "Pi 运行时", icon: "settings" },
			{ id: "shell", label: "Shell", icon: "terminal" },
			{ id: "tools", label: "工具", icon: "wrench" },
			{ id: "codemode", label: "Codemode", icon: "braces" },
			{ id: "cache-warming", label: "缓存预热", icon: "flame" },
			{ id: "compaction", label: "上下文压缩", icon: "compaction" },
			{ id: "diagnostics", label: "诊断", icon: "bug" },
		],
	},
	{
		label: "集成",
		items: [
			{ id: "providers", label: "Provider 与模型", icon: "globe" },
			{ id: "llama", label: "llama.cpp", icon: "server" },
			{ id: "mcp", label: "MCP 服务", icon: "plug" },
			{ id: "share", label: "分享", icon: "share" },
		],
	},
	{
		label: "Agent",
		items: [
			{ id: "skills", label: "Skills", icon: "puzzle" },
			{ id: "prompts", label: "Prompt 模板", icon: "template" },
			{ id: "packages", label: "Pi Packages", icon: "package" },
			{ id: "transcript", label: "消息页", icon: "messages" },
		],
	},
];

const demoSessionSnapshot: AgentSessionSnapshot = {
	sessionId: "demo-session",
	sessionName: "Pi Session",
	messageCount: 6,
	pendingMessageCount: 0,
	isStreaming: false,
	isCompacting: false,
	contextUsage: { tokens: 42500, contextWindow: 128000, percent: 33.2 },
	leafId: "assistant-3",
	nodes: [
		{
			entryId: "user-1",
			parentId: null,
			type: "message",
			role: "user",
			text: "按照交接文档实现登录功能，并给出关键修改。",
			timestamp: "2026-09-17T02:10:00.000Z",
			depth: 0,
			isLeaf: false,
			forkable: true,
		},
		{
			entryId: "assistant-1",
			parentId: "user-1",
			type: "message",
			role: "assistant",
			text: "我会先检查交接文档和现有认证代码。",
			timestamp: "2026-09-17T02:10:08.000Z",
			depth: 1,
			isLeaf: false,
			forkable: false,
		},
		{
			entryId: "user-2",
			parentId: "assistant-1",
			type: "message",
			role: "user",
			text: "先不要接第三方登录，只保留扩展接口。",
			timestamp: "2026-09-17T02:18:00.000Z",
			depth: 2,
			isLeaf: false,
			forkable: true,
		},
		{
			entryId: "assistant-2",
			parentId: "user-2",
			type: "message",
			role: "assistant",
			text: "已完成账号密码登录和扩展接口，并补充了基础测试。",
			timestamp: "2026-09-17T02:25:00.000Z",
			depth: 3,
			isLeaf: false,
			forkable: false,
		},
		{
			entryId: "user-3",
			parentId: "assistant-2",
			type: "message",
			role: "user",
			text: "修复 Review Agent 提出的会话过期边界问题。",
			timestamp: "2026-09-17T02:31:00.000Z",
			depth: 4,
			isLeaf: false,
			forkable: true,
		},
		{
			entryId: "assistant-3",
			parentId: "user-3",
			type: "message",
			role: "assistant",
			text: "边界问题已修复，OpenSpec 任务状态和验证结果已更新。",
			timestamp: "2026-09-17T02:38:00.000Z",
			depth: 5,
			isLeaf: true,
			forkable: false,
		},
	],
};

const demoSessionStats: AgentSessionStats = {
	sessionId: "demo-session",
	sessionFile: "C:\\Users\\demo\\.pi\\agent\\sessions\\demo-session.jsonl",
	userMessages: 3,
	assistantMessages: 4,
	toolCalls: 6,
	toolResults: 6,
	totalMessages: 7,
	tokens: {
		input: 42_500,
		output: 8_200,
		cacheRead: 18_400,
		cacheWrite: 3_100,
		total: 72_200,
	},
	cost: 0.184,
	contextUsage: { tokens: 42_500, contextWindow: 128_000, percent: 33.2 },
	cacheWarming: {
		mode: "streaming",
		decision: {
			warmCost: 0.0021,
			missCost: 0.034,
			continuationProbability: 1,
			expectedSavings: 0.0319,
			action: "warm",
			updatedAt: "2026-10-06T03:20:00.000Z",
		},
	},
};

const demoAgentCommands: AgentCommandOption[] = [
	{ name: "settings", command: "/settings", description: "Open settings menu", source: "builtin" },
	{
		name: "model",
		command: "/model",
		description: "Select model (opens selector UI)",
		argumentHint: "<provider/model>",
		source: "builtin",
	},
	{ name: "tree", command: "/tree", description: "Navigate session tree (switch branches)", source: "builtin" },
	{
		name: "thinking",
		command: "/thinking",
		description: "Set thinking level",
		argumentHint: "<level>",
		source: "builtin",
	},
	{ name: "export", command: "/export", description: "Export session", argumentHint: "[path]", source: "builtin" },
	{
		name: "share",
		command: "/share",
		description: "Share session using the configured destination",
		source: "builtin",
	},
	{ name: "debug", command: "/debug", description: "Export a local diagnostics package", source: "builtin" },
	{ name: "copy", command: "/copy", description: "Copy last agent message to clipboard", source: "builtin" },
	{ name: "llama", command: "/llama", description: "Manage llama.cpp router models", source: "builtin" },
	{
		name: "name",
		command: "/name",
		description: "Query or set the current session display name",
		argumentHint: "[name]",
		source: "builtin",
	},
	{ name: "session", command: "/session", description: "Show session info and stats", source: "builtin" },
	{ name: "fork", command: "/fork", description: "Create a new fork from a previous user message", source: "builtin" },
	{
		name: "clone",
		command: "/clone",
		description: "Duplicate the current session at the current position",
		source: "builtin",
	},
	{ name: "new", command: "/new", description: "Start a new session", source: "builtin" },
	{ name: "compact", command: "/compact", description: "Manually compact the session context", source: "builtin" },
	{
		name: "reload",
		command: "/reload",
		description: "Reload extensions, skills, prompts and context",
		source: "builtin",
	},
	{
		name: "skill:grill",
		command: "/skill:grill",
		description: "Clarify requirements with focused questions",
		source: "skill",
	},
];

const demoModelSelection: AgentModelSelection = {
	model: { provider: "openai", id: "gpt-5.5", name: "GPT-5.5", reasoning: true },
	thinkingLevel: "medium",
	availableThinkingLevels: ["off", "low", "medium", "high", "xhigh"],
	enabledModelIds: ["openai/gpt-5.5", "anthropic/claude-sonnet-4-6"],
	availableModels: [
		{ provider: "openai", id: "gpt-5.5", name: "GPT-5.5", reasoning: true },
		{ provider: "openai", id: "gpt-5.4-mini", name: "GPT-5.4 Mini", reasoning: true },
		{ provider: "anthropic", id: "claude-sonnet-4-6", name: "Claude Sonnet 4.6", reasoning: true },
		{ provider: "custom-team", id: "deepseek-v3", name: "DeepSeek V3", reasoning: false },
	],
};

/**
 * 一个常驻会话面板。DOM 归它自己所有，切换 Agent 只是显隐其它面板，
 * 不会把这个滚动容器重指到别的会话数据，所以滚动位置天然保留。
 * 这是参考项目 PI-Desktop `SessionPane` 的做法。
 */
const EMPTY_TRANSCRIPT_ITEMS: TranscriptItem[] = [];
const EMPTY_AGENT_COMMANDS: AgentCommandOption[] = [];

const TranscriptPane = memo(function TranscriptPane({
	agentId,
	items: rawItems,
	activity,
	assistantModel,
	availableModels,
	running,
	visible,
	resetKey,
	sessionSnapshot,
	forkingEntryId,
	onFork,
	onOpenFile,
	onResolveFile,
	onEditImage,
	initialOffset,
	onScrollPosition,
	onElement,
	onShowJumpChange,
	onController,
	searchOpen,
	searchQuery,
	onSearchQueryChange,
	onSearchClose,
	invocationCommands,
	thinkingDisplayMode,
	hideThinkingBlock,
	smoothStreaming,
}: {
	agentId: string;
	items: TranscriptItem[];
	activity?: AgentActivity;
	assistantModel?: string;
	availableModels?: AgentModelSelection["availableModels"];
	running: boolean;
	visible: boolean;
	/** 会话切换时变化，用于把滚动重置为贴底。 */
	resetKey: string;
	sessionSnapshot?: AgentSessionSnapshot;
	forkingEntryId: string | null;
	onFork(entryId: string): void;
	onOpenFile?(path: string): void;
	onResolveFile?(path: string): Promise<boolean>;
	onEditImage?(image: AgentImageAttachment): void;
	initialOffset: number | null;
	onScrollPosition(offset: number, pinnedToBottom: boolean): void;
	onElement(agentId: string, element: HTMLDivElement | null): void;
	onShowJumpChange(showJump: boolean): void;
	onController(
		controller: {
			runJump: (position: () => void) => void;
			jumpToLatest: () => void;
			jumpToEntry: (entryId: string) => void;
		} | null,
	): void;
	searchOpen: boolean;
	searchQuery: string;
	onSearchQueryChange(query: string): void;
	onSearchClose(): void;
	invocationCommands: AgentCommandOption[];
	thinkingDisplayMode: ThinkingDisplayMode;
	hideThinkingBlock: boolean;
	smoothStreaming: boolean;
}) {
	// Derived from the raw (stable-identity) items array, so hidden panes do not
	// recompute these on every App render during streaming.
	const items = useMemo(() => hideLeadingSessionConfigurationEvents(rawItems), [rawItems]);
	const modelLabels = useMemo(() => buildModelLabels(availableModels), [availableModels]);
	const forkEntryIds = useMemo(() => buildTurnForkEntryMap(rawItems, sessionSnapshot), [rawItems, sessionSnapshot]);
	const windowLimitBySessionRef = useRef(new Map<string, number>());
	const windowSessionRef = useRef(resetKey);
	const [renderLimit, setRenderLimit] = useState(TRANSCRIPT_RENDER_PAGE_SIZE);
	const activeRenderLimit =
		windowSessionRef.current === resetKey
			? renderLimit
			: (windowLimitBySessionRef.current.get(resetKey) ?? TRANSCRIPT_RENDER_PAGE_SIZE);
	const renderStart = useMemo(() => transcriptRenderStart(items, activeRenderLimit), [activeRenderLimit, items]);
	const renderedItems = useMemo(() => items.slice(renderStart), [items, renderStart]);

	useEffect(() => {
		if (windowSessionRef.current === resetKey) return;
		windowSessionRef.current = resetKey;
		setRenderLimit(windowLimitBySessionRef.current.get(resetKey) ?? TRANSCRIPT_RENDER_PAGE_SIZE);
	}, [resetKey]);

	const updateRenderLimit = useCallback(
		(nextLimit: number): void => {
			const clamped = Math.min(items.length, Math.max(TRANSCRIPT_RENDER_PAGE_SIZE, nextLimit));
			windowLimitBySessionRef.current.set(resetKey, clamped);
			setRenderLimit(clamped);
		},
		[items.length, resetKey],
	);

	const scroll = useTranscriptScroll({
		initialOffset,
		isRunning: running,
		contentLength: renderedItems.length,
		visible,
		resetKey,
		onScrollPosition,
	});
	useEffect(() => {
		onElement(agentId, scroll.scrollRef.current);
		return () => onElement(agentId, null);
	}, [agentId, onElement, scroll.scrollRef]);
	useEffect(() => {
		onShowJumpChange(scroll.showJump);
	}, [onShowJumpChange, scroll.showJump]);
	const revealEntry = useCallback(
		(entryId: string): void => {
			const entryIndex = items.findIndex((item) => item.id === entryId);
			if (entryIndex >= 0 && entryIndex < renderStart) updateRenderLimit(items.length - entryIndex);
			// 展开渲染窗口后目标节点要等 React 提交才出现，大会话可能晚于 5 帧；
			// 多等几帧（约 1.5 秒）再放弃，避免第一次点击像没反应。
			let attempts = 0;
			const attempt = (): void => {
				window.requestAnimationFrame(() => {
					const root = scroll.scrollRef.current;
					const target = root?.querySelector<HTMLElement>(`[data-transcript-entry-id="${CSS.escape(entryId)}"]`);
					if (!target || !root) {
						if (attempts < 90) {
							attempts += 1;
							attempt();
						}
						return;
					}
					scroll.runJump(() =>
						animateScrollElementTo(root, () => {
							const node = root.querySelector<HTMLElement>(
								`[data-transcript-entry-id="${CSS.escape(entryId)}"]`,
							);
							if (!node) return null;
							const offset =
								node.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
							return Math.max(0, offset - Math.min(24, root.clientHeight * 0.12));
						}),
					);
				});
			};
			attempt();
		},
		[items, renderStart, scroll.runJump, scroll.scrollRef, updateRenderLimit],
	);
	useEffect(() => {
		onController({ runJump: scroll.runJump, jumpToLatest: scroll.jumpToLatest, jumpToEntry: revealEntry });
		return () => onController(null);
	}, [onController, revealEntry, scroll.runJump, scroll.jumpToLatest]);

	const searchMatches = useMemo(
		() => (searchQuery.trim() ? findTranscriptSearchMatches(items, searchQuery) : []),
		[items, searchQuery],
	);
	const [searchIndex, setSearchIndex] = useState(0);
	const activeSearchItemId = searchMatches[searchIndex]?.itemId ?? null;
	const searchInputRef = useRef<HTMLInputElement | null>(null);
	useEffect(() => {
		void searchQuery;
		setSearchIndex(0);
	}, [searchQuery]);
	useEffect(() => {
		if (!searchOpen) return;
		const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
		return () => cancelAnimationFrame(frame);
	}, [searchOpen]);
	useEffect(() => {
		setSearchIndex((current) => Math.min(current, Math.max(0, searchMatches.length - 1)));
	}, [searchMatches.length]);
	useEffect(() => {
		// 活跃命中会切换到对应工具卡并触发展开，DOM 高亮范围需要随展开重新计算。
		void activeSearchItemId;
		const root = scroll.scrollRef.current;
		if (!root || typeof CSS === "undefined" || !CSS.highlights) return;
		CSS.highlights.delete("transcript-search");
		if (!visible || !searchOpen || !searchQuery.trim() || searchMatches.length === 0) return;
		const ranges = transcriptSearchRanges(root, searchQuery);
		if (ranges.length === 0 || typeof Highlight === "undefined") return;
		const highlight = new Highlight(...ranges);
		CSS.highlights.set("transcript-search", highlight);
		return () => {
			if (CSS.highlights?.get("transcript-search") === highlight) CSS.highlights.delete("transcript-search");
		};
	}, [activeSearchItemId, searchMatches, searchOpen, searchQuery, scroll.scrollRef, visible]);
	useEffect(() => {
		if (!searchOpen || !activeSearchItemId) return;
		const entryIndex = items.findIndex((item) => item.id === activeSearchItemId);
		if (entryIndex >= 0 && entryIndex < renderStart) {
			updateRenderLimit(items.length - entryIndex);
			return;
		}
		const root = scroll.scrollRef.current;
		const target = root?.querySelector<HTMLElement>(`[data-transcript-entry-id="${CSS.escape(activeSearchItemId)}"]`);
		if (!target) return;
		scroll.runJump(() => target.scrollIntoView({ block: "center", behavior: "auto" }));
	}, [activeSearchItemId, items, renderStart, scroll.runJump, scroll.scrollRef, searchOpen, updateRenderLimit]);

	return (
		<div
			className="transcript-pane"
			data-visible={visible ? "true" : "false"}
			aria-hidden={visible ? undefined : true}
			inert={visible ? undefined : true}
		>
			{searchOpen ? (
				<search className="transcript-search-bar">
					<AppIcon name="search" size={14} />
					<input
						ref={searchInputRef}
						value={searchQuery}
						onChange={(event) => onSearchQueryChange(event.target.value)}
						onKeyDown={(event) => {
							if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
							if (event.key === "Escape") {
								event.preventDefault();
								onSearchClose();
							} else if (event.key === "Enter") {
								event.preventDefault();
								if (searchMatches.length > 0) {
									setSearchIndex((current) =>
										event.shiftKey
											? (current - 1 + searchMatches.length) % searchMatches.length
											: (current + 1) % searchMatches.length,
									);
								}
							}
						}}
						placeholder="搜索当前会话"
						aria-label="搜索当前会话"
					/>
					<span className="transcript-search-count" aria-live="polite">
						{searchQuery.trim()
							? searchMatches.length > 0
								? `${searchIndex + 1}/${searchMatches.length}`
								: "无匹配"
							: ""}
					</span>
					<button
						type="button"
						className="transcript-search-step"
						disabled={searchMatches.length === 0}
						aria-label="上一个匹配"
						onClick={() =>
							setSearchIndex((current) =>
								searchMatches.length > 0 ? (current - 1 + searchMatches.length) % searchMatches.length : 0,
							)
						}
					>
						<AppIcon name="arrow-up" size={13} />
					</button>
					<button
						type="button"
						className="transcript-search-step"
						disabled={searchMatches.length === 0}
						aria-label="下一个匹配"
						onClick={() =>
							setSearchIndex((current) => (searchMatches.length > 0 ? (current + 1) % searchMatches.length : 0))
						}
					>
						<AppIcon name="arrow-up" size={13} className="transcript-search-next" />
					</button>
					<button type="button" className="transcript-search-close" aria-label="关闭搜索" onClick={onSearchClose}>
						<AppIcon name="close" size={13} />
					</button>
				</search>
			) : null}
			<div className="transcript" ref={scroll.scrollRef} onScroll={scroll.handleScroll}>
				<div className="transcript-content" ref={scroll.contentRef}>
					{items.length === 0 ? (
						<div className="transcript-placeholder compact" aria-hidden="true" />
					) : (
						<>
							{renderStart > 0 ? (
								<button
									className="transcript-load-earlier"
									type="button"
									onClick={() => {
										const root = scroll.scrollRef.current;
										const previousHeight = root?.scrollHeight ?? 0;
										const previousTop = root?.scrollTop ?? 0;
										updateRenderLimit(
											nextTranscriptVisibleLimit(items, activeRenderLimit, TRANSCRIPT_RENDER_PAGE_SIZE),
										);
										window.requestAnimationFrame(() => {
											if (root) root.scrollTop = previousTop + (root.scrollHeight - previousHeight);
										});
									}}
								>
									加载更早消息 · 还有 {renderStart} 条
								</button>
							) : null}
							<TranscriptTurns
								sessionId={resetKey}
								items={renderedItems}
								assistantModel={assistantModel}
								modelLabels={modelLabels}
								activity={activity}
								running={running}
								forkEntryIds={forkEntryIds}
								forkingEntryId={forkingEntryId}
								onFork={onFork}
								onOpenFile={onOpenFile}
								onResolveFile={onResolveFile}
								onEditImage={onEditImage}
								searchQuery={searchQuery}
								activeSearchItemId={activeSearchItemId}
								thinkingDisplayMode={thinkingDisplayMode}
								hideThinkingBlock={hideThinkingBlock}
								smoothStreaming={smoothStreaming}
								invocationCommands={invocationCommands}
							/>
						</>
					)}
				</div>
			</div>
		</div>
	);
});

function SessionSwitchLoading() {
	return (
		<output className="agent-session-loading" aria-label="正在切换 Session">
			<PiFlipLoader className="agent-session-loading-loader" />
		</output>
	);
}

export function App() {
	const [project, setProject] = useState<ProjectSummary | null>(demoMode ? demoProject : null);
	const [startupRestoring, setStartupRestoring] = useState(!demoMode);
	const [startupSplashVisible, setStartupSplashVisible] = useState(!demoMode);
	const [startupSplashLeaving, setStartupSplashLeaving] = useState(false);
	const startupStartedAtRef = useRef(performance.now());
	const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);
	const [piSessions, setPiSessions] = useState<PiSessionSummary[]>(demoMode ? demoPiSessions() : []);
	const [piSessionsByProject, setPiSessionsByProject] = useState<Record<string, PiSessionSummary[]>>(
		demoMode ? { [sessionPathKey(demoProject.rootPath)]: demoPiSessions() } : {},
	);
	const [selectedPiSessionId, setSelectedPiSessionId] = useState<string | null>(null);
	const selectedPiSessionIdRef = useRef<string | null>(null);
	const piSessionsRef = useRef<PiSessionSummary[]>(piSessions);
	selectedPiSessionIdRef.current = selectedPiSessionId;
	piSessionsRef.current = piSessions;
	const [piSessionRenameTarget, setPiSessionRenameTarget] = useState<PiSessionActionTarget | null>(null);
	const [piSessionDeleteTarget, setPiSessionDeleteTarget] = useState<PiSessionActionTarget | null>(null);
	const [piSessionBusy, setPiSessionBusy] = useState(false);
	const [piSessionSwitchingId, setPiSessionSwitchingId] = useState<string | null>(null);
	const piSessionSwitchLockRef = useRef<string | null>(null);
	const [selection, setSelection] = useState<Selection>(demoMode ? { type: "project" } : { type: "welcome" });
	const [expanded, setExpanded] = useState<Set<string>>(
		new Set(demoMode ? ["project:demo-project", "lane:requirements", "work-item:pi-session"] : []),
	);
	const [expandedSidebarProjectKeys, setExpandedSidebarProjectKeys] = useState<Set<string>>(
		loadStoredExpandedSidebarProjectKeys,
	);
	const knownSidebarProjectKeys = useRef(new Set(expandedSidebarProjectKeys));
	const [sessionNotice, setSessionNotice] = useState<string | null>(null);
	const [resetAgentDialog, setResetAgentDialog] = useState<ResetAgentDialogState | null>(null);
	const [shellRestartDialog, setShellRestartDialog] = useState(false);
	const [cacheWarmingSaving, setCacheWarmingSaving] = useState(false);
	const [agentActionsOpen, setAgentActionsOpen] = useState<string | null>(null);
	const [sessionPanel, setSessionPanel] = useState<SessionPanelState | null>(null);
	const [sessionPanelLoading, setSessionPanelLoading] = useState(false);
	const [sessionStatsDialog, setSessionStatsDialog] = useState<SessionStatsDialogState | null>(null);
	const [sessionStats, setSessionStats] = useState<AgentSessionStats | null>(null);
	const [sessionStatsLoading, setSessionStatsLoading] = useState(false);
	const [sessionShareDialog, setSessionShareDialog] = useState<SessionShareDialogState | null>(null);
	const [sessionShareBusy, setSessionShareBusy] = useState(false);
	const [piSessionCwdDialog, setPiSessionCwdDialog] = useState<PiSessionCwdDialogState | null>(null);
	const [piSessionCwdBusy, setPiSessionCwdBusy] = useState(false);
	const [forkingEntryId, setForkingEntryId] = useState<string | null>(null);
	const [authDialogMode, setAuthDialogMode] = useState<"login" | "logout" | null>(null);
	const [authProviders, setAuthProviders] = useState<AuthProviderSummary[]>([]);
	const [authProviderId, setAuthProviderId] = useState<string | null>(null);
	const [authMethod, setAuthMethod] = useState<AuthMethodType | null>(null);
	const [authRequestId, setAuthRequestId] = useState<string | null>(null);
	const [authPrompt, setAuthPrompt] = useState<AuthPromptRequest | null>(null);
	const [authPromptValue, setAuthPromptValue] = useState("");
	const [authMessage, setAuthMessage] = useState<string | null>(null);
	const [authError, setAuthError] = useState<string | null>(null);
	const [authBusy, setAuthBusy] = useState(false);
	const [providerSettingsRefreshToken, setProviderSettingsRefreshToken] = useState(0);
	const [writeLeaseDialog, setWriteLeaseDialog] = useState<ProjectWriteLeaseStatus | null>(null);
	const [busy, setBusy] = useState(false);
	const [searchOpen, setSearchOpen] = useState(false);
	const [searchQuery, setSearchQuery] = useState("");
	const [transcriptSearch, setTranscriptSearch] = useState<{ agentId: string; query: string } | null>(null);
	const [thinkingDisplayMode, setThinkingDisplayMode] = useState<ThinkingDisplayMode>(
		readTranscriptThinkingDisplayMode,
	);
	const [smoothStreaming, setSmoothStreaming] = useState(readTranscriptSmoothStreaming);
	const [error, setError] = useState<string | null>(null);
	const [extensionDialog, setExtensionDialog] = useState<ExtensionDialogState | null>(null);
	const [settingsStatus, setSettingsStatus] = useState<SettingsStatus | null>(null);
	const [projectTrustStatus, setProjectTrustStatus] = useState<ProjectTrustStatus | null>(null);
	const [projectTrustBusy, setProjectTrustBusy] = useState(false);
	const [projectTrustPromptOpen, setProjectTrustPromptOpen] = useState(false);
	const [piRuntimeStatus, setPiRuntimeStatus] = useState<PiRuntimeStatus | null>(null);
	const [settingsSection, setSettingsSection] = useState<SettingsSectionId>("runtime");

	// 启动时拉一次设置状态，让 hideThinkingBlock 等 Pi 设置在进设置页前就生效
	useEffect(() => {
		if (demoMode || !("codepiddy" in window)) return;
		let cancelled = false;
		void window.codepiddy
			.getSettingsStatus()
			.then((status) => {
				if (!cancelled) setSettingsStatus(status);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, []);

	useEffect(() => {
		const rootPath = project?.rootPath;
		if (!rootPath) return;
		const key = sidebarProjectKey(rootPath);
		if (knownSidebarProjectKeys.current.has(key)) return;
		knownSidebarProjectKeys.current.add(key);
		setExpandedSidebarProjectKeys((current) => new Set([...current, key]));
	}, [project?.rootPath]);

	useEffect(() => {
		try {
			window.localStorage.setItem(
				SIDEBAR_EXPANDED_PROJECTS_STORAGE_KEY,
				JSON.stringify([...expandedSidebarProjectKeys]),
			);
		} catch {}
	}, [expandedSidebarProjectKeys]);

	const settingsContentRef = useRef<HTMLDivElement | null>(null);
	const [shellPath, setShellPath] = useState("");
	const [shellCommandPrefix, setShellCommandPrefix] = useState("");
	const [shellCommandPrefixSaving, setShellCommandPrefixSaving] = useState(false);
	const [shellCommandPrefixError, setShellCommandPrefixError] = useState<string | null>(null);
	const [transcripts, setTranscripts] = useState<Record<string, TranscriptItem[]>>(
		demoMode
			? {
					"CODE-001": [
						{
							id: "demo-user",
							type: "user",
							text: "按照交接文档实现登录功能，并给出关键修改。",
							images: [
								{
									id: "demo-user-image",
									name: "界面截图.png",
									mimeType: "image/png",
									data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
								},
							],
							createdAt: "2026-09-17T09:30:00.000Z",
						},
						{
							id: "demo-thinking-only",
							type: "assistant",
							text: "",
							thinking: "先确认工作区面板的现有边界，再决定需要补哪些视图。",
							parts: [
								{
									type: "thinking",
									key: "thinking-0",
									text: "先确认工作区面板的现有边界，再决定需要补哪些视图。",
								},
							],
							status: "complete",
							createdAt: "2026-09-17T09:30:02.000Z",
							completedAt: Date.parse("2026-09-17T09:30:05.000Z"),
						},
						{
							id: "demo-assistant",
							type: "assistant",
							text: "我会先检查现有工作区面板实现，再补上文件差异和命令输出视图。",
							status: "complete",
							streamStats: { tokens: 82, estimated: false, elapsedMs: 3200 },
						},
						{
							id: "demo-tool-read-work-panel",
							type: "tool",
							name: "read",
							args: '{"filePath":"packages/codepiddy-desktop/src/renderer/components/WorkPanel.tsx"}',
							text: 'export const WorkPanel = memo(function WorkPanel({ projectRoot, toolItems }) {\n  const [fileState, setFileState] = useState<FileState | null>(null);\n  return <aside className="work-panel" aria-label="文件管理器" />;\n});',
							status: "completed",
							isError: false,
							durationMs: 2450,
						},
						{
							id: "demo-tool-codemode",
							type: "tool",
							name: "codemode",
							args: JSON.stringify({
								code: 'const files = await tools.find({ pattern: "**/*.ts" });\nconst target = files.split("\\n").find((file) => file.includes("WorkPanel"));\nreturn tools.read({ path: target });',
							}),
							text: "Tool calls made:\n- find (ok, 24ms)\n- read (ok, 11ms)\n\nexport const WorkPanel = memo(function WorkPanel({ projectRoot, toolItems }) { ... });",
							images: [
								{
									id: "demo-codemode-image",
									name: "生成图片 1",
									mimeType: "image/png",
									data: "iVBORw0KGgoAAAANSUhEUgAAAKAAAABkCAYAAAABtjuPAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAHPSURBVHhe7djBSSNhAIZhm7EmC9hCFizEi01YgA3Ywp4EQchhD+JhRJDsmoSo+zN515nnh+cyme/2kknm7PzHwwSVs90LcEoCJCVAUgIkJUBSAiQlQFICJCVAUgIkJUBSAiQlQFICJCVAUgIkJUBSAiQlQFICJCVAUgIkJUBSAiQlQFICJCVAUgIkJUBSAiQlQFICJCVAUgIkJUBSAiQlQFICJCVAUgIkJUBSAiS1mAAvbp6no+f+93RxYPdue7fZ+4x5rSfAt3N7dWQrwJNbXoAHI9pMt9sEn6fry69smdNKAnz1OF3fvzW4c8/HW+ayogD/fkw/TT8PXT+yZR6rCvD86kmA/xkBfnbLLFYV4PaenVcyn9kyjxUF+Oef8K+bxy9umcs6Atw+eve//T7cMqvlBXj0vP/tt7cV4MmtJMD9l88HtwI8ueUF+A8RjWwZI8DBLWMEOLhljAAHt4wR4OCWMQIc3DJGgINbxiwmQL4nAZISICkBkhIgKQGSEiApAZISICkBkhIgKQGSEiApAZISICkBkhIgKQGSEiApAZISICkBkhIgKQGSEiApAZISICkBkhIgKQGSEiApAZISICkBkhIgKQGSEiApAZISICkBkhIgKQGSEiCpF5CFrRpbY5yfFQAAAABJRU5ErkJggg==",
									path: "C:\\Users\\demo\\AppData\\Local\\Temp\\pi-codemode-image.png",
								},
							],
							details: {
								calls: [
									{
										id: "demo-codemode-find",
										name: "find",
										args: '{"pattern":"**/*.ts"}',
										status: "ok",
										durationMs: 24,
									},
									{
										id: "demo-codemode-read",
										name: "read",
										args: '{"path":"packages/codepiddy-desktop/src/renderer/components/WorkPanel.tsx"}',
										status: "ok",
										durationMs: 11,
									},
								],
								fullOutputPath: "C:\\Users\\demo\\AppData\\Local\\Temp\\pi-codemode-demo.txt",
							},
							status: "completed",
							isError: false,
						},
						{
							id: "demo-tool-edit-work-panel",
							type: "tool",
							name: "edit",
							args: '{"filePath":"packages/codepiddy-desktop/src/renderer/components/WorkPanel.tsx","oldText":"<strong>文件管理器</strong>","newText":"工作区视图"}',
							text: '@@ -1,6 +1,8 @@\n-<strong>文件管理器</strong>\n+<div className="work-panel-tabs">\n+  <button>文件</button>\n+  <button>更改</button>\n+  <button>运行</button>\n+</div>\n <div className="file-tree">',
							status: "completed",
							isError: false,
						},
						{
							id: "demo-tool-run-check",
							type: "tool",
							name: "bash",
							args: '{"command":"npm run check"}',
							text: "> biome check --write --error-on-warnings .\nChecked 664 files in 504ms. No fixes applied.\n> tsgo --noEmit\n> check:browser-smoke",
							details: { fullOutputError: "临时目录不可写，无法保存完整输出" },
							status: "completed",
							isError: false,
						},
						{
							id: "demo-assistant-final",
							type: "assistant",
							parts: [
								{
									type: "thinking",
									key: "thinking-0",
									text: "先确认文件面板的边界，再按文件、更改和运行三个视图整理结果。",
								},
								{
									type: "text",
									key: "text-1",
									text: "工作区面板已补齐文件、更改和运行视图。\n\n### 关键修改\n\n- 文件视图：目录树 + 全宽预览\n- 更改视图：按文件分组的 diff\n\n| 视图 | 状态 |\n| --- | --- |\n| 文件 | 完成 |\n| 更改 | 完成 |\n\n```ts\nconst entries = toolItems.map(projectToolToPanel).filter(Boolean);\n```\n\n行内代码 `WorkPanel.tsx` 与链接 [Pi 文档](https://example.com/pi)。\n\n绝对路径 `C:\\Projects\\CodePIddy\\docs\\absolute.md` 也应先转成项目相对路径；项目外路径 `D:\\Outside\\missing.md` 只显示为路径文本。\n\n行内公式 $E = mc^2$ 也应正常渲染。\n\n链接边界 https://example.com/boundary（说明）**免费素材**。\n\n另外像 `chunk-50EJBNHG.js` 这种来自其它目录的文件不在当前项目里；`小明.txt` 这种项目内唯一同名文件仍能定位。\n\n基础检查已经通过，工作区导航和 diff 展示已更新。",
								},
							],
							text: "工作区面板已补齐文件、更改和运行视图。\n\n### 关键修改\n\n- 文件视图：目录树 + 全宽预览\n- 更改视图：按文件分组的 diff\n\n| 视图 | 状态 |\n| --- | --- |\n| 文件 | 完成 |\n| 更改 | 完成 |\n\n```ts\nconst entries = toolItems.map(projectToolToPanel).filter(Boolean);\n```\n\n行内代码 `WorkPanel.tsx` 与链接 [Pi 文档](https://example.com/pi)。\n\n绝对路径 `C:\\Projects\\CodePIddy\\docs\\absolute.md` 也应先转成项目相对路径；项目外路径 `D:\\Outside\\missing.md` 只显示为路径文本。\n\n行内公式 $E = mc^2$ 也应正常渲染。\n\n链接边界 https://example.com/boundary（说明）**免费素材**。\n\n另外像 `chunk-50EJBNHG.js` 这种来自其它目录的文件不在当前项目里；`小明.txt` 这种项目内唯一同名文件仍能定位。\n\n基础检查已经通过，工作区导航和 diff 展示已更新。",
							status: "complete",
							streamStats: { tokens: 150, estimated: false, elapsedMs: 6000 },
							usage: {
								input: 1240,
								output: 150,
								cacheRead: 8600,
								cacheWrite: 0,
								reasoning: 64,
								total: 10054,
								cost: 0.0012,
								costSource: "provider",
							},
							thinkingLevel: "high",
							responseModel: "gpt-5.5-2026-11-01",
						},
						{
							id: "demo-model-change",
							type: "model_change",
							text: "切换模型 · openai/gpt-5.5",
							modelProvider: "openai",
							modelId: "gpt-5.5",
							createdAt: "2026-09-17T09:31:00.000Z",
						},
						{
							id: "demo-thinking-change",
							type: "thinking_level_change",
							text: "思考强度 · high",
							thinkingLevel: "high",
							createdAt: "2026-09-17T09:31:05.000Z",
						},
						{
							id: "demo-context-edit",
							type: "context_edit",
							text: "上下文条目已编辑 · history-user",
							targetId: "history-user",
							replacement: "替换后的上下文内容",
							createdAt: "2026-09-17T09:31:10.000Z",
						},
						{
							id: "demo-compaction",
							type: "compaction",
							text: "上下文已压缩 · 压缩前 12,480 tokens",
							summary: "前面的实现细节已汇总为登录流程、工作区面板和文件变更三个部分。",
							tokensBefore: 12480,
							createdAt: "2026-09-17T09:31:15.000Z",
						},
					],
				}
			: {},
	);
	const transcriptsRef = useRef(transcripts);
	useEffect(() => {
		transcriptsRef.current = transcripts;
	}, [transcripts]);
	const [drafts, setDrafts] = useState<Record<string, string>>({});
	const { recordSent, handleHistoryKeyDown } = useComposerHistory();
	// 右侧工作区面板启动时始终收起；宽度记忆仍然保留，只有可见性不跨会话恢复。
	const [workPanelVisible, setWorkPanelVisible] = useState(false);
	// 消息里的文件 chip 把「打开这个文件」的请求交给工作区面板；nonce 保证同一路径
	// 连点两次也能重新定位。
	const [workPanelFileRequest, setWorkPanelFileRequest] = useState<{ path: string; nonce: number } | null>(null);
	const openProjectRoot = project?.rootPath ?? null;
	const messageFileResolutionCache = useRef(new Map<string, Promise<{ target: string | null; matchCount: number }>>());
	const resolveMessageFile = useCallback(
		(path: string): Promise<{ target: string | null; matchCount: number }> => {
			const cacheKey = `${openProjectRoot ?? ""}\u0000${path}`;
			const cached = messageFileResolutionCache.current.get(cacheKey);
			if (cached) return cached;
			const result = (async () => {
				const absolute = isAbsoluteFilePath(path);
				const target = openProjectRoot ? toProjectRelativePath(path, openProjectRoot) : path;
				if (!openProjectRoot || !("codepiddy" in window)) return { target, matchCount: 0 };
				if (!target) {
					if (absolute) return { target: null, matchCount: 0 };
					const matches = await findProjectFileMatches(openProjectRoot, path);
					return { target: matches.length === 1 ? (matches[0] ?? null) : null, matchCount: matches.length };
				}
				if (await window.codepiddy.workspaceFileExists(openProjectRoot, target)) {
					return { target, matchCount: 0 };
				}
				if (absolute) return { target: null, matchCount: 0 };
				const matches = await findProjectFileMatches(openProjectRoot, path);
				return { target: matches.length === 1 ? (matches[0] ?? null) : null, matchCount: matches.length };
			})();
			messageFileResolutionCache.current.set(cacheKey, result);
			window.setTimeout(() => {
				if (messageFileResolutionCache.current.get(cacheKey) === result) {
					messageFileResolutionCache.current.delete(cacheKey);
				}
			}, 2000);
			return result;
		},
		[openProjectRoot],
	);
	const openFileInWorkPanel = useCallback(
		(path: string) => {
			void (async () => {
				// 消息里的文件名可能来自其它目录（例如构建产物的 basename）。开之前先在
				// 当前项目里规范化并 stat 一次：直接命中就用相对路径；否则按文件名找唯一同名项；
				// 都没有（或有歧义）就提示，别打开一个读不到的标签页。
				const { target, matchCount } = await resolveMessageFile(path);
				if (!target) {
					showSettingsToast(
						matchCount > 1 ? "匹配到多个同名文件" : "文件不在当前项目中",
						"error",
						matchCount > 1
							? { detail: `项目里有 ${matchCount} 个同名文件，无法确定打开哪一个。`, path }
							: { detail: "消息里引用的这个文件不在当前项目目录下，无法打开。", path },
					);
					return;
				}
				setWorkPanelVisible(true);
				setWorkPanelFileRequest({ path: target, nonce: Date.now() });
			})();
		},
		[resolveMessageFile],
	);
	const resolveMessageFileOpenable = useCallback(
		async (path: string): Promise<boolean> => Boolean((await resolveMessageFile(path)).target),
		[resolveMessageFile],
	);
	const clearWorkPanelFileRequest = useCallback(() => setWorkPanelFileRequest(null), []);
	const [sidebarWidth, setSidebarWidth] = useState(loadStoredSidebarWidth);
	const [sidebarVisible, setSidebarVisible] = useState(loadStoredSidebarVisible);
	useEffect(() => {
		try {
			window.localStorage.setItem("codepiddy.sidebar.visible", String(sidebarVisible));
		} catch {}
	}, [sidebarVisible]);
	const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
	const [agentActivities, setAgentActivities] = useState<Record<string, AgentActivity>>(
		demoMode ? { "CODE-001": { label: "Pi 正在处理", kind: "working", queued: 0 } } : {},
	);
	const [pendingExtensionUiRequests, setPendingExtensionUiRequests] = useState<
		Record<string, PendingExtensionUiRequest[]>
	>({});
	const [deferredExtensionUiAgentId, setDeferredExtensionUiAgentId] = useState<string | null>(null);
	const [toolRecoveryOffers, setToolRecoveryOffers] = useState<Record<string, ToolRecoveryOffer>>({});
	const [agentSessionSnapshots, setAgentSessionSnapshots] = useState<Record<string, AgentSessionSnapshot>>(
		demoMode ? { "CODE-001": demoSessionSnapshot } : {},
	);
	const [agentRuntimeDiagnostics, setAgentRuntimeDiagnostics] = useState<Record<string, AgentRuntimeDiagnostic[]>>({});
	// 用户手动关闭过的启动警告（按 agent + 来源 + 文案），切会话回来 refetch 时也不再复活；重连/切换模型成功时清掉
	const [dismissedRuntimeDiagnostics, setDismissedRuntimeDiagnostics] = useState<Record<string, string[]>>({});
	const [abortingAgents, setAbortingAgents] = useState<Record<string, boolean>>({});
	const [agentCommandsLoading, setAgentCommandsLoading] = useState<Record<string, boolean>>({});
	const [agentCommands, setAgentCommands] = useState<Record<string, AgentCommandOption[]>>(
		demoMode
			? {
					"CODE-001": demoAgentCommands,
					"RA-001": demoAgentCommands,
					"RA-002": demoAgentCommands,
					"FIX-001": demoAgentCommands,
				}
			: {},
	);
	const [modelSelections, setModelSelections] = useState<Record<string, AgentModelSelection>>(
		demoMode
			? {
					"CODE-001": demoModelSelection,
					"RA-001": demoModelSelection,
					"RA-002": demoModelSelection,
					"FIX-001": demoModelSelection,
				}
			: {},
	);
	const [imageAttachments, setImageAttachments] = useState<Record<string, AgentImageAttachment[]>>({});
	const [editingImageAttachment, setEditingImageAttachment] = useState<{
		agentId: string;
		image: AgentImageAttachment;
	} | null>(null);
	const [modelPickerAgentId, setModelPickerAgentId] = useState<string | null>(null);
	const [modelPickerBusy, setModelPickerBusy] = useState(false);
	const [modelSearch, setModelSearch] = useState("");
	const [modelPickerSelectedIndex, setModelPickerSelectedIndex] = useState(0);
	const [fileMatches, setFileMatches] = useState<string[]>([]);
	const activeAssistantIds = useRef(new Map<string, string>());
	const piSessionSwitchTargets = useRef(new Map<string, string>());
	const pendingToolFailures = useRef(new Map<string, ToolRecoveryOffer>());
	// 运行中发出的排队消息（steer/followUp），中止时未被 Pi 消费的要还原进输入框
	const queuedPromptRestore = useRef(new Map<string, Array<{ text: string; images: AgentImageAttachment[] }>>());
	const extensionUiResponsesInFlight = useRef(new Set<string>());
	const agentCommandLoads = useRef(new Map<string, Promise<AgentCommandOption[]>>());
	const activatedAgentKey = useRef<string | null>(null);
	const lastActiveAgentLocatorRef = useRef<AgentInstanceLocator | null>(null);
	const projectRef = useRef<ProjectSummary | null>(project);
	projectRef.current = project;
	const piSessionRefreshSequenceRef = useRef(0);
	const piSessionProjectLoads = useRef(new Map<string, Promise<PiSessionSummary[]>>());
	const imageInputRef = useRef<HTMLInputElement | null>(null);
	const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
	const modelSearchInputRef = useRef<HTMLInputElement | null>(null);
	const modelListRef = useRef<HTMLDivElement | null>(null);
	const modelPickerRef = useRef<HTMLDivElement | null>(null);
	const agentActionsMenuRef = useRef<HTMLDivElement | null>(null);
	const agentActionsTriggerRef = useRef<HTMLButtonElement | null>(null);
	const searchTriggerRef = useRef<HTMLButtonElement | null>(null);
	const modelPickerInitializedRef = useRef<string | null>(null);
	const modelPickerKeyboardScrollRef = useRef(false);
	const modelPickerSelectedIndexRef = useRef(0);
	const scrollPositions = useRef<Record<string, TranscriptScrollState | undefined>>({});
	const restoredProjectUiRoots = useRef(new Set<string>());
	const restoringProjectUiRoots = useRef(new Set<string>());
	const restoredAgentUiIds = useRef(new Set<string>());
	const restoringAgentUiIds = useRef(new Set<string>());
	const agentUiSaveTimers = useRef(new Map<string, number>());
	const showJumpByAgentRef = useRef<Record<string, boolean>>({});
	const unreadCountsRef = useRef<Record<string, number>>({});
	const paneElementsRef = useRef(new Map<string, HTMLDivElement>());
	const activeTranscriptRef = useRef<HTMLDivElement | null>(null);
	const sidebarResizeStartRef = useRef(sidebarWidth);
	const sidebarResizeLatestRef = useRef(sidebarWidth);
	const [retainedAgentIds, setRetainedAgentIds] = useState<string[]>([]);
	const retainedAgentIdsRef = useRef<string[]>([]);
	const lastHistorySignatureRef = useRef(new Map<string, string>());

	const selectedWorkItem = useMemo(() => {
		if (
			!project ||
			selection.type === "welcome" ||
			selection.type === "project" ||
			selection.type === "lane" ||
			selection.type === "settings"
		)
			return null;
		return (
			project.lanes
				.find((lane) => lane.kind === selection.lane)
				?.workItems.find((item) => item.id === selection.workItemId) ?? null
		);
	}, [project, selection]);

	const activeAgentId = useMemo(() => {
		if (!selectedWorkItem || selection.type !== "agent") return null;
		return selectedWorkItem.agentSlots.find((slot) => slot.role === selection.role)?.currentInstanceId ?? null;
	}, [selectedWorkItem, selection]);

	const activeTranscriptSessionId = useMemo(() => {
		if (!activeAgentId) return null;
		return agentSessionSnapshots[activeAgentId]?.sessionId ?? selectedPiSessionId ?? null;
	}, [activeAgentId, agentSessionSnapshots, selectedPiSessionId]);

	const agentSessionSnapshotsRef = useRef(agentSessionSnapshots);
	agentSessionSnapshotsRef.current = agentSessionSnapshots;
	// 草稿、图片附件与发送历史都按 Pi 会话隔离：同一 agent 实例切换会话不能共享输入框内容。
	// 会话 id 以快照为准；快照未到时只有当前 agent 回退到 selectedPiSessionId，其余为 pending。
	const composerSessionIdFor = useCallback((agentId: string): string => {
		return (
			agentSessionSnapshotsRef.current[agentId]?.sessionId ??
			(agentId === activeAgentIdRef.current ? selectedPiSessionIdRef.current : null) ??
			"pending"
		);
	}, []);
	const composerKeyFor = useCallback(
		(agentId: string): string => `${agentId}\u0000${composerSessionIdFor(agentId)}`,
		[composerSessionIdFor],
	);
	const composerKeyWithSession = useCallback(
		(agentId: string, sessionId: string): string => `${agentId}\u0000${sessionId || "pending"}`,
		[],
	);
	const activeRawItems = activeAgentId
		? (transcripts[activeAgentId] ?? EMPTY_TRANSCRIPT_ITEMS)
		: EMPTY_TRANSCRIPT_ITEMS;
	const activeItems = useMemo(() => hideLeadingSessionConfigurationEvents(activeRawItems), [activeRawItems]);
	// Only the latest turn is consumed here; grouping just its tail avoids
	// rescanning the whole transcript on every render.
	const latestTurnInfo = useMemo(() => {
		let tailStart = 0;
		for (let index = activeItems.length - 1; index >= 0; index -= 1) {
			if (activeItems[index]!.type === "user") {
				tailStart = index;
				break;
			}
		}
		const latestTurn = groupTranscriptIntoTurns(activeItems.slice(tailStart)).at(-1);
		const latestTurnToolItems =
			latestTurn?.entries
				.map((entry) => entry.item)
				.filter((item): item is Extract<TranscriptItem, { type: "tool" }> => item.type === "tool") ?? [];
		return { latestTurn, latestTurnToolItems };
	}, [activeItems]);

	const mainViewKey = useMemo(() => {
		return selection.type === "settings" ? "settings" : "static";
	}, [selection.type]);

	// 常驻 pane 可能属于别的 Work Item，需要从项目树反查它的展示信息。
	const agentSlotIndex = useMemo(() => {
		const index = new Map<string, { role: AgentSlotSummary["role"]; workItemId: string }>();
		if (!project) return index;
		for (const lane of project.lanes) {
			for (const item of lane.workItems) {
				for (const slot of item.agentSlots) {
					if (!slot.currentInstanceId) continue;
					index.set(slot.currentInstanceId, {
						role: slot.role,
						workItemId: item.id,
					});
				}
			}
		}
		return index;
	}, [project]);

	const loadAgentCommands = useCallback(async (locator: AgentInstanceLocator): Promise<AgentCommandOption[]> => {
		const existing = agentCommandLoads.current.get(locator.agentInstanceId);
		if (existing) return existing;
		setAgentCommandsLoading((current) => ({ ...current, [locator.agentInstanceId]: true }));
		const load = window.codepiddy.getAgentCommands(locator);
		agentCommandLoads.current.set(locator.agentInstanceId, load);
		try {
			const commands = await load;
			setAgentCommands((current) => ({ ...current, [locator.agentInstanceId]: commands }));
			return commands;
		} finally {
			if (agentCommandLoads.current.get(locator.agentInstanceId) === load) {
				agentCommandLoads.current.delete(locator.agentInstanceId);
			}
			setAgentCommandsLoading((current) => ({ ...current, [locator.agentInstanceId]: false }));
		}
	}, []);

	const refreshPiSessions = useCallback(async (): Promise<void> => {
		const sequence = ++piSessionRefreshSequenceRef.current;
		if (!project) {
			setPiSessions([]);
			return;
		}
		if (demoMode || !("codepiddy" in window)) {
			setPiSessions(demoPiSessions());
			return;
		}
		try {
			const projectRoot = project.rootPath;
			const sessions = await window.codepiddy.listPiSessions({ projectRoot });
			if (
				sequence !== piSessionRefreshSequenceRef.current ||
				projectRef.current?.rootPath.toLowerCase() !== projectRoot.toLowerCase()
			) {
				return;
			}
			setPiSessions(sessions);
			setPiSessionsByProject((current) => ({ ...current, [sessionPathKey(projectRoot)]: sessions }));
			setSelectedPiSessionId((current) =>
				current && sessions.some((session) => session.sessionId === current) ? current : null,
			);
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "读取 Pi Sessions 失败", "error");
		}
	}, [project]);

	useEffect(() => {
		void refreshPiSessions();
	}, [refreshPiSessions]);

	useEffect(() => {
		if (!project) return;
		const key = sessionPathKey(project.rootPath);
		setPiSessionsByProject((current) => (current[key] === piSessions ? current : { ...current, [key]: piSessions }));
	}, [piSessions, project]);

	const loadProjectPiSessions = useCallback(async (projectRoot: string): Promise<PiSessionSummary[]> => {
		const key = sessionPathKey(projectRoot);
		const existing = piSessionProjectLoads.current.get(key);
		if (existing) return existing;
		const load = (async () => {
			if (demoMode || !("codepiddy" in window)) return demoPiSessions();
			return await window.codepiddy.listPiSessions({ projectRoot });
		})();
		piSessionProjectLoads.current.set(key, load);
		try {
			const sessions = await load;
			setPiSessionsByProject((current) => ({ ...current, [key]: sessions }));
			if (projectRef.current && sessionPathKey(projectRef.current.rootPath) === key) {
				setPiSessions(sessions);
			}
			return sessions;
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "读取 Pi Sessions 失败", "error");
			return [];
		} finally {
			piSessionProjectLoads.current.delete(key);
		}
	}, []);

	useEffect(() => {
		if (demoMode) return;
		for (const recent of recentProjects) {
			if (recent.available && sessionPathKey(recent.rootPath) !== sessionPathKey(project?.rootPath ?? "")) {
				void loadProjectPiSessions(recent.rootPath);
			}
		}
	}, [loadProjectPiSessions, project?.rootPath, recentProjects]);

	const activeAgentIdRef = useRef<string | null>(null);
	activeAgentIdRef.current = activeAgentId;
	const [activeShowJump, setActiveShowJump] = useState(false);

	// 每个访问过的 Agent 保留一个常驻 pane；切换只是显隐，滚动位置由该 pane
	// 自己的 DOM 保留，这是与参考项目 SessionPane 相同的做法。
	useEffect(() => {
		if (!activeAgentId) {
			activeTranscriptRef.current = null;
			return;
		}
		const currentRetained = retainedAgentIdsRef.current;
		if (!currentRetained.includes(activeAgentId)) {
			const nextRetained = [...currentRetained, activeAgentId].slice(-RETAINED_TRANSCRIPT_PANE_LIMIT);
			retainedAgentIdsRef.current = nextRetained;
			setRetainedAgentIds(nextRetained);
			// Evict dropped agents' transcript state with their pane; keeping every
			// visited transcript (with base64 images) for the app lifetime grows
			// memory without bound. Agents still streaming keep their transcript
			// until a later drop, so an in-flight reply is never truncated.
			// Returning to an evicted agent re-activates it and the backend
			// broadcasts full history again.
			const dropped = currentRetained.filter(
				(id) => !nextRetained.includes(id) && !activeAssistantIds.current.has(id),
			);
			if (dropped.length > 0) {
				setTranscripts((previous) => {
					const copy = { ...previous };
					const droppedImages: AgentImageAttachment[] = [];
					for (const id of dropped) {
						for (const item of copy[id] ?? []) {
							if (item.type === "user") droppedImages.push(...(item.images ?? []));
						}
						delete copy[id];
						lastHistorySignatureRef.current.delete(id);
					}
					if (droppedImages.length > 0) releaseCachedImageUrls(droppedImages);
					return copy;
				});
				setAgentSessionSnapshots((previous) => {
					const copy = { ...previous };
					for (const id of dropped) delete copy[id];
					return copy;
				});
			}
		}
		activeTranscriptRef.current = paneElementsRef.current.get(activeAgentId) ?? null;
	}, [activeAgentId]);

	const rememberScrollPosition = useCallback(
		(agentId: string, sessionId: string, offset: number, pinnedToBottom: boolean): void => {
			const state = { top: offset, pinnedToBottom };
			scrollPositions.current[transcriptScrollKey(agentId, sessionId)] = state;
			writeTranscriptScrollState(agentId, sessionId, state);
		},
		[],
	);
	const handlePaneElement = useCallback((agentId: string, element: HTMLDivElement | null): void => {
		if (element) paneElementsRef.current.set(agentId, element);
		else paneElementsRef.current.delete(agentId);
		if (agentId === activeAgentIdRef.current) activeTranscriptRef.current = element;
	}, []);
	const paneControllersRef = useRef(
		new Map<
			string,
			{
				runJump: (position: () => void) => void;
				jumpToLatest: () => void;
				jumpToEntry: (entryId: string) => void;
			}
		>(),
	);
	const handlePaneController = useCallback(
		(
			agentId: string,
			controller: {
				runJump: (position: () => void) => void;
				jumpToLatest: () => void;
				jumpToEntry: (entryId: string) => void;
			} | null,
		): void => {
			if (controller) paneControllersRef.current.set(agentId, controller);
			else paneControllersRef.current.delete(agentId);
		},
		[],
	);
	const handleShowJumpChange = useCallback((agentId: string, showJump: boolean): void => {
		showJumpByAgentRef.current[agentId] = showJump;
		if (agentId === activeAgentIdRef.current) setActiveShowJump(showJump);
	}, []);
	unreadCountsRef.current = unreadCounts;

	useEffect(() => {
		if (
			demoMode ||
			!project ||
			!("codepiddy" in window) ||
			restoredProjectUiRoots.current.has(project.rootPath) ||
			restoringProjectUiRoots.current.has(project.rootPath)
		)
			return;
		restoringProjectUiRoots.current.add(project.rootPath);
		void window.codepiddy
			.getProjectUiState(project.rootPath)
			.then((state) => {
				if (!state) return;
				setExpanded(new Set(state.expandedKeys));
			})
			.catch(() => undefined)
			.finally(() => {
				restoringProjectUiRoots.current.delete(project.rootPath);
				restoredProjectUiRoots.current.add(project.rootPath);
			});
	}, [project]);

	useEffect(() => {
		if (demoMode || !project || !("codepiddy" in window) || !restoredProjectUiRoots.current.has(project.rootPath))
			return;
		const timer = window.setTimeout(() => {
			const state: ProjectUiState = {
				projectRoot: project.rootPath,
				selectionType: selection.type === "welcome" ? "project" : selection.type,
				expandedKeys: [...expanded],
				...("lane" in selection ? { lane: selection.lane } : {}),
				...("workItemId" in selection ? { workItemId: selection.workItemId } : {}),
				...(selection.type === "agent" ? { role: selection.role } : {}),
			};
			void window.codepiddy.saveProjectUiState(state);
		}, 200);
		return () => window.clearTimeout(timer);
	}, [expanded, project, selection]);

	const activeAgentLocator = useMemo<AgentInstanceLocator | null>(() => {
		if (!project || !selectedWorkItem || selection.type !== "agent" || !activeAgentId) return null;
		return {
			agentInstanceId: activeAgentId,
			projectId: project.id,
			workItemId: selectedWorkItem.id,
			role: selection.role,
		};
	}, [activeAgentId, project, selectedWorkItem, selection]);

	useEffect(() => {
		if (!activeAgentLocator || demoMode || !("codepiddy" in window)) return;
		void window.codepiddy
			.getAgentRuntimeDiagnostics(activeAgentLocator)
			.then((diagnostics) =>
				setAgentRuntimeDiagnostics((current) => ({
					...current,
					[activeAgentLocator.agentInstanceId]: diagnostics,
				})),
			)
			.catch(() => undefined);
	}, [activeAgentLocator]);

	useEffect(() => {
		if (activeAgentLocator) lastActiveAgentLocatorRef.current = activeAgentLocator;
	}, [activeAgentLocator]);

	const insertPromptTemplate = useCallback(
		(template: PromptTemplateSummary): void => {
			const locator = activeAgentLocator ?? lastActiveAgentLocatorRef.current;
			if (!project || !locator) {
				showSettingsToast("请先打开一个 Agent 会话，再使用 Prompt 模板", "error");
				return;
			}
			for (const lane of project.lanes) {
				for (const item of lane.workItems) {
					const slot = item.agentSlots.find(
						(candidate) => candidate.currentInstanceId === locator.agentInstanceId,
					);
					if (!slot) continue;
					setSelection({ type: "agent", lane: lane.kind, workItemId: item.id, role: slot.role });
					setDrafts((current) => {
						const currentDraft = current[composerKeyFor(locator.agentInstanceId)]?.trim() ?? "";
						return {
							...current,
							[composerKeyFor(locator.agentInstanceId)]: currentDraft
								? `/${template.name} ${currentDraft}`
								: `/${template.name} `,
						};
					});
					window.requestAnimationFrame(() => composerInputRef.current?.focus());
					return;
				}
			}
			showSettingsToast("当前 Agent 已不在项目树中，无法插入模板", "error");
		},
		[activeAgentLocator, composerKeyFor, project],
	);

	const startSidebarResize = useCallback(() => {
		sidebarResizeStartRef.current = sidebarWidth;
		sidebarResizeLatestRef.current = sidebarWidth;
	}, [sidebarWidth]);

	const resizeSidebar = useCallback((delta: number) => {
		const next = clampSidebarWidth(sidebarResizeStartRef.current + delta);
		sidebarResizeLatestRef.current = next;
		setSidebarWidth(next);
	}, []);

	const finishSidebarResize = useCallback(() => {
		try {
			window.localStorage.setItem("codepiddy.sidebar.width", String(sidebarResizeLatestRef.current));
		} catch {}
	}, []);

	const resetSidebarWidth = useCallback(() => {
		sidebarResizeStartRef.current = SIDEBAR_DEFAULT_WIDTH;
		sidebarResizeLatestRef.current = SIDEBAR_DEFAULT_WIDTH;
		setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
		try {
			window.localStorage.removeItem("codepiddy.sidebar.width");
		} catch {}
	}, []);

	const refreshAfterProviderChange = useCallback(async (label: string): Promise<void> => {
		setProviderSettingsRefreshToken((current) => current + 1);
		if (demoMode || !("codepiddy" in window)) return;
		const locator = lastActiveAgentLocatorRef.current;
		if (!locator) {
			setSessionNotice(label);
			return;
		}
		const status = findAgentStatus(projectRef.current, locator);
		if (!status) {
			setSessionNotice(label);
			return;
		}
		if (status === "running" || status === "waiting") {
			setSessionNotice(`${label}；当前 Agent 正在运行，停止或重新连接后生效`);
			return;
		}
		try {
			const refreshed = await window.codepiddy.refreshAgentModelScope(locator);
			const snapshot = await window.codepiddy.getAgentSessionSnapshot(locator);
			setModelSelections((current) => ({ ...current, [locator.agentInstanceId]: refreshed.selection }));
			setAgentSessionSnapshots((current) => ({ ...current, [locator.agentInstanceId]: snapshot }));
			setSessionNotice(
				refreshed.scope.applyPending
					? `${label}；当前 Agent 正在运行，停止或重新连接后生效`
					: `${label}；当前 Agent 已重新连接`,
			);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "刷新 Agent 配置失败");
			setSessionNotice(`${label}；当前 Agent 刷新失败`);
		}
	}, []);

	const refreshAfterToolChange = useCallback(async (): Promise<string> => {
		if (demoMode || !("codepiddy" in window)) return "工具设置已保存。";
		const locator = lastActiveAgentLocatorRef.current;
		if (!locator) return "工具设置已保存；新启动或重置后的 Agent 生效。";
		const status = findAgentStatus(projectRef.current, locator);
		if (!status) return "工具设置已保存；重新打开 Agent 后生效。";
		if (status === "running" || status === "waiting") {
			return "工具设置已保存；当前 Agent 正在运行，停止或重新连接后生效。";
		}
		try {
			await window.codepiddy.reconnectAgent(locator);
			return "工具设置已保存；当前 Agent 已重新连接。";
		} catch (caught) {
			return `工具设置已保存；刷新 Agent 失败：${clientErrorMessage(caught, "未知错误")}`;
		}
	}, []);

	const refreshAfterShellCommandChange = useCallback(async (): Promise<string> => {
		if (demoMode || !("codepiddy" in window)) return "Shell 命令前缀已保存。";
		const locator = lastActiveAgentLocatorRef.current;
		if (!locator) return "Shell 命令前缀已保存；新启动或重置后的 Agent 生效。";
		const status = findAgentStatus(projectRef.current, locator);
		if (!status) return "Shell 命令前缀已保存；重新打开 Agent 后生效。";
		if (status === "running" || status === "waiting") {
			return "Shell 命令前缀已保存；当前 Agent 正在运行，停止或重新连接后生效。";
		}
		try {
			await window.codepiddy.reconnectAgent(locator);
			return "Shell 命令前缀已保存；当前 Agent 已重新连接。";
		} catch (caught) {
			return `Shell 命令前缀已保存；刷新 Agent 失败：${clientErrorMessage(caught, "未知错误")}`;
		}
	}, []);

	const refreshAfterPromptTemplateChange = useCallback(
		async (action: "save" | "delete"): Promise<string> => {
			const label = action === "delete" ? "Prompt 模板已删除" : "Prompt 模板已保存";
			if (demoMode || !("codepiddy" in window)) return `${label}。`;
			const locator = lastActiveAgentLocatorRef.current;
			if (!locator) return `${label}；新启动或重连后的 Agent 生效。`;
			const status = findAgentStatus(projectRef.current, locator);
			if (!status) return `${label}；重新打开 Agent 后生效。`;
			if (status === "running" || status === "waiting") {
				return `${label}；当前 Agent 正在运行，停止或重新连接后生效。`;
			}
			try {
				await window.codepiddy.reconnectAgent(locator);
				await loadAgentCommands(locator);
				return `${label}；当前 Agent 已重新连接，命令菜单已刷新。`;
			} catch (caught) {
				return `${label}；刷新 Agent 失败：${clientErrorMessage(caught, "未知错误")}`;
			}
		},
		[loadAgentCommands],
	);

	const refreshAfterPiPackageChange = useCallback(
		async (action: "install" | "remove" | "update" | "extension"): Promise<string> => {
			const label =
				action === "install"
					? "Pi Package 已安装"
					: action === "remove"
						? "Pi Package 已移除"
						: action === "extension"
							? "Pi Package extension 状态已更新"
							: "Pi Package 已更新";
			if (demoMode || !("codepiddy" in window)) return `${label}。`;
			const locator = lastActiveAgentLocatorRef.current;
			if (!locator) return `${label}；新启动或重连后的 Agent 生效。`;
			const status = findAgentStatus(projectRef.current, locator);
			if (!status) return `${label}；重新打开 Agent 后生效。`;
			if (status === "running" || status === "waiting") {
				return `${label}；当前 Agent 正在运行，停止或重新连接后生效。`;
			}
			try {
				await window.codepiddy.reconnectAgent(locator);
				await loadAgentCommands(locator);
				return `${label}；当前 Agent 已重新连接，命令菜单已刷新。`;
			} catch (caught) {
				return `${label}；刷新 Agent 失败：${clientErrorMessage(caught, "未知错误")}`;
			}
		},
		[loadAgentCommands],
	);

	const refreshAfterMcpChange = useCallback(async (): Promise<string> => {
		if (demoMode || !("codepiddy" in window)) return "MCP 配置已更新。";
		const locator = lastActiveAgentLocatorRef.current;
		if (!locator) return "MCP 配置已更新；新启动或重连后的 Agent 生效。";
		const status = findAgentStatus(projectRef.current, locator);
		if (!status) return "MCP 配置已更新；重新打开 Agent 后生效。";
		if (status === "running" || status === "waiting") {
			return "当前 Agent 正在运行，停止或重新连接后生效。";
		}
		try {
			await window.codepiddy.reconnectAgent(locator);
			return "当前 Agent 已重新连接。";
		} catch (caught) {
			return `当前 Agent 自动重连失败：${clientErrorMessage(caught, "未知错误")}`;
		}
	}, []);

	const refreshAfterAuthChange = useCallback(
		async (action: "login" | "logout"): Promise<void> => {
			await refreshAfterProviderChange(action === "login" ? "Provider 登录成功" : "已退出该 Provider");
		},
		[refreshAfterProviderChange],
	);

	const handleModelScopeSelectionChange = useCallback(
		(locator: AgentInstanceLocator, selection: AgentModelSelection): void => {
			setModelSelections((current) => ({ ...current, [locator.agentInstanceId]: selection }));
		},
		[],
	);

	useEffect(() => {
		if (
			demoMode ||
			!activeAgentId ||
			!("codepiddy" in window) ||
			restoredAgentUiIds.current.has(activeAgentId) ||
			restoringAgentUiIds.current.has(activeAgentId)
		)
			return;
		restoringAgentUiIds.current.add(activeAgentId);
		void window.codepiddy
			.getAgentUiState(activeAgentId)
			.then((state) => {
				if (!state) return;
				setDrafts((current) => {
					const next = { ...current };
					const draftsBySession = state.draftsBySession ?? {};
					for (const [sessionId, draft] of Object.entries(draftsBySession)) {
						if (sessionId) next[composerKeyWithSession(activeAgentId, sessionId)] = draft;
						else if (draft) next[composerKeyFor(activeAgentId)] = draft;
					}
					if (Object.keys(draftsBySession).length === 0 && state.draft) {
						next[composerKeyFor(activeAgentId)] = state.draft;
					}
					return next;
				});
				setUnreadCounts((current) => ({ ...current, [activeAgentId]: state.unreadCount }));
				unreadCountsRef.current = { ...unreadCountsRef.current, [activeAgentId]: state.unreadCount };
			})
			.catch(() => undefined)
			.finally(() => {
				restoringAgentUiIds.current.delete(activeAgentId);
				restoredAgentUiIds.current.add(activeAgentId);
			});
	}, [activeAgentId, composerKeyFor, composerKeyWithSession]);

	useEffect(() => {
		if (demoMode || !activeAgentId || !("codepiddy" in window) || !restoredAgentUiIds.current.has(activeAgentId))
			return;
		const existing = agentUiSaveTimers.current.get(activeAgentId);
		if (existing) window.clearTimeout(existing);
		const timer = window.setTimeout(() => {
			const scrollKey = activeTranscriptSessionId
				? transcriptScrollKey(activeAgentId, activeTranscriptSessionId)
				: null;
			void window.codepiddy.saveAgentUiState({
				agentInstanceId: activeAgentId,
				draft: drafts[composerKeyFor(activeAgentId)] ?? "",
				...(activeTranscriptSessionId ? { sessionId: activeTranscriptSessionId } : {}),
				scrollTop: scrollKey ? (scrollPositions.current[scrollKey]?.top ?? 0) : 0,
				unreadCount: unreadCounts[activeAgentId] ?? 0,
			});
			agentUiSaveTimers.current.delete(activeAgentId);
		}, 250);
		agentUiSaveTimers.current.set(activeAgentId, timer);
		return () => window.clearTimeout(timer);
	}, [activeAgentId, activeTranscriptSessionId, composerKeyFor, drafts, unreadCounts]);

	useEffect(() => {
		if (!activeAgentId || activeShowJump) return;
		setUnreadCounts((current) =>
			(current[activeAgentId] ?? 0) === 0 ? current : { ...current, [activeAgentId]: 0 },
		);
	}, [activeAgentId, activeShowJump]);

	const activeDraftStartsWithSlash = Boolean(
		activeAgentId && (drafts[composerKeyFor(activeAgentId)] ?? "").trimStart().startsWith("/"),
	);

	const modelPickerSections = useMemo(() => {
		if (!modelPickerAgentId) return [];
		const modelSelection = modelSelections[modelPickerAgentId];
		if (!modelSelection) return [];
		const filtered = filterModelsBySearch(modelSelection.availableModels, modelSearch);
		const enabledIds = modelSelection.enabledModelIds;
		const groups: Array<{ label: string; models: AgentModelSelection["availableModels"] }> = [];
		if (enabledIds === null) {
			groups.push({ label: "常用模型", models: filtered });
		} else if (enabledIds.length > 0) {
			const enabled = enabledIds.flatMap((id) => {
				const model = filtered.find((candidate) => `${candidate.provider}/${candidate.id}` === id);
				return model ? [model] : [];
			});
			const enabledSet = new Set(enabledIds);
			const remaining = filtered.filter((model) => !enabledSet.has(`${model.provider}/${model.id}`));
			if (enabled.length > 0) groups.push({ label: "常用模型", models: enabled });
			if (remaining.length > 0) groups.push({ label: "其他模型", models: remaining });
		} else {
			groups.push({ label: "全部模型", models: filtered });
		}
		return groups.flatMap((group) => {
			const providers = [...new Set(group.models.map((model) => model.provider))];
			return providers.map((provider) => ({
				key: `${group.label}:${provider}`,
				label: `${group.label} · ${provider}`,
				models: modelSearch.trim()
					? group.models.filter((model) => model.provider === provider)
					: group.models
							.filter((model) => model.provider === provider)
							.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)),
			}));
		});
	}, [modelPickerAgentId, modelSearch, modelSelections]);
	const modelPickerOptions = useMemo(
		() => modelPickerSections.flatMap((section) => section.models),
		[modelPickerSections],
	);
	const modelPickerIndexById = useMemo(
		() => new Map(modelPickerOptions.map((model, index) => [`${model.provider}/${model.id}`, index] as const)),
		[modelPickerOptions],
	);

	const updateAgentStatus = useCallback((clientEvent: AgentClientEvent, status: AgentStatus): void => {
		setProject((current) =>
			current
				? {
						...current,
						lanes: current.lanes.map((lane) => ({
							...lane,
							workItems: lane.workItems.map((item) =>
								item.id === clientEvent.workItemId
									? {
											...item,
											agentSlots: item.agentSlots.map((slot) =>
												slot.role === clientEvent.role &&
												slot.currentInstanceId === clientEvent.agentInstanceId
													? { ...slot, status }
													: slot,
											),
										}
									: item,
							),
						})),
					}
				: current,
		);
	}, []);

	const updateTranscript = useCallback(
		(agentId: string, update: (items: TranscriptItem[]) => TranscriptItem[]): void => {
			setTranscripts((current) => ({ ...current, [agentId]: update(current[agentId] ?? []) }));
		},
		[],
	);

	const updateAgentActivity = useCallback((agentId: string, activity: AgentActivity | null): void => {
		setAgentActivities((current) => {
			if (activity) {
				const existing = current[agentId];
				if (
					existing?.label === activity.label &&
					existing.kind === activity.kind &&
					existing.queued === activity.queued
				) {
					return current;
				}
				return { ...current, [agentId]: activity };
			}
			if (!(agentId in current)) return current;
			const next = { ...current };
			delete next[agentId];
			return next;
		});
	}, []);

	const refreshAgentSessionSnapshot = useCallback(async (locator: AgentInstanceLocator): Promise<void> => {
		if (demoMode || !("codepiddy" in window)) return;
		try {
			const [snapshot, diagnostics] = await Promise.all([
				window.codepiddy.getAgentSessionSnapshot(locator),
				window.codepiddy.getAgentRuntimeDiagnostics(locator),
			]);
			setAgentSessionSnapshots((current) => ({ ...current, [locator.agentInstanceId]: snapshot }));
			setAgentRuntimeDiagnostics((current) => ({ ...current, [locator.agentInstanceId]: diagnostics }));
			setSessionPanel((current) =>
				current?.agentInstanceId === locator.agentInstanceId ? { ...current, snapshot } : current,
			);
		} catch {
			// The process may be settling or restarting. The next activation will refresh it.
		}
	}, []);

	// Pi's TUI recomputes context usage on every event render and never caches it.
	// Mirror that here: one stats RPC whenever an assistant message ends or a tool
	// finishes, so the gauge tracks the stats dialog during long turns instead of
	// staying at the snapshot taken when the pane opened.
	const refreshAgentContextUsage = useCallback(async (locator: AgentInstanceLocator): Promise<void> => {
		if (demoMode || !("codepiddy" in window)) return;
		try {
			const stats = await window.codepiddy.getAgentSessionStats(locator);
			if (!stats.contextUsage) return;
			const { contextUsage } = stats;
			const agentInstanceId = locator.agentInstanceId;
			setAgentSessionSnapshots((current) =>
				current[agentInstanceId]
					? { ...current, [agentInstanceId]: { ...current[agentInstanceId], contextUsage } }
					: current,
			);
			setSessionPanel((current) =>
				current?.agentInstanceId === agentInstanceId
					? { ...current, snapshot: { ...current.snapshot, contextUsage } }
					: current,
			);
		} catch {
			// Next message/tool/agent end will retry.
		}
	}, []);

	const markAgentUnread = useCallback(
		(agentId: string): void => {
			if (agentId === activeAgentId && !showJumpByAgentRef.current[agentId]) return;
			unreadCountsRef.current = {
				...unreadCountsRef.current,
				[agentId]: (unreadCountsRef.current[agentId] ?? 0) + 1,
			};
			setUnreadCounts((current) => ({ ...current, [agentId]: (current[agentId] ?? 0) + 1 }));
		},
		[activeAgentId],
	);

	// Streamed text/thinking deltas arrive per token; coalesce them for up to
	// 33ms per agent so a long reply does not churn transcript state (and every
	// retained pane) on every token. Ordering-sensitive events flush first.
	const pendingStreamSegmentsRef = useRef(new Map<string, Array<{ kind: "text" | "thinking"; text: string }>>());
	const pendingStreamPartialsRef = useRef(new Map<string, unknown>());
	const pendingStreamDeltaTimersRef = useRef(new Map<string, number>());

	const flushPendingStreamDeltas = useCallback(
		(agentInstanceId: string): void => {
			const timer = pendingStreamDeltaTimersRef.current.get(agentInstanceId);
			if (timer !== undefined) {
				window.clearTimeout(timer);
				pendingStreamDeltaTimersRef.current.delete(agentInstanceId);
			}
			const segments = pendingStreamSegmentsRef.current.get(agentInstanceId);
			if (!segments || segments.length === 0) return;
			pendingStreamSegmentsRef.current.delete(agentInstanceId);
			const partial = pendingStreamPartialsRef.current.get(agentInstanceId);
			pendingStreamPartialsRef.current.delete(agentInstanceId);
			const snapshotParts = partialAssistantParts(partial);
			const id = activeAssistantIds.current.get(agentInstanceId) ?? crypto.randomUUID();
			if (!activeAssistantIds.current.has(agentInstanceId)) {
				activeAssistantIds.current.set(agentInstanceId, id);
			}
			updateTranscript(agentInstanceId, (items) => {
				const index = items.findIndex((item) => item.id === id);
				if (index === -1) {
					let text = "";
					let thinking = "";
					let parts = snapshotParts;
					for (const segment of segments) {
						if (segment.kind === "text") text += segment.text;
						else thinking += segment.text;
						if (!snapshotParts) parts = appendAssistantPart(parts, segment.kind, segment.text);
					}
					if (!parts) parts = [];
					return [
						...items,
						{
							id,
							type: "assistant",
							text,
							thinking,
							parts,
							status: "streaming",
							createdAt: new Date().toISOString(),
							streamStartedAt: Date.now(),
							...assistantModelRef(partial),
						},
					];
				}
				const existing = items[index]!;
				if (existing.type !== "assistant") return items;
				let item: Extract<TranscriptItem, { type: "assistant" }> = existing;
				for (const segment of segments) {
					item = {
						...item,
						text: segment.kind === "text" ? item.text + segment.text : item.text,
						thinking: segment.kind === "thinking" ? (item.thinking ?? "") + segment.text : item.thinking,
						parts: snapshotParts ?? appendAssistantPart(item.parts, segment.kind, segment.text),
						status: "streaming",
						...(typeof item.streamStartedAt === "number" ? {} : { streamStartedAt: Date.now() }),
						...(item.modelId ? {} : assistantModelRef(partial)),
					};
				}
				const next = [...items];
				next[index] = item;
				return next;
			});
		},
		[updateTranscript],
	);

	const queueStreamDelta = useCallback(
		(agentInstanceId: string, kind: "text" | "thinking", delta: string, partial: unknown): void => {
			if (!activeAssistantIds.current.has(agentInstanceId)) {
				activeAssistantIds.current.set(agentInstanceId, crypto.randomUUID());
			}
			let segments = pendingStreamSegmentsRef.current.get(agentInstanceId);
			if (!segments) {
				segments = [];
				pendingStreamSegmentsRef.current.set(agentInstanceId, segments);
			}
			const last = segments.at(-1);
			if (last?.kind === kind) last.text += delta;
			else segments.push({ kind, text: delta });
			pendingStreamPartialsRef.current.set(agentInstanceId, partial);
			if (!pendingStreamDeltaTimersRef.current.has(agentInstanceId)) {
				const timer = window.setTimeout(() => flushPendingStreamDeltas(agentInstanceId), 33);
				pendingStreamDeltaTimersRef.current.set(agentInstanceId, timer);
			}
		},
		[flushPendingStreamDeltas],
	);

	const handleAgentEvent = useCallback(
		(clientEvent: AgentClientEvent): void => {
			const { agentInstanceId, event } = clientEvent;
			const type = event.type;
			if (type !== "message_update") flushPendingStreamDeltas(agentInstanceId);
			if (type === "runtime_diagnostic" && isRecord(event.diagnostic)) {
				const diagnostic = event.diagnostic;
				const level =
					diagnostic.level === "info" || diagnostic.level === "warning" || diagnostic.level === "error"
						? diagnostic.level
						: null;
				const message = typeof diagnostic.message === "string" ? diagnostic.message : null;
				const createdAt = typeof diagnostic.createdAt === "string" ? diagnostic.createdAt : null;
				if ((diagnostic.source === "models" || diagnostic.source === "runtime") && level && message && createdAt) {
					setAgentRuntimeDiagnostics((current) => {
						const existing = current[agentInstanceId] ?? [];
						if (
							existing.some(
								(entry) => entry.source === diagnostic.source && entry.message === diagnostic.message,
							)
						) {
							return current;
						}
						return {
							...current,
							[agentInstanceId]: [
								...existing,
								{
									source: diagnostic.source === "models" ? "models" : "runtime",
									level,
									message,
									createdAt,
								},
							],
						};
					});
				}
			}
			if (
				type === "pi_session_status" &&
				typeof event.status === "string" &&
				(event.status === "idle" ||
					event.status === "running" ||
					event.status === "compacting" ||
					event.status === "waiting" ||
					event.status === "failed") &&
				clientEvent.piSessionPath
			) {
				const pathKey = sessionPathKey(clientEvent.piSessionPath);
				const activity = event.status as NonNullable<PiSessionSummary["activity"]>;
				setPiSessions((current) =>
					current.map((session) =>
						sessionPathKey(session.path) === pathKey ? { ...session, activity } : session,
					),
				);
				setPiSessionsByProject((current) =>
					Object.fromEntries(
						Object.entries(current).map(([projectRoot, sessions]) => [
							projectRoot,
							sessions.map((session) =>
								sessionPathKey(session.path) === pathKey ? { ...session, activity } : session,
							),
						]),
					),
				);
				const selectedSession = piSessionsRef.current.find(
					(session) => session.sessionId === selectedPiSessionIdRef.current,
				);
				if (selectedSession?.path && sessionPathKey(selectedSession.path) === pathKey) {
					const nextActivity = agentActivityForSessionState(activity);
					if (nextActivity) updateAgentActivity(agentInstanceId, nextActivity);
					else updateAgentActivity(agentInstanceId, null);
				}
				return;
			}
			const switchTargetPath = piSessionSwitchTargets.current.get(agentInstanceId);
			if (!acceptsSessionSwitchEvent(switchTargetPath, clientEvent.piSessionPath, sessionPathKey)) {
				// Switching sessions does not stop the previous Pi process. Ignore its
				// in-flight transcript events until the target session is active.
				return;
			}
			const locator: AgentInstanceLocator = {
				agentInstanceId,
				projectId: clientEvent.projectId,
				workItemId: clientEvent.workItemId,
				role: clientEvent.role,
			};
			const finishActiveAssistant = (
				message: unknown,
				fallbackStatus: Exclude<AssistantMessageStatus, "streaming"> = "complete",
			): void => {
				const id = activeAssistantIds.current.get(agentInstanceId);
				if (!id) return;
				updateTranscript(agentInstanceId, (items) =>
					finalizeAssistantTranscript(items, id, message, fallbackStatus),
				);
				activeAssistantIds.current.delete(agentInstanceId);
			};
			if (type === "extension_ui_request") {
				const method = event.method;
				if (method === "notify" && typeof event.message === "string") {
					updateTranscript(agentInstanceId, (items) => [
						...items,
						{
							id: crypto.randomUUID(),
							type: "system",
							text: event.message as string,
							tone: event.notifyType === "warning" || event.notifyType === "error" ? event.notifyType : "info",
							createdAt: new Date().toISOString(),
						},
					]);
					return;
				}
				if (
					typeof event.id === "string" &&
					(method === "select" || method === "confirm" || method === "input" || method === "editor")
				) {
					const request: PendingExtensionUiRequest = {
						agentInstanceId,
						projectId: clientEvent.projectId,
						workItemId: clientEvent.workItemId,
						role: clientEvent.role,
						requestId: event.id,
						method,
						title: typeof event.title === "string" ? event.title : "需要确认",
						message: typeof event.message === "string" ? event.message : "",
						options: Array.isArray(event.options)
							? event.options.filter((option): option is string => typeof option === "string")
							: [],
						placeholder: typeof event.placeholder === "string" ? event.placeholder : "",
						prefill: typeof event.prefill === "string" ? event.prefill : "",
						createdAt: new Date().toISOString(),
					};
					setPendingExtensionUiRequests((current) => ({
						...current,
						[agentInstanceId]: appendPendingExtensionRequest(current[agentInstanceId], request),
					}));
					setDeferredExtensionUiAgentId((current) => (current === agentInstanceId ? null : current));
					if (activeAgentId === agentInstanceId) {
						setExtensionDialog((current) =>
							current?.agentInstanceId === agentInstanceId ? current : extensionDialogFromRequest(request),
						);
					}
					markAgentUnread(agentInstanceId);
					updateAgentStatus(clientEvent, "waiting");
					updateAgentActivity(agentInstanceId, { label: "等待扩展确认", kind: "waiting", queued: 0 });
				}
				return;
			}
			if (type === "agent_status" && typeof event.status === "string") {
				if (
					event.status === "idle" ||
					event.status === "running" ||
					event.status === "waiting" ||
					event.status === "completed" ||
					event.status === "failed"
				) {
					updateAgentStatus(clientEvent, event.status);
					if (event.status === "running") {
						updateAgentActivity(agentInstanceId, { label: "Pi 正在运行", kind: "working", queued: 0 });
					} else if (event.status !== "waiting") {
						updateAgentActivity(agentInstanceId, null);
						if (event.status === "failed") finishActiveAssistant(undefined, "error");
					}
				}
				return;
			}
			if (type === "agent_start" || type === "turn_start") {
				updateAgentStatus(clientEvent, "running");
				updateAgentActivity(agentInstanceId, { label: "Pi 正在运行", kind: "working", queued: 0 });
			}
			if (type === "agent_end") {
				const lastAssistant = Array.isArray(event.messages)
					? [...event.messages].reverse().find((message) => isRecord(message) && message.role === "assistant")
					: undefined;
				finishActiveAssistant(lastAssistant);
				updateAgentActivity(agentInstanceId, null);
				void refreshAgentSessionSnapshot(locator);
				return;
			}
			if (type === "agent_settled") {
				setPendingExtensionUiRequests((current) => {
					if (!(agentInstanceId in current)) return current;
					const next = { ...current };
					delete next[agentInstanceId];
					return next;
				});
				if (extensionDialog?.agentInstanceId === agentInstanceId) setExtensionDialog(null);
				finishActiveAssistant(undefined);
				queuedPromptRestore.current.delete(agentInstanceId);
				const unresolvedToolFailure = pendingToolFailures.current.get(agentInstanceId);
				if (unresolvedToolFailure) {
					pendingToolFailures.current.delete(agentInstanceId);
					setToolRecoveryOffers((current) => ({ ...current, [agentInstanceId]: unresolvedToolFailure }));
					updateTranscript(agentInstanceId, (items) => [
						...items,
						{
							id: crypto.randomUUID(),
							type: "system",
							text: `本轮在 ${unresolvedToolFailure.toolName} 工具失败后结束，Pi 没有产生最终文本回复。你可以让 Pi 使用替代方案继续处理。`,
							tone: "warning",
							createdAt: new Date().toISOString(),
						},
					]);
				}
				updateAgentActivity(agentInstanceId, null);
				updateAgentStatus(clientEvent, "idle");
				setAbortingAgents((current) => ({ ...current, [agentInstanceId]: false }));
				void refreshAgentSessionSnapshot(locator);
				const currentProject = projectRef.current;
				if (currentProject && "codepiddy" in window) {
					void window.codepiddy
						.refreshProject(currentProject.rootPath)
						.then(setProject)
						.catch(() => undefined);
				}
				return;
			}
			if (type === "agent_history" && (Array.isArray(event.entries) || Array.isArray(event.messages))) {
				const historyValues = Array.isArray(event.entries)
					? (event.entries as unknown[])
					: (event.messages as unknown[]);
				const signature = transcriptHistorySignature(historyValues);
				// Skip re-applying an identical broadcast (entries are append-only, so
				// an unchanged fingerprint means unchanged content). The decision is
				// made here, not inside the state updater: updaters must stay pure
				// because StrictMode double-invokes them in dev.
				if (
					(transcriptsRef.current[agentInstanceId]?.length ?? 0) > 0 &&
					lastHistorySignatureRef.current.get(agentInstanceId) === signature
				) {
					return;
				}
				lastHistorySignatureRef.current.set(agentInstanceId, signature);
				// 保留仍在流式的本地 assistant 条目，避免历史快照把回复抹掉。
				setTranscripts((current) => ({
					...current,
					[agentInstanceId]: beginTranscriptHistoryMerge(
						current[agentInstanceId] ?? [],
						normalizeHistory(historyValues),
						activeAssistantIds.current.get(agentInstanceId),
					),
				}));
				return;
			}
			if (type === "entry_appended" && isRecord(event.entry) && event.entry.type !== "message") {
				const appended = normalizeHistory([event.entry])[0];
				if (appended) {
					updateTranscript(agentInstanceId, (items) => {
						const entryId = "entryId" in appended ? appended.entryId : undefined;
						if (entryId && items.some((item) => "entryId" in item && item.entryId === entryId)) return items;
						return [...items, appended];
					});
				}
				return;
			}
			if (type === "message_start") {
				const message = event.message;
				if (isRecord(message) && message.role === "assistant") {
					const id = crypto.randomUUID();
					activeAssistantIds.current.set(agentInstanceId, id);
					updateAgentActivity(agentInstanceId, { label: "正在生成回复", kind: "working", queued: 0 });
					updateTranscript(agentInstanceId, (items) => [
						...items,
						{
							id,
							type: "assistant",
							text: "",
							thinking: "",
							parts: [],
							status: "streaming",
							createdAt: new Date().toISOString(),
							streamStartedAt: Date.now(),
							...assistantModelRef(message),
						},
					]);
				}
				return;
			}
			if (type === "message_update") {
				const assistantEvent = event.assistantMessageEvent;
				if (isRecord(assistantEvent)) {
					const update = assistantEvent;
					if (update.type === "text_delta" && typeof update.delta === "string") {
						updateAgentActivity(agentInstanceId, { label: "正在生成回复", kind: "working", queued: 0 });
						pendingToolFailures.current.delete(agentInstanceId);
						setToolRecoveryOffers((current) => {
							if (!(agentInstanceId in current)) return current;
							const next = { ...current };
							delete next[agentInstanceId];
							return next;
						});
						queueStreamDelta(agentInstanceId, "text", update.delta, update.partial);
					}
					if (update.type === "thinking_delta" && typeof update.delta === "string") {
						updateAgentActivity(agentInstanceId, { label: "正在思考", kind: "working", queued: 0 });
						queueStreamDelta(agentInstanceId, "thinking", update.delta, update.partial);
					}
				}
				return;
			}
			if (type === "message_end") {
				const message = event.message;
				if (isRecord(message) && message.role === "assistant") {
					finishActiveAssistant(message);
					void refreshAgentContextUsage(locator);
					if (extractMessageText(message.content)) markAgentUnread(agentInstanceId);
					const status = assistantMessageStatus(message);
					const hasToolCall = assistantTranscriptParts(message.content).some((part) => part.type === "toolCall");
					updateAgentActivity(
						agentInstanceId,
						status === "complete" && hasToolCall
							? { label: "正在处理后续步骤", kind: "working", queued: 0 }
							: null,
					);
				}
				return;
			}
			if (type === "turn_end" && isRecord(event.message)) {
				const status = assistantMessageStatus(event.message);
				if (status !== "complete") {
					finishActiveAssistant(event.message, status);
					updateAgentActivity(agentInstanceId, null);
				}
				return;
			}
			if (type === "tool_execution_start" && typeof event.toolCallId === "string") {
				pendingToolFailures.current.delete(agentInstanceId);
				const toolCallId = event.toolCallId;
				const toolName = typeof event.toolName === "string" ? event.toolName : "tool";
				updateAgentActivity(agentInstanceId, { label: `正在运行 ${toolName}`, kind: "tool", queued: 0 });
				updateTranscript(agentInstanceId, (items) => [
					...items,
					{
						id: toolCallId,
						type: "tool",
						name: toolName,
						args: event.args === undefined ? "" : JSON.stringify(event.args, null, 2),
						text: "",
						status: "running",
						isError: false,
						startedAt: Date.now(),
					},
				]);
				return;
			}
			if (type === "tool_execution_update" && typeof event.toolCallId === "string") {
				const toolCallId = event.toolCallId;
				const images = extractToolResultImages(event.partialResult);
				const usage = extractUsageSummary(event.partialResult);
				updateTranscript(agentInstanceId, (items) =>
					items.map((item) =>
						item.id === toolCallId && item.type === "tool"
							? {
									...item,
									text: extractMessageText(event.partialResult) || item.text || "正在执行…",
									details: extractToolResultDetails(event.partialResult) ?? item.details,
									...(images.length > 0 ? { images } : {}),
									...(usage ? { usage } : {}),
								}
							: item,
					),
				);
				return;
			}
			if (type === "tool_execution_end" && typeof event.toolCallId === "string") {
				const toolCallId = event.toolCallId;
				const images = extractToolResultImages(event.result);
				const usage = extractUsageSummary(event.result);
				if (event.isError === true) {
					pendingToolFailures.current.set(agentInstanceId, {
						toolName: typeof event.toolName === "string" ? event.toolName : "tool",
						reason: extractMessageText(event.result) || "工具执行失败",
					});
				}
				markAgentUnread(agentInstanceId);
				void refreshAgentContextUsage(locator);
				updateAgentActivity(
					agentInstanceId,
					event.isError === true
						? { label: "工具失败，Pi 正在处理错误", kind: "retry", queued: 0 }
						: { label: "正在继续处理", kind: "working", queued: 0 },
				);
				updateTranscript(agentInstanceId, (items) =>
					items.map((item) =>
						item.id === toolCallId && item.type === "tool"
							? {
									...item,
									status: "completed",
									text:
										extractToolResultPatch(event.result) ??
										(extractMessageText(event.result) || item.text || "已完成"),
									details: extractToolResultDetails(event.result) ?? item.details,
									...(images.length > 0 ? { images } : {}),
									...(usage ? { usage } : {}),
									isError: event.isError === true,
									completedAt: Date.now(),
									...(typeof event.durationMs === "number" && Number.isFinite(event.durationMs)
										? { durationMs: Math.max(0, event.durationMs) }
										: {}),
								}
							: item,
					),
				);
				return;
			}
			if (type === "queue_update") {
				const steering = Array.isArray(event.steering) ? event.steering.length : 0;
				const followUp = Array.isArray(event.followUp) ? event.followUp.length : 0;
				const queued = steering + followUp;
				if (queued > 0)
					updateAgentActivity(agentInstanceId, { label: `已追加 ${queued} 条消息`, kind: "working", queued });
				return;
			}
			if (type === "compaction_start") {
				updateAgentActivity(agentInstanceId, { label: "正在压缩上下文", kind: "compaction", queued: 0 });
				return;
			}
			if (type === "compaction_end") {
				updateAgentActivity(
					agentInstanceId,
					event.willRetry === true ? { label: "压缩完成，Pi 正在继续处理", kind: "working", queued: 0 } : null,
				);
				const result = isRecord(event.result) ? event.result : null;
				if (event.aborted !== true && result) {
					const summary = typeof result.summary === "string" ? result.summary : "";
					const tokensBefore =
						typeof result.tokensBefore === "number" && Number.isFinite(result.tokensBefore)
							? result.tokensBefore
							: 0;
					const id = crypto.randomUUID();
					updateTranscript(agentInstanceId, (items) => [
						...items,
						{
							id,
							type: "compaction",
							text: `上下文已压缩 · 压缩前 ${formatTokenCount(tokensBefore)} tokens`,
							summary,
							tokensBefore,
							createdAt: new Date().toISOString(),
						},
					]);
				}
				void refreshAgentSessionSnapshot(locator);
				return;
			}
			if (type === "auto_retry_start") {
				const attempt = typeof event.attempt === "number" ? event.attempt : 1;
				const maxAttempts = typeof event.maxAttempts === "number" ? event.maxAttempts : 1;
				updateAgentActivity(agentInstanceId, {
					label: `请求失败，正在重试 ${attempt}/${maxAttempts}`,
					kind: "retry",
					queued: 0,
				});
				return;
			}
			if (type === "auto_retry_end") {
				updateAgentActivity(
					agentInstanceId,
					event.success === true
						? { label: "重试成功，正在恢复回复", kind: "working", queued: 0 }
						: { label: "重试失败，Pi 正在结束本轮", kind: "retry", queued: 0 },
				);
				return;
			}
			if (type === "rpc_timeout") {
				const command = typeof event.command === "string" ? event.command : "unknown";
				updateAgentActivity(agentInstanceId, {
					label: `Pi RPC 超时（${command}），可从 Agent 菜单重新连接`,
					kind: "retry",
					queued: 0,
				});
				updateTranscript(agentInstanceId, (items) => [
					...items,
					{
						id: crypto.randomUUID(),
						type: "system",
						text: `Pi RPC 命令 ${command} 响应超时。进程可能仍在运行；如果状态没有恢复，请使用“重新连接 Pi”。`,
						tone: "error",
						createdAt: new Date().toISOString(),
					},
				]);
				return;
			}
			if (type === "process_recovery_start") {
				setPendingExtensionUiRequests((current) => {
					if (!(agentInstanceId in current)) return current;
					const next = { ...current };
					delete next[agentInstanceId];
					return next;
				});
				if (extensionDialog?.agentInstanceId === agentInstanceId) setExtensionDialog(null);
				const attempt = typeof event.attempt === "number" ? event.attempt : 1;
				finishActiveAssistant(undefined, "error");
				updateAgentActivity(agentInstanceId, {
					label: event.manual === true ? "正在重新连接 Pi" : `Pi 意外退出，正在恢复连接（${attempt}/2）`,
					kind: "reconnecting",
					queued: 0,
				});
				return;
			}
			if (type === "process_recovered") {
				markAgentUnread(agentInstanceId);
				updateAgentActivity(agentInstanceId, null);
				updateAgentStatus(clientEvent, "idle");
				updateTranscript(agentInstanceId, (items) => [
					...items,
					{
						id: crypto.randomUUID(),
						type: "system",
						text:
							event.manual === true
								? "已重新连接 Pi，并恢复当前 Session。"
								: "Pi 进程已自动恢复并重新载入当前 Session。中断前尚未完成的请求需要重新发送。",
						createdAt: new Date().toISOString(),
					},
				]);
				void refreshAgentSessionSnapshot(locator);
				return;
			}
			if (type === "process_recovery_failed") {
				const attempt = typeof event.attempt === "number" ? event.attempt : 1;
				const maxAttempts = typeof event.maxAttempts === "number" ? event.maxAttempts : 2;
				if (attempt >= maxAttempts) {
					updateAgentActivity(agentInstanceId, null);
					updateAgentStatus(clientEvent, "failed");
					updateTranscript(agentInstanceId, (items) => [
						...items,
						{
							id: crypto.randomUUID(),
							type: "system",
							text: `Pi 自动恢复失败：${typeof event.error === "string" ? event.error : "未知错误"}。请使用 Agent 菜单手动重新连接。`,
							tone: "error",
							createdAt: new Date().toISOString(),
						},
					]);
				}
				return;
			}
			if (type === "agent_configuration_warning" && typeof event.error === "string") {
				const warning = event.error;
				updateTranscript(agentInstanceId, (items) => [
					...items,
					{
						id: crypto.randomUUID(),
						type: "system",
						text: warning,
						tone: "warning",
						createdAt: new Date().toISOString(),
					},
				]);
				return;
			}
			if (type === "process_error" || type === "process_exit") {
				if (event.expected === true) return;
				finishActiveAssistant(undefined, "error");
				updateAgentActivity(agentInstanceId, {
					label: "Pi 连接已中断，等待自动恢复",
					kind: "reconnecting",
					queued: 0,
				});
			}
		},
		[
			activeAgentId,
			extensionDialog,
			refreshAgentSessionSnapshot,
			refreshAgentContextUsage,
			updateAgentActivity,
			updateAgentStatus,
			updateTranscript,
			markAgentUnread,
			flushPendingStreamDeltas,
			queueStreamDelta,
		],
	);

	useEffect(() => {
		if (!("codepiddy" in window)) return;
		return window.codepiddy.onAgentEvent(handleAgentEvent);
	}, [handleAgentEvent]);

	useEffect(() => {
		if (sessionPanel || selection.type !== "agent" || !activeAgentId) return;
		const frame = window.requestAnimationFrame(() => composerInputRef.current?.focus());
		return () => window.cancelAnimationFrame(frame);
	}, [activeAgentId, selection.type, sessionPanel]);

	useEffect(() => {
		if (!("codepiddy" in window) || demoMode) {
			setStartupRestoring(false);
			return;
		}
		void (async () => {
			try {
				const restored = await window.codepiddy.getStartupProject();
				setRecentProjects(await window.codepiddy.listRecentProjects());
				if (!restored) return;
				setProject(restored);
				setExpanded(new Set([`project:${restored.id}`, "lane:requirements", "lane:bugs"]));
			} catch (caught) {
				setError(caught instanceof Error ? caught.message : "恢复项目失败");
			} finally {
				setStartupRestoring(false);
			}
		})();
	}, []);

	useEffect(() => {
		if (demoMode || !startupSplashVisible || startupRestoring) return;
		const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const minimumVisibleMs = 760;
		const exitDurationMs = reducedMotion ? 0 : 220;
		const remaining = Math.max(0, minimumVisibleMs - (performance.now() - startupStartedAtRef.current));
		let removeTimer = 0;
		const leaveTimer = window.setTimeout(() => {
			setStartupSplashLeaving(true);
			removeTimer = window.setTimeout(() => setStartupSplashVisible(false), exitDurationMs);
		}, remaining);
		return () => {
			window.clearTimeout(leaveTimer);
			window.clearTimeout(removeTimer);
		};
	}, [startupRestoring, startupSplashVisible]);

	useEffect(() => {
		if (!project) {
			setProjectTrustStatus(null);
			setProjectTrustPromptOpen(false);
			return;
		}
		if (demoMode || !("codepiddy" in window)) {
			setProjectTrustStatus({
				projectRoot: project.rootPath,
				decision: null,
				inheritedFrom: null,
				requiresTrust: true,
			});
			setProjectTrustPromptOpen(true);
			return;
		}
		let cancelled = false;
		void window.codepiddy
			.getProjectTrustStatus(project.rootPath)
			.then((status) => {
				if (cancelled) return;
				setProjectTrustStatus(status);
				if (status.requiresTrust && status.decision === null) setProjectTrustPromptOpen(true);
			})
			.catch((caught: unknown) => {
				if (!cancelled) setError(caught instanceof Error ? caught.message : "读取项目信任状态失败");
			});
		return () => {
			cancelled = true;
		};
	}, [project]);

	useEffect(() => {
		if (!("codepiddy" in window) || !project || !selectedWorkItem || selection.type !== "agent") {
			activatedAgentKey.current = null;
			return;
		}
		const slot = selectedWorkItem.agentSlots.find((candidate) => candidate.role === selection.role);
		if (!slot?.currentInstanceId) return;
		const key = `${project.id}:${slot.currentInstanceId}`;
		if (activatedAgentKey.current === key) return;
		activatedAgentKey.current = key;
		const locator = {
			agentInstanceId: slot.currentInstanceId,
			projectId: project.id,
			workItemId: selectedWorkItem.id,
			role: slot.role,
		};
		let cancelled = false;
		void window.codepiddy
			.activateAgent(locator)
			.then(async () => {
				if (cancelled) return;
				const request = await window.codepiddy.getPendingExtensionUiRequest(locator);
				if (cancelled) return;
				if (request) {
					setPendingExtensionUiRequests((current) => ({
						...current,
						[slot.currentInstanceId!]: [request],
					}));
					setExtensionDialog(extensionDialogFromRequest(request));
				}
				const [modelResult, commandResult, snapshotResult] = await Promise.allSettled([
					window.codepiddy.getAgentModelSelection(locator),
					loadAgentCommands(locator),
					window.codepiddy.getAgentSessionSnapshot(locator),
				]);
				if (cancelled) return;
				const snapshotSessionId =
					snapshotResult.status === "fulfilled" ? snapshotResult.value.sessionId || null : null;
				const canApplyRuntimeState =
					snapshotResult.status !== "fulfilled" ||
					shouldApplySessionSnapshot(selectedPiSessionIdRef.current, snapshotSessionId);
				if (modelResult.status === "fulfilled" && canApplyRuntimeState) {
					setModelSelections((current) => ({ ...current, [slot.currentInstanceId!]: modelResult.value }));
				}
				if (snapshotResult.status === "fulfilled" && canApplyRuntimeState) {
					setSelectedPiSessionId(snapshotSessionId);
					setAgentSessionSnapshots((current) => ({
						...current,
						[slot.currentInstanceId!]: snapshotResult.value,
					}));
					const nextActivity = agentActivityForSessionState(
						resolveSessionSwitchActivityState(undefined, snapshotResult.value),
					);
					setAgentActivities((current) => {
						const next = { ...current };
						if (nextActivity) next[slot.currentInstanceId!] = nextActivity;
						else delete next[slot.currentInstanceId!];
						return next;
					});
				}

				if (modelResult.status === "rejected") {
					setError(modelResult.reason instanceof Error ? modelResult.reason.message : "读取 Pi 模型失败");
				} else if (commandResult.status === "rejected") {
					setError(commandResult.reason instanceof Error ? commandResult.reason.message : "读取 Pi 命令失败");
				} else if (snapshotResult.status === "rejected") {
					setError(
						snapshotResult.reason instanceof Error ? snapshotResult.reason.message : "读取 Session 状态失败",
					);
				}
			})
			.catch((caught: unknown) => {
				if (!cancelled) setError(caught instanceof Error ? caught.message : "恢复 Agent 失败");
			});
		return () => {
			cancelled = true;
		};
	}, [loadAgentCommands, project, selectedWorkItem, selection]);

	useEffect(() => {
		if (!activeAgentId) {
			setExtensionDialog(null);
			setDeferredExtensionUiAgentId(null);
			return;
		}
		if (deferredExtensionUiAgentId === activeAgentId) {
			setExtensionDialog(null);
			return;
		}
		const pending = firstPendingExtensionRequest(pendingExtensionUiRequests[activeAgentId]);
		setExtensionDialog((current) => {
			if (current?.agentInstanceId === activeAgentId) return current;
			return pending ? extensionDialogFromRequest(pending) : null;
		});
	}, [activeAgentId, deferredExtensionUiAgentId, pendingExtensionUiRequests]);

	useEffect(() => {
		if (
			demoMode ||
			!activeDraftStartsWithSlash ||
			!("codepiddy" in window) ||
			!project ||
			!selectedWorkItem ||
			selection.type !== "agent"
		)
			return;
		const slot = selectedWorkItem.agentSlots.find((candidate) => candidate.role === selection.role);
		if (!slot?.currentInstanceId || agentCommands[slot.currentInstanceId] !== undefined) return;
		void loadAgentCommands({
			agentInstanceId: slot.currentInstanceId,
			projectId: project.id,
			workItemId: selectedWorkItem.id,
			role: slot.role,
		}).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "读取 Pi 命令失败"));
	}, [activeDraftStartsWithSlash, agentCommands, loadAgentCommands, project, selectedWorkItem, selection]);

	useEffect(() => {
		if (!("codepiddy" in window) || !project || selection.type !== "agent") {
			setFileMatches([]);
			return;
		}
		const item = project.lanes
			.find((lane) => lane.kind === selection.lane)
			?.workItems.find((workItem) => workItem.id === selection.workItemId);
		const slot = item?.agentSlots.find((candidate) => candidate.role === selection.role);
		const draft = slot?.currentInstanceId ? (drafts[composerKeyFor(slot.currentInstanceId)] ?? "") : "";
		const match = /(?:^|\s)@([^\s]*)$/.exec(draft);
		if (!match) {
			setFileMatches([]);
			return;
		}
		const timer = setTimeout(() => {
			void window.codepiddy.searchProjectFiles(project.rootPath, match[1] ?? "").then(setFileMatches);
		}, 120);
		return () => clearTimeout(timer);
	}, [composerKeyFor, drafts, project, selection]);

	useEffect(() => {
		if (!error) return;
		const timer = window.setTimeout(() => setError(null), 6500);
		return () => window.clearTimeout(timer);
	}, [error]);

	useEffect(() => {
		if (!sessionNotice) return;
		showSettingsToast(sessionNotice, "success");
		setSessionNotice(null);
	}, [sessionNotice]);

	useEffect(() => {
		if (!authDialogMode || !("codepiddy" in window)) return;
		const off = window.codepiddy.onAuthEvent((event: AuthClientEvent) => {
			if (event.requestId !== authRequestId) return;
			if (event.type === "prompt") {
				setAuthPrompt(event.prompt);
				setAuthPromptValue(event.prompt.options?.[0]?.id ?? "");
			} else if (event.type === "info" || event.type === "progress") {
				setAuthMessage(event.message);
			} else if (event.type === "auth_url") {
				setAuthMessage(event.instructions ?? `请在浏览器中打开：${event.url}`);
			} else if (event.type === "device_code") {
				setAuthMessage(`在 ${event.verificationUri} 输入代码：${event.userCode}`);
			} else if (event.type === "complete") {
				setAuthMessage("登录成功。");
				setAuthRequestId(null);
				setAuthPrompt(null);
				void refreshAfterAuthChange("login");
				void window.codepiddy
					.listAuthProviders()
					.then(setAuthProviders)
					.catch(() => undefined);
			} else if (event.type === "error") {
				setAuthError(event.error);
				setAuthRequestId(null);
				setAuthPrompt(null);
			}
		});
		return off;
	}, [authDialogMode, authRequestId, refreshAfterAuthChange]);

	// 按条目 id 跳转：优先使用 pane ref，布局尚未回填时直接找当前可见转录视口。
	function jumpToTranscriptMarker(entryId: string): void {
		const agentId = activeAgentId;
		if (!agentId) return;
		const controller = paneControllersRef.current.get(agentId);
		if (controller) {
			controller.jumpToEntry(entryId);
			return;
		}
		const element =
			activeTranscriptRef.current ??
			document.querySelector<HTMLDivElement>('.transcript-pane[data-visible="true"] .transcript');
		if (!element) return;
		let attempts = 0;
		const scrollToTarget = (): void => {
			const entry = element.querySelector<HTMLElement>(`[data-minimap-id="${CSS.escape(entryId)}"]`);
			if (!entry) {
				if (attempts < 60) {
					attempts += 1;
					requestAnimationFrame(scrollToTarget);
				}
				return;
			}
			animateScrollElementTo(element, () => {
				const node = element.querySelector<HTMLElement>(`[data-minimap-id="${CSS.escape(entryId)}"]`);
				if (!node) return null;
				const offset = node.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop;
				return Math.max(0, offset - 24);
			});
		};
		requestAnimationFrame(scrollToTarget);
	}

	async function openProject(): Promise<void> {
		setBusy(true);
		setError(null);
		try {
			const nextProject = await window.codepiddy.openProject();
			if (!nextProject) return;
			setPiSessions(piSessionsByProject[sessionPathKey(nextProject.rootPath)] ?? []);
			setProject(nextProject);
			setSelectedPiSessionId(null);
			const freshProjects = await window.codepiddy.listRecentProjects();
			setRecentProjects((current) => mergeRecentProjects(current, freshProjects));
			setSelection({ type: "project" });
			setExpanded((current) => {
				const next = new Set(current);
				next.add(`project:${nextProject.id}`);
				return next;
			});
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "打开项目失败");
		} finally {
			setBusy(false);
		}
	}

	async function switchProject(recent: RecentProject, sessionToOpen?: PiSessionRow): Promise<ProjectSummary | null> {
		if (!recent.available) return null;
		if (project?.rootPath.toLowerCase() === recent.rootPath.toLowerCase()) {
			if (sessionToOpen) await selectPiSession(sessionToOpen);
			else {
				setSelectedPiSessionId(null);
				setSelection({ type: "project" });
			}
			return project;
		}
		setBusy(true);
		setError(null);
		try {
			const nextProject = await window.codepiddy.openRecentProject(recent.rootPath);
			setPiSessions(piSessionsByProject[sessionPathKey(nextProject.rootPath)] ?? []);
			setProject(nextProject);
			setSelectedPiSessionId(null);
			const freshProjects = await window.codepiddy.listRecentProjects();
			setRecentProjects((current) => mergeRecentProjects(current, freshProjects));
			setSelection({ type: "project" });
			setExpanded((current) => {
				const next = new Set(current);
				next.add(`project:${nextProject.id}`);
				return next;
			});
			if (sessionToOpen) {
				const locator = await ensureAgentSelection(nextProject);
				if (locator) {
					if (!sessionToOpen.cwdExists) {
						setPiSessionCwdDialog({
							locator,
							row: sessionToOpen,
							previousSessionId: null,
							projectRoot: nextProject.rootPath,
						});
					} else {
						await performPiSessionSwitch(sessionToOpen, locator, null, undefined, nextProject.rootPath);
					}
				}
			}
			return nextProject;
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "切换项目失败");
			const freshProjects = await window.codepiddy.listRecentProjects();
			setRecentProjects((current) => mergeRecentProjects(current, freshProjects));
			return null;
		} finally {
			setBusy(false);
		}
	}

	async function closeCurrentProject(): Promise<void> {
		if (!project) return;
		setBusy(true);
		setError(null);
		try {
			setRecentProjects(await window.codepiddy.closeProject(project.rootPath));
			setProject(null);
			setSelectedPiSessionId(null);
			setSelection({ type: "welcome" });
			setExpanded(new Set());
			setExtensionDialog(null);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "关闭项目失败");
		} finally {
			setBusy(false);
		}
	}

	async function refreshProjectTrust(showPrompt = false): Promise<ProjectTrustStatus | null> {
		if (!project) {
			setProjectTrustStatus(null);
			setProjectTrustPromptOpen(false);
			return null;
		}
		if (demoMode || !("codepiddy" in window)) {
			const status: ProjectTrustStatus = {
				projectRoot: project.rootPath,
				decision: null,
				inheritedFrom: null,
				requiresTrust: true,
			};
			setProjectTrustStatus(status);
			if (showPrompt) setProjectTrustPromptOpen(true);
			return status;
		}
		setProjectTrustBusy(true);
		try {
			const status = await window.codepiddy.getProjectTrustStatus(project.rootPath);
			setProjectTrustStatus(status);
			if (showPrompt && status.requiresTrust && status.decision === null) setProjectTrustPromptOpen(true);
			return status;
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "读取项目信任状态失败");
			return null;
		} finally {
			setProjectTrustBusy(false);
		}
	}

	async function setProjectTrust(decision: boolean, includeParent = false): Promise<void> {
		if (!project) return;
		if (demoMode || !("codepiddy" in window)) {
			setProjectTrustStatus({
				projectRoot: project.rootPath,
				decision,
				inheritedFrom: project.rootPath,
				requiresTrust: true,
			});
			setProjectTrustPromptOpen(false);
			setSessionNotice(decision ? "项目信任已保存。" : "已保存为不信任项目。");
			return;
		}
		setProjectTrustBusy(true);
		setError(null);
		try {
			const status = await window.codepiddy.setProjectTrust({
				projectRoot: project.rootPath,
				decision,
				...(includeParent ? { includeParent: true } : {}),
			});
			setProjectTrustStatus(status);
			setProjectTrustPromptOpen(false);
			const locator = lastActiveAgentLocatorRef.current;
			const agentStatus = locator ? findAgentStatus(projectRef.current, locator) : null;
			if (locator && agentStatus && agentStatus !== "running" && agentStatus !== "waiting") {
				await window.codepiddy.reconnectAgent(locator);
				const [modelSelection, snapshot] = await Promise.all([
					window.codepiddy.getAgentModelSelection(locator),
					window.codepiddy.getAgentSessionSnapshot(locator),
				]);
				setModelSelections((current) => ({ ...current, [locator.agentInstanceId]: modelSelection }));
				setAgentSessionSnapshots((current) => ({ ...current, [locator.agentInstanceId]: snapshot }));
				setSessionNotice("项目信任已保存，当前 Agent 已重新连接。");
			} else {
				setSessionNotice(decision ? "项目信任已保存；重新连接 Agent 后加载项目资源。" : "已保存为不信任项目。");
			}
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "保存项目信任失败");
		} finally {
			setProjectTrustBusy(false);
		}
	}

	async function forgetRecentProject(recent: RecentProject): Promise<void> {
		if (project?.rootPath.toLowerCase() === recent.rootPath.toLowerCase()) return;
		try {
			await window.codepiddy.forgetRecentProject(recent.rootPath);
			const removedKey = sessionPathKey(recent.rootPath);
			setRecentProjects((current) => current.filter((item) => sessionPathKey(item.rootPath) !== removedKey));
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "移除最近项目失败");
		}
	}

	async function createAgent(slot: AgentSlotSummary): Promise<void> {
		if (!project || !selectedWorkItem || !("codepiddy" in window)) return;
		setBusy(true);
		setError(null);
		try {
			const nextProject = await window.codepiddy.createAgent({
				projectRoot: project.rootPath,
				projectId: project.id,
				workItemId: selectedWorkItem.id,
				workItemDirectory: selectedWorkItem.directoryPath,
				lane: selectedWorkItem.lane,
				role: slot.role,
			});
			setProject(nextProject);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "创建 Agent 失败");
		} finally {
			setBusy(false);
		}
	}

	async function addImageFiles(agentId: string, files: File[]): Promise<void> {
		const draftKey = composerKeyFor(agentId);
		const imageFiles = files.filter((file) => PROMPT_IMAGE_MIME_TYPES.has(file.type));
		if (imageFiles.length === 0) {
			setError("请选择 PNG、JPEG、WebP 或 GIF 图片");
			return;
		}
		const remaining = Math.max(0, MAX_PROMPT_IMAGES - (imageAttachments[draftKey]?.length ?? 0));
		if (remaining === 0) {
			setError(`每条消息最多附加 ${MAX_PROMPT_IMAGES} 张图片`);
			return;
		}
		if (imageFiles.length > remaining) setError(`每条消息最多附加 ${MAX_PROMPT_IMAGES} 张图片`);
		try {
			const attachments = await Promise.all(imageFiles.slice(0, remaining).map(imageAttachmentFromFile));
			setImageAttachments((current) => ({
				...current,
				[draftKey]: [...(current[draftKey] ?? []), ...attachments].slice(0, MAX_PROMPT_IMAGES),
			}));
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "读取图片失败");
		}
	}

	function removeImageAttachment(agentId: string, attachmentId: string): void {
		const draftKey = composerKeyFor(agentId);
		setImageAttachments((current) => ({
			...current,
			[draftKey]: (current[draftKey] ?? []).filter((image) => image.id !== attachmentId),
		}));
	}

	function replaceImageAttachment(agentId: string, image: AgentImageAttachment): void {
		const draftKey = composerKeyFor(agentId);
		setImageAttachments((current) => {
			const attachments = current[draftKey] ?? [];
			const index = attachments.findIndex((candidate) => candidate.id === image.id);
			return {
				...current,
				[draftKey]:
					index >= 0
						? attachments.map((candidate, candidateIndex) => (candidateIndex === index ? image : candidate))
						: [...attachments, image].slice(0, MAX_PROMPT_IMAGES),
			};
		});
	}

	function openImageInComposer(agentId: string, image: AgentImageAttachment): void {
		if ((imageAttachments[composerKeyFor(agentId)]?.length ?? 0) >= MAX_PROMPT_IMAGES) {
			setError(`每条消息最多附加 ${MAX_PROMPT_IMAGES} 张图片`);
			return;
		}
		setEditingImageAttachment({
			agentId,
			image: { ...image, id: crypto.randomUUID() },
		});
	}

	async function sendPrompt(
		slot: AgentSlotSummary,
		explicitMessage?: string,
		explicitImages?: AgentImageAttachment[],
		streamingBehavior?: "steer" | "followUp",
	): Promise<void> {
		if (!project || !selectedWorkItem || !slot.currentInstanceId || (!demoMode && !("codepiddy" in window))) return;
		const agentId = slot.currentInstanceId;
		const draftKey = composerKeyFor(agentId);
		const commandSessionId = selectedPiSessionIdRef.current;
		const message = explicitMessage?.trim() || drafts[draftKey]?.trim() || "";
		const images = explicitImages ?? imageAttachments[draftKey] ?? [];
		if (!message && images.length === 0) return;
		recordSent(draftKey, message);
		const locator = {
			agentInstanceId: agentId,
			projectId: project.id,
			workItemId: selectedWorkItem.id,
			role: slot.role,
		};
		let invocationKind: "prompt" | "extension" | undefined;
		let invocationName: string | undefined;
		const invocation = /^\/([^\s]+)(?:\s+([\s\S]*))?$/.exec(message);
		if (invocation) {
			const name = invocation[1] ?? "";
			const args = invocation[2]?.trim() ?? "";
			let command = (agentCommands[agentId] ?? []).find((candidate) => candidate.name === name);
			if (!command && "codepiddy" in window) {
				try {
					const commands = await loadAgentCommands(locator);
					command = commands.find((candidate) => candidate.name === name);
				} catch (caught) {
					setError(caught instanceof Error ? caught.message : "读取 Pi 命令失败");
					return;
				}
			}
			if (!command) {
				setError(`Pi 当前没有 /${name} 命令。请重新打开命令菜单。`);
				return;
			}
			if (command.source === "prompt" || command.source === "extension") {
				invocationKind = command.source;
				invocationName = name;
			}
			const settingsCommand = resolveDesktopSettingsCommand(name);
			if (settingsCommand) {
				setDrafts((current) => ({ ...current, [draftKey]: "" }));
				await openSettings(settingsCommand);
				return;
			}
			if (command.source === "builtin") {
				if (name === "settings") {
					setDrafts((current) => ({ ...current, [draftKey]: "" }));
					await openSettings();
					return;
				}
				if (name === "model") {
					if (!args) {
						setDrafts((current) => ({ ...current, [draftKey]: "" }));
						await openModelPicker(slot);
						return;
					}
					const selection = modelSelections[agentId];
					const model = selection?.availableModels.find(
						(candidate) => `${candidate.provider}/${candidate.id}` === args,
					);
					if (!model) {
						setError(`Pi 当前不可用模型：${args}`);
						return;
					}
					if (await chooseModel(slot, model.provider, model.id)) {
						setDrafts((current) => ({ ...current, [draftKey]: "" }));
					}
					return;
				}
				if (name === "thinking") {
					if (!args) {
						setDrafts((current) => ({ ...current, [draftKey]: "" }));
						await cycleThinking(slot);
						return;
					}
					const selection = modelSelections[agentId];
					if (!selection?.availableThinkingLevels.includes(args)) {
						setError(`Pi 当前模型不支持 Thinking Level：${args}`);
						return;
					}
					if (await chooseThinking(slot, args)) {
						setDrafts((current) => ({ ...current, [draftKey]: "" }));
					}
					return;
				}
				if (name === "session") {
					setDrafts((current) => ({ ...current, [draftKey]: "" }));
					await openSessionStats(locator);
					return;
				}
				if (name === "share") {
					setDrafts((current) => ({ ...current, [draftKey]: "" }));
					await openSessionShare(locator);
					return;
				}
				if (name === "fork" || name === "tree") {
					setDrafts((current) => ({ ...current, [draftKey]: "" }));
					await openSessionPanel(slot);
					return;
				}
				setBusy(true);
				setError(null);
				try {
					const result = await window.codepiddy.invokeAgentBuiltinCommand({ ...locator, name, args });
					if (selectedPiSessionIdRef.current !== commandSessionId) return;
					if (result.copiedText) await writeTextToClipboard(result.copiedText);
					setDrafts((current) => ({ ...current, [draftKey]: "" }));
					if (result.sessionReset) setTranscripts((current) => ({ ...current, [agentId]: [] }));
					if (result.message) {
						updateTranscript(agentId, (items) => [
							...items,
							{
								id: crypto.randomUUID(),
								type: "system",
								text: result.message!,
								createdAt: new Date().toISOString(),
							},
						]);
					}
					if (result.commandsChanged || result.sessionReset) {
						const [modelSelection, commands] = await Promise.all([
							window.codepiddy.getAgentModelSelection(locator),
							window.codepiddy.getAgentCommands(locator),
						]);
						setModelSelections((current) => ({ ...current, [agentId]: modelSelection }));
						setAgentCommands((current) => ({ ...current, [agentId]: commands }));
					}
					void refreshAgentSessionSnapshot(locator);
				} catch (caught) {
					const message = clientErrorMessage(caught, `执行 /${name} 失败`);
					const cancelledCompaction = name === "compact" && isCompactionCancellationError(message);
					if (selectedPiSessionIdRef.current !== commandSessionId) {
						if (!cancelledCompaction) showSettingsToast(message, "error");
					} else if (cancelledCompaction) {
						setDrafts((current) => ({ ...current, [draftKey]: "" }));
						updateTranscript(agentId, (items) => [
							...items,
							{
								id: crypto.randomUUID(),
								type: "system",
								text: COMPACTION_CANCELLED_MESSAGE,
								createdAt: new Date().toISOString(),
							},
						]);
						void refreshAgentSessionSnapshot(locator);
					} else {
						setError(message);
					}
				} finally {
					setBusy(false);
				}
				return;
			}
		}
		try {
			const behavior = streamingBehavior ?? "steer";
			const promptResult = await window.codepiddy.sendAgentPrompt({
				...locator,
				message,
				...(images.length > 0 ? { images } : {}),
				streamingBehavior: behavior,
			});
			// 显式发送（工具失败续跑）不消耗输入框里的草稿和图片。
			if (explicitMessage === undefined && explicitImages === undefined) {
				setDrafts((current) => ({ ...current, [draftKey]: "" }));
				if (!promptResult.imagesBlocked) setImageAttachments((current) => ({ ...current, [draftKey]: [] }));
			}
			if (promptResult.imagesBlocked) {
				showSettingsToast(
					`Pi 设置 images.blockImages 已开启，${promptResult.blockedImageCount} 张图片未发送给模型，仍保留在输入框。`,
					"error",
				);
			}
			pendingToolFailures.current.delete(agentId);
			setToolRecoveryOffers((current) => {
				if (!(agentId in current)) return current;
				const next = { ...current };
				delete next[agentId];
				return next;
			});
			const delivery = slot.status === "running" ? behavior : undefined;
			updateTranscript(agentId, (items) => [
				...items,
				{
					id: crypto.randomUUID(),
					type: "user",
					text: message,
					...(images.length > 0 && !promptResult.imagesBlocked ? { images } : {}),
					...(delivery ? { delivery } : {}),
					...(invocationKind && invocationName ? { invocationKind, invocationName } : {}),
					createdAt: new Date().toISOString(),
				},
			]);
			if (delivery) {
				updateAgentActivity(agentId, {
					label: delivery === "followUp" ? "消息已排队等待" : "消息已追加到当前运行",
					kind: "working",
					queued: 1,
				});
				const tracked = queuedPromptRestore.current.get(agentId) ?? [];
				tracked.push({ text: message, images: promptResult.imagesBlocked ? [] : images });
				queuedPromptRestore.current.set(agentId, tracked);
			}
		} catch (caught) {
			try {
				const leaseStatus = await window.codepiddy.getProjectWriteLeaseStatus(project.id);
				if (leaseStatus.lease && leaseStatus.stale) {
					setWriteLeaseDialog(leaseStatus);
					return;
				}
			} catch {}
			setError(clientErrorMessage(caught, "发送消息失败"));
		}
	}

	async function continueAfterToolFailure(slot: AgentSlotSummary): Promise<void> {
		if (!slot.currentInstanceId) return;
		const offer = toolRecoveryOffers[slot.currentInstanceId];
		if (!offer) return;
		await sendPrompt(
			slot,
			`上一个 ${offer.toolName} 工具调用失败了。请阅读失败原因，不要原样重复相同调用；优先使用允许的路径、替代工具或无工具方案继续处理。如果无法恢复，请明确说明阻塞原因。`,
		);
	}

	async function clearStaleWriteLease(): Promise<void> {
		if (!project) return;
		setBusy(true);
		setError(null);
		try {
			await window.codepiddy.clearStaleProjectWriteLease(project.id);
			setWriteLeaseDialog(null);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "清理写锁失败");
		} finally {
			setBusy(false);
		}
	}

	const abortAgent = useCallback(
		async (slot: AgentSlotSummary): Promise<void> => {
			if (!project || !selectedWorkItem || !slot.currentInstanceId || !("codepiddy" in window)) return;
			const agentId = slot.currentInstanceId;
			const draftKey = composerKeyFor(agentId);
			if (abortingAgents[agentId]) return;
			const locator: AgentInstanceLocator = {
				agentInstanceId: agentId,
				projectId: project.id,
				workItemId: selectedWorkItem.id,
				role: slot.role,
			};
			setAbortingAgents((current) => ({ ...current, [agentId]: true }));
			setError(null);
			const assistantId = activeAssistantIds.current.get(agentId);
			if (assistantId) {
				updateTranscript(agentId, (items) => finalizeAssistantTranscript(items, assistantId, undefined, "aborted"));
				activeAssistantIds.current.delete(agentId);
			}
			try {
				if (extensionDialog?.agentInstanceId === agentId) {
					const requestId = extensionDialog.requestId;
					setExtensionDialog(null);
					await window.codepiddy.respondToExtensionUi({ ...locator, requestId, cancelled: true });
				}
				await window.codepiddy.abortAgent(locator);
				// 对齐 Pi TUI restoreQueuedMessagesToEditor：还原还没被 Pi 消费的排队消息
				const queued = queuedPromptRestore.current.get(agentId) ?? [];
				queuedPromptRestore.current.delete(agentId);
				if (queued.length > 0) {
					const historyUsers = (transcriptsRef.current[agentId] ?? []).filter(
						(item): item is Extract<TranscriptItem, { type: "user" }> =>
							item.type === "user" && Boolean(item.entryId),
					);
					const unrestored = queued.filter((entry) => {
						if (entry.text.trim()) return !historyUsers.some((user) => user.text.trim() === entry.text.trim());
						return !historyUsers.some((user) => (user.images?.length ?? 0) > 0);
					});
					if (unrestored.length > 0) {
						const restoredText = unrestored
							.map((entry) => entry.text)
							.filter((text) => text.trim())
							.join("\n\n");
						if (restoredText) {
							setDrafts((current) => {
								const draft = current[draftKey] ?? "";
								const combined = [restoredText, draft].filter((text) => text.trim()).join("\n\n");
								return { ...current, [draftKey]: combined };
							});
						}
						const restoredImages = unrestored.flatMap((entry) => entry.images);
						if (restoredImages.length > 0) {
							setImageAttachments((current) => ({
								...current,
								[draftKey]: [...(current[draftKey] ?? []), ...restoredImages],
							}));
						}
						const restoredTexts = new Set(unrestored.map((entry) => entry.text));
						updateTranscript(agentId, (items) =>
							items.filter(
								(item) =>
									!(item.type === "user" && !item.entryId && item.delivery && restoredTexts.has(item.text)),
							),
						);
						showSettingsToast(`已还原 ${unrestored.length} 条未发送的排队消息到输入框`, "success");
					}
				}
				setPendingExtensionUiRequests((current) => {
					const next = { ...current };
					delete next[agentId];
					return next;
				});
				pendingToolFailures.current.delete(agentId);
				setToolRecoveryOffers((current) => {
					const next = { ...current };
					delete next[agentId];
					return next;
				});
				updateAgentStatus({ ...locator, event: {} }, "idle");
				void refreshAgentSessionSnapshot(locator);
			} catch (caught) {
				setError(clientErrorMessage(caught, "中断当前回复失败"));
			} finally {
				setAbortingAgents((current) => ({ ...current, [agentId]: false }));
			}
		},
		[
			abortingAgents,
			composerKeyFor,
			extensionDialog,
			project,
			refreshAgentSessionSnapshot,
			selectedWorkItem,
			updateAgentStatus,
			updateTranscript,
		],
	);

	async function openSessionPanel(slot: AgentSlotSummary, workItemOverride?: WorkItemSummary): Promise<void> {
		const workItem = workItemOverride ?? selectedWorkItem;
		if (!project || !workItem || !slot.currentInstanceId) return;
		setAgentActionsOpen(null);
		if (demoMode) {
			setSessionPanel({
				agentInstanceId: slot.currentInstanceId,
				projectId: project.id,
				workItemId: workItem.id,
				role: slot.role,
				snapshot: demoSessionSnapshot,
			});
			return;
		}
		setSessionPanelLoading(true);
		setError(null);
		try {
			const locator = {
				agentInstanceId: slot.currentInstanceId,
				projectId: project.id,
				workItemId: workItem.id,
				role: slot.role,
			};
			const snapshot = await window.codepiddy.getAgentSessionSnapshot(locator);
			setSessionPanel({
				...locator,
				snapshot,
			});
			setAgentSessionSnapshots((current) => ({ ...current, [slot.currentInstanceId!]: snapshot }));
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "读取会话树失败");
		} finally {
			setSessionPanelLoading(false);
		}
	}

	async function ensureAgentSelection(projectContext = project): Promise<AgentInstanceLocator | null> {
		if (!projectContext) return null;
		if (demoMode || !("codepiddy" in window)) {
			for (const lane of projectContext.lanes) {
				for (const item of lane.workItems) {
					for (const slot of item.agentSlots) {
						if (!slot.currentInstanceId) continue;
						setSelection({ type: "agent", lane: lane.kind, workItemId: item.id, role: slot.role });
						return {
							agentInstanceId: slot.currentInstanceId,
							projectId: projectContext.id,
							workItemId: item.id,
							role: slot.role,
						};
					}
				}
			}
			return null;
		}
		const locator = await window.codepiddy.ensureProjectAgent(projectContext.rootPath);
		const existingLane = projectContext.lanes.find((candidate) =>
			candidate.workItems.some(
				(item) =>
					item.id === locator.workItemId &&
					item.agentSlots.some(
						(slot) => slot.role === locator.role && slot.currentInstanceId === locator.agentInstanceId,
					),
			),
		);
		if (existingLane) {
			setSelection({
				type: "agent",
				lane: existingLane.kind,
				workItemId: locator.workItemId,
				role: locator.role,
			});
			return locator;
		}
		const refreshedProject = await window.codepiddy.refreshProject(projectContext.rootPath);
		setProject(refreshedProject);
		const lane = refreshedProject.lanes.find((candidate) =>
			candidate.workItems.some((item) => item.id === locator.workItemId),
		)?.kind;
		setSelection({
			type: "agent",
			lane: lane ?? "requirements",
			workItemId: locator.workItemId,
			role: locator.role,
		});
		return locator;
	}

	async function selectPiSession(row: PiSessionRow): Promise<void> {
		if (!project || piSessionSwitchLockRef.current) return;
		if (selectedPiSessionId === row.sessionId && selection.type === "agent") return;
		const previousSessionId = selectedPiSessionId;
		const switchStartedAt = performance.now();
		piSessionSwitchLockRef.current = row.sessionId;
		setPiSessionSwitchingId(row.sessionId);
		try {
			const locator = activeAgentLocator ?? (await ensureAgentSelection());
			if (!locator) {
				setPiSessionSwitchingId(null);
				return;
			}
			if (!row.cwdExists) {
				setPiSessionSwitchingId(null);
				setPiSessionCwdDialog({ locator, row, previousSessionId, projectRoot: project.rootPath });
				return;
			}
			if (demoMode || !("codepiddy" in window)) {
				setSelectedPiSessionId(row.sessionId);
				setPiSessionSwitchingId(null);
				return;
			}
			await performPiSessionSwitch(row, locator, previousSessionId, undefined, undefined, switchStartedAt);
		} catch (caught) {
			setSelectedPiSessionId(previousSessionId);
			setPiSessionSwitchingId(null);
			showSettingsToast(caught instanceof Error ? caught.message : "切换 Pi Session 失败", "error");
		} finally {
			piSessionSwitchLockRef.current = null;
		}
	}

	async function performPiSessionSwitch(
		row: PiSessionRow,
		locator: AgentInstanceLocator,
		previousSessionId: string | null,
		missingCwdAction?: "continue" | "fork",
		projectRoot = project?.rootPath,
		switchStartedAt = performance.now(),
	): Promise<boolean> {
		if (!projectRoot) return false;
		const targetSessionPath = sessionPathKey(row.path);
		piSessionSwitchTargets.current.set(locator.agentInstanceId, targetSessionPath);
		setPiSessionSwitchingId(row.sessionId);
		setSelectedPiSessionId(row.sessionId);
		try {
			activeAssistantIds.current.delete(locator.agentInstanceId);
			pendingToolFailures.current.delete(locator.agentInstanceId);
			queuedPromptRestore.current.delete(locator.agentInstanceId);
			const sessions = await window.codepiddy.switchPiSession({
				projectRoot,
				sessionPath: row.path,
				...(missingCwdAction ? { missingCwdAction } : {}),
			});
			setPiSessions(sessions);
			setSelectedPiSessionId(row.sessionId);
			const [settledSelections, pendingRequest] = await Promise.all([
				Promise.allSettled([
					window.codepiddy.getAgentModelSelection(locator),
					window.codepiddy.getAgentSessionSnapshot(locator),
				]),
				window.codepiddy.getPendingExtensionUiRequest(locator).catch(() => null),
			]);
			const [modelResult, snapshotResult] = settledSelections;
			const snapshotSessionId =
				snapshotResult.status === "fulfilled" ? snapshotResult.value.sessionId || row.sessionId : row.sessionId;
			const ownsSwitchTarget = piSessionSwitchTargets.current.get(locator.agentInstanceId) === targetSessionPath;
			const canApplyRuntimeState =
				ownsSwitchTarget && (snapshotResult.status !== "fulfilled" || snapshotSessionId === row.sessionId);
			if (modelResult.status === "fulfilled" && canApplyRuntimeState) {
				setModelSelections((current) => ({ ...current, [locator.agentInstanceId]: modelResult.value }));
			}
			if (snapshotResult.status === "fulfilled" && canApplyRuntimeState) {
				setSelectedPiSessionId(snapshotSessionId);
				setAgentSessionSnapshots((current) => ({
					...current,
					[locator.agentInstanceId]: snapshotResult.value,
				}));
			}
			const switchedSession =
				sessions.find((session) => session.sessionId === row.sessionId) ??
				(snapshotResult.status === "fulfilled"
					? sessions.find((session) => session.sessionId === snapshotResult.value.sessionId)
					: undefined);
			const activityState = resolveSessionSwitchActivityState(
				switchedSession?.activity,
				snapshotResult.status === "fulfilled" ? snapshotResult.value : null,
			);
			setAgentActivities((current) => {
				const next = { ...current };
				const nextActivity = agentActivityForSessionState(activityState);
				if (nextActivity) next[locator.agentInstanceId] = nextActivity;
				else delete next[locator.agentInstanceId];
				return next;
			});
			if (pendingRequest) {
				setPendingExtensionUiRequests((current) => ({
					...current,
					[locator.agentInstanceId]: [pendingRequest],
				}));
				setExtensionDialog(extensionDialogFromRequest(pendingRequest));
			} else {
				setPendingExtensionUiRequests((current) => {
					if (!(locator.agentInstanceId in current)) return current;
					const next = { ...current };
					delete next[locator.agentInstanceId];
					return next;
				});
				setExtensionDialog((current) => (current?.agentInstanceId === locator.agentInstanceId ? null : current));
			}
			return true;
		} catch (caught) {
			setSelectedPiSessionId(previousSessionId);
			showSettingsToast(caught instanceof Error ? caught.message : "切换 Pi Session 失败", "error");
			return false;
		} finally {
			if (piSessionSwitchTargets.current.get(locator.agentInstanceId) === targetSessionPath) {
				piSessionSwitchTargets.current.delete(locator.agentInstanceId);
			}
			const remaining = remainingSessionSwitchLoadingMs(
				switchStartedAt,
				performance.now(),
				MIN_PI_SESSION_SWITCH_LOADING_MS,
			);
			if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
			setPiSessionSwitchingId(null);
		}
	}

	async function resolvePiSessionMissingCwd(action: "continue" | "fork"): Promise<void> {
		if (!piSessionCwdDialog || piSessionCwdBusy) return;
		if (demoMode || !("codepiddy" in window)) {
			setPiSessionCwdDialog(null);
			showSettingsToast(
				action === "fork" ? "演示模式：会 Fork 到当前项目。" : "演示模式：会在当前项目继续。",
				"success",
			);
			return;
		}
		setPiSessionCwdBusy(true);
		try {
			const switched = await performPiSessionSwitch(
				piSessionCwdDialog.row,
				piSessionCwdDialog.locator,
				piSessionCwdDialog.previousSessionId,
				action,
				piSessionCwdDialog.projectRoot,
			);
			if (switched) setPiSessionCwdDialog(null);
		} finally {
			setPiSessionCwdBusy(false);
		}
	}

	async function createPiSession(): Promise<void> {
		if (!project) return;
		const projectRoot = project.rootPath;
		setPiSessionBusy(true);
		try {
			const locator = await ensureAgentSelection();
			if (!locator || demoMode || !("codepiddy" in window)) return;
			const created = await window.codepiddy.createPiSession({ projectRoot });
			if (!created) throw new Error("Pi 没有返回新建的 Session");
			if (projectRef.current?.rootPath.toLowerCase() !== projectRoot.toLowerCase()) return;
			const createdRow = {
				...created,
				name: sessionDisplayName(created.name),
				selected: true,
				activity: created.activity ?? "idle",
				cwdExists: true,
			};
			setPiSessions((current) => [
				createdRow,
				...current.filter((session) => session.sessionId !== createdRow.sessionId),
			]);
			await performPiSessionSwitch(createdRow, locator, selectedPiSessionId);
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "新建 Pi Session 失败", "error");
		} finally {
			setPiSessionBusy(false);
		}
	}

	async function renamePiSession(): Promise<void> {
		if (piSessionBusy || !piSessionRenameTarget || !piSessionRenameTarget.row.name.trim()) return;
		const target = piSessionRenameTarget;
		const projectRoot = target.projectRoot;
		const key = sessionPathKey(projectRoot);
		setPiSessionBusy(true);
		try {
			if (demoMode) {
				const name = target.row.name.trim();
				const update = (current: PiSessionSummary[]) =>
					current.map((session) => (session.sessionId === target.row.sessionId ? { ...session, name } : session));
				setPiSessions(update);
				setPiSessionsByProject((current) => ({ ...current, [key]: update(current[key] ?? []) }));
				setPiSessionRenameTarget(null);
				return;
			}
			const sessions = await window.codepiddy.renamePiSession({
				projectRoot,
				sessionPath: target.row.path,
				name: target.row.name.trim(),
			});
			setPiSessionsByProject((current) => ({ ...current, [key]: sessions }));
			if (projectRef.current && sessionPathKey(projectRef.current.rootPath) === key) setPiSessions(sessions);
			setPiSessionRenameTarget(null);
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "重命名 Pi Session 失败", "error");
		} finally {
			setPiSessionBusy(false);
		}
	}

	async function deletePiSession(): Promise<void> {
		if (!piSessionDeleteTarget) return;
		const target = piSessionDeleteTarget;
		const projectRoot = target.projectRoot;
		const key = sessionPathKey(projectRoot);
		setPiSessionBusy(true);
		try {
			const sessions = await window.codepiddy.deletePiSession({
				projectRoot,
				sessionPath: target.row.path,
			});
			setPiSessionsByProject((current) => ({ ...current, [key]: sessions }));
			const isCurrentProject = Boolean(projectRef.current && sessionPathKey(projectRef.current.rootPath) === key);
			if (isCurrentProject) setPiSessions(sessions);
			setPiSessionDeleteTarget(null);
			if (isCurrentProject && selectedPiSessionId === target.row.sessionId) {
				const next = sessions[0] ?? null;
				if (next)
					await selectPiSession({
						...next,
						name: sessionDisplayName(next.name),
						selected: true,
						activity: next.activity ?? "idle",
					});
				else setSelectedPiSessionId(null);
			}
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "删除 Pi Session 失败", "error");
		} finally {
			setPiSessionBusy(false);
		}
	}

	async function openSessionStats(locator: AgentInstanceLocator): Promise<void> {
		setSessionStatsDialog({ locator });
		setSessionStatsLoading(true);
		setSessionStats(demoMode ? demoSessionStats : null);
		if (demoMode || !("codepiddy" in window)) {
			setSessionStatsLoading(false);
			return;
		}
		try {
			setSessionStats(await window.codepiddy.getAgentSessionStats(locator));
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "读取 Session 统计失败");
			setSessionStatsDialog(null);
		} finally {
			setSessionStatsLoading(false);
		}
	}

	async function openSessionShare(locator: AgentInstanceLocator): Promise<void> {
		setSessionShareDialog({
			locator,
			result: null,
			error: null,
		});
	}

	async function shareAgentSession(): Promise<void> {
		if (!sessionShareDialog || sessionShareBusy) return;
		const dialog = sessionShareDialog;
		setSessionShareBusy(true);
		setSessionShareDialog({ ...dialog, error: null, result: null });
		try {
			if (demoMode || !("codepiddy" in window)) {
				setSessionShareDialog({
					...dialog,
					result: {
						provider: "github",
						viewerUrl: "https://pi.dev/session/#demo-share-gist",
						gistUrl: "https://gist.github.com/demo/demo-share-gist",
					},
				});
				showSettingsToast("分享链接已生成。", "success");
				return;
			}
			const result = await window.codepiddy.shareAgentSession(dialog.locator);
			setSessionShareDialog({ ...dialog, result, error: null });
			showSettingsToast("分享链接已生成。", "success");
		} catch (caught) {
			const message = caught instanceof Error ? caught.message : "分享会话失败";
			setSessionShareDialog({ ...dialog, result: null, error: message });
		} finally {
			setSessionShareBusy(false);
		}
	}

	function openExternalLink(url: string): void {
		if (demoMode || !("codepiddy" in window)) {
			window.open(url, "_blank", "noopener,noreferrer");
			return;
		}
		void window.codepiddy.openExternalUrl(url).catch((caught: unknown) => {
			setError(caught instanceof Error ? caught.message : "打开链接失败");
		});
	}

	function closeAuthDialog(): void {
		if (authRequestId && "codepiddy" in window) void window.codepiddy.cancelAuthLogin(authRequestId);
		setAuthDialogMode(null);
		setAuthRequestId(null);
		setAuthPrompt(null);
		setAuthPromptValue("");
		setAuthMessage(null);
		setAuthError(null);
	}

	async function openAuthDialog(
		mode: "login" | "logout",
		providerArg?: string,
		scope: "all" | "provider" | "share" = "all",
	): Promise<void> {
		if (demoMode || !("codepiddy" in window)) {
			setError("Provider 登录只在桌面客户端中可用。");
			return;
		}
		setAuthDialogMode(mode);
		setAuthBusy(true);
		setAuthError(null);
		setAuthMessage(null);
		setAuthPrompt(null);
		setAuthPromptValue("");
		setAuthRequestId(null);
		try {
			const allProviders = await window.codepiddy.listAuthProviders();
			const providers =
				scope === "share"
					? allProviders.filter((provider) => provider.id === "radius")
					: scope === "provider"
						? allProviders.filter((provider) => provider.id !== "radius")
						: allProviders;
			const candidates =
				mode === "logout"
					? providers.filter((provider) => provider.configured && provider.source === "stored")
					: providers;
			setAuthProviders(candidates);
			const selected =
				candidates.find((provider) => provider.id === providerArg) ??
				candidates.find((provider) => provider.configured) ??
				candidates[0];
			setAuthProviderId(selected?.id ?? null);
			setAuthMethod(selected?.methods[0]?.type ?? null);
			if (candidates.length === 0) {
				setAuthError(mode === "logout" ? "没有已登录的 Provider。" : "Pi 当前没有可登录的 Provider。");
			}
		} catch (caught) {
			setAuthError(caught instanceof Error ? caught.message : "读取 Provider 失败");
		} finally {
			setAuthBusy(false);
		}
	}

	async function startAuthLogin(): Promise<void> {
		const provider = authProviders.find((candidate) => candidate.id === authProviderId);
		if (!provider || !authMethod || !("codepiddy" in window)) return;
		setAuthBusy(true);
		setAuthError(null);
		setAuthMessage("正在准备登录…");
		try {
			const requestId = await window.codepiddy.startAuthLogin({ providerId: provider.id, authType: authMethod });
			setAuthRequestId(requestId);
		} catch (caught) {
			setAuthError(caught instanceof Error ? caught.message : "启动登录失败");
			setAuthMessage(null);
		} finally {
			setAuthBusy(false);
		}
	}

	async function submitAuthPrompt(): Promise<void> {
		if (!authRequestId || !authPrompt || !("codepiddy" in window)) return;
		setAuthBusy(true);
		try {
			await window.codepiddy.respondAuthPrompt({
				requestId: authRequestId,
				promptId: authPrompt.promptId,
				value: authPromptValue,
			});
			setAuthPrompt(null);
			setAuthPromptValue("");
		} catch (caught) {
			setAuthError(caught instanceof Error ? caught.message : "提交登录信息失败");
		} finally {
			setAuthBusy(false);
		}
	}

	async function logoutAuthProvider(): Promise<void> {
		if (!authProviderId || !("codepiddy" in window)) return;
		setAuthBusy(true);
		setAuthError(null);
		try {
			await window.codepiddy.logoutAuthProvider(authProviderId);
			setAuthMessage("已退出该 Provider。");
			setAuthProviders(await window.codepiddy.listAuthProviders());
			void refreshAfterAuthChange("logout");
		} catch (caught) {
			setAuthError(caught instanceof Error ? caught.message : "退出登录失败");
		} finally {
			setAuthBusy(false);
		}
	}

	async function importAgentSession(): Promise<void> {
		if (!sessionPanel || !project) return;
		const locator = {
			agentInstanceId: sessionPanel.agentInstanceId,
			projectId: sessionPanel.projectId,
			workItemId: sessionPanel.workItemId,
			role: sessionPanel.role,
		};
		if (demoMode) {
			setSessionNotice("演示模式：会话已导入。");
			return;
		}
		setSessionPanelLoading(true);
		setError(null);
		try {
			const result = await window.codepiddy.importAgentSession(locator);
			if (!result) return;
			setAgentSessionSnapshots((current) => ({
				...current,
				[locator.agentInstanceId]: result.snapshot,
			}));
			setDrafts((current) => ({
				...current,
				[composerKeyWithSession(locator.agentInstanceId, result.snapshot.sessionId)]: "",
			}));
			await refreshPiSessions();
			setSelectedPiSessionId(result.snapshot.sessionId || null);
			setSessionPanel(null);
			setSessionNotice("会话已导入并切换。");
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "导入会话失败");
		} finally {
			setSessionPanelLoading(false);
		}
	}

	async function forkAgentSession(entryId: string, target?: AgentInstanceLocator): Promise<void> {
		const locator =
			target ??
			(sessionPanel
				? {
						agentInstanceId: sessionPanel.agentInstanceId,
						projectId: sessionPanel.projectId,
						workItemId: sessionPanel.workItemId,
						role: sessionPanel.role,
					}
				: null);
		if (!locator) return;
		setSessionPanelLoading(true);
		setForkingEntryId(entryId);
		setError(null);
		try {
			if (demoMode) {
				setSessionPanel(null);
				setSessionNotice("已从该节点创建分支，原消息已填回输入框");
				return;
			}
			const result = await window.codepiddy.forkAgentSession({ ...locator, entryId });
			if (result.cancelled) return;
			setAgentSessionSnapshots((current) => ({ ...current, [locator.agentInstanceId]: result.snapshot }));
			setDrafts((current) => ({
				...current,
				[composerKeyWithSession(locator.agentInstanceId, result.snapshot.sessionId)]: result.selectedText,
			}));
			const modelSelection = await window.codepiddy.getAgentModelSelection(locator).catch(() => null);
			if (modelSelection) {
				setModelSelections((current) => ({ ...current, [locator.agentInstanceId]: modelSelection }));
			}
			await refreshPiSessions();
			setSelectedPiSessionId(result.snapshot.sessionId || null);
			setSessionPanel(null);
			setSessionNotice("已从该节点创建分支，原消息已填回输入框");
			window.requestAnimationFrame(() => composerInputRef.current?.focus());
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "Fork 会话失败");
		} finally {
			setSessionPanelLoading(false);
			setForkingEntryId(null);
		}
	}

	async function reconnectAgent(slot: AgentSlotSummary): Promise<void> {
		if (!project || !selectedWorkItem || !slot.currentInstanceId) return;
		setBusy(true);
		setError(null);
		setAgentActionsOpen(null);
		try {
			await window.codepiddy.reconnectAgent({
				agentInstanceId: slot.currentInstanceId,
				projectId: project.id,
				workItemId: selectedWorkItem.id,
				role: slot.role,
			});
			// 进程已重建：清掉「已关闭」记录，并按主进程的新状态刷新诊断（新进程若再次警告会重新提示；迟到的事件会由事件处理器补上）。
			setDismissedRuntimeDiagnostics((dismissed) => {
				const next = { ...dismissed };
				delete next[slot.currentInstanceId!];
				return next;
			});
			const diagnostics = await window.codepiddy.getAgentRuntimeDiagnostics({
				agentInstanceId: slot.currentInstanceId,
				projectId: project.id,
				workItemId: selectedWorkItem.id,
				role: slot.role,
			});
			setAgentRuntimeDiagnostics((current) => ({ ...current, [slot.currentInstanceId!]: diagnostics }));
		} catch (caught) {
			setError(clientErrorMessage(caught, "重新连接 Pi 失败"));
		} finally {
			setBusy(false);
		}
	}

	async function resetSelectedAgent(): Promise<void> {
		if (!project || !resetAgentDialog) return;
		const { workItem, slot } = resetAgentDialog;
		const oldAgentId = slot.currentInstanceId;
		if (!oldAgentId) return;
		setBusy(true);
		setError(null);
		try {
			const nextProject = await window.codepiddy.resetAgent({
				agentInstanceId: oldAgentId,
				projectRoot: project.rootPath,
				projectId: project.id,
				workItemId: workItem.id,
				workItemDirectory: workItem.directoryPath,
				lane: workItem.lane,
				role: slot.role,
			});
			setProject(nextProject);
			setTranscripts((current) => {
				const next = { ...current };
				delete next[oldAgentId];
				return next;
			});
			setDrafts((current) =>
				Object.fromEntries(
					Object.entries(current).filter(([key]) => key !== oldAgentId && !key.startsWith(`${oldAgentId}\u0000`)),
				),
			);
			setImageAttachments((current) =>
				Object.fromEntries(
					Object.entries(current).filter(([key]) => key !== oldAgentId && !key.startsWith(`${oldAgentId}\u0000`)),
				),
			);
			setModelSelections((current) => {
				const next = { ...current };
				delete next[oldAgentId];
				return next;
			});
			setAgentSessionSnapshots((current) => {
				const next = { ...current };
				delete next[oldAgentId];
				return next;
			});
			setResetAgentDialog(null);
			setAgentActionsOpen(null);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "重置 Agent 失败");
		} finally {
			setBusy(false);
		}
	}

	async function respondToExtensionDialog(response: {
		value?: string;
		confirmed?: boolean;
		cancelled?: true;
	}): Promise<void> {
		if (!extensionDialog || !("codepiddy" in window)) return;
		const current = extensionDialog;
		if (extensionUiResponsesInFlight.current.has(current.requestId)) return;
		extensionUiResponsesInFlight.current.add(current.requestId);
		setExtensionDialog(null);
		try {
			const locator = {
				agentInstanceId: current.agentInstanceId,
				projectId: current.projectId,
				workItemId: current.workItemId,
				role: current.role,
			};
			await window.codepiddy.respondToExtensionUi({
				...locator,
				requestId: current.requestId,
				...response,
			});
			let nextRequest: PendingExtensionUiRequest | null = null;
			try {
				nextRequest = await window.codepiddy.getPendingExtensionUiRequest(locator);
			} catch {}
			setPendingExtensionUiRequests((requests) => {
				const next = { ...requests };
				const remaining = removePendingExtensionRequest(next[current.agentInstanceId], current.requestId);
				if (nextRequest) next[current.agentInstanceId] = appendPendingExtensionRequest(remaining, nextRequest);
				else if (remaining.length > 0) next[current.agentInstanceId] = remaining;
				else delete next[current.agentInstanceId];
				return next;
			});
			setDeferredExtensionUiAgentId((agentId) => (agentId === current.agentInstanceId ? null : agentId));
			if (nextRequest) setExtensionDialog(extensionDialogFromRequest(nextRequest));
			updateAgentStatus(
				{
					...locator,
					event: {},
				},
				nextRequest ? "waiting" : "running",
			);
		} catch (caught) {
			const message = caught instanceof Error ? caught.message : String(caught);
			if (!/request is no longer active|Agent process is not active/i.test(message)) {
				setExtensionDialog(current);
				setError(clientErrorMessage(caught, "提交扩展响应失败"));
			}
		} finally {
			extensionUiResponsesInFlight.current.delete(current.requestId);
		}
	}

	useLayoutEffect(() => {
		if (!modelPickerAgentId) {
			modelPickerInitializedRef.current = null;
			return;
		}
		if (modelPickerInitializedRef.current === modelPickerAgentId) return;
		const currentSelection = modelSelections[modelPickerAgentId];
		if (!currentSelection) return;
		const currentIndex = currentSelection
			? modelPickerOptions.findIndex(
					(model) => model.provider === currentSelection.model.provider && model.id === currentSelection.model.id,
				)
			: -1;
		const nextIndex = currentIndex >= 0 && !modelSearch ? currentIndex : 0;
		modelPickerSelectedIndexRef.current = nextIndex;
		modelPickerKeyboardScrollRef.current = true;
		modelPickerInitializedRef.current = modelPickerAgentId;
		setModelPickerSelectedIndex(nextIndex);
		modelSearchInputRef.current?.focus();
	}, [modelPickerAgentId, modelPickerOptions, modelSearch, modelSelections]);

	useEffect(() => {
		if (!modelPickerAgentId) return;
		// 之前模型选择器是居中对话框，靠一层全屏遮罩按钮来点外面关闭。
		// 改成贴着模型名向上弹的抽屉之后没有遮罩了，改成监听 document 上的
		// mousedown：点在抽屉和触发按钮之外才算关，点抽屉内部（搜索框、滚动）不算。
		const onPointerDown = (event: MouseEvent): void => {
			const target = event.target as Node;
			if (modelPickerRef.current?.contains(target)) return;
			if ((target as HTMLElement).closest?.(".model-picker-anchor")) return;
			setModelPickerAgentId(null);
			setModelSearch("");
		};
		document.addEventListener("mousedown", onPointerDown);
		return () => document.removeEventListener("mousedown", onPointerDown);
	}, [modelPickerAgentId]);

	useEffect(() => {
		if (!agentActionsOpen) return;
		const root = agentActionsMenuRef.current;
		const frame = window.requestAnimationFrame(() => {
			root?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
		});
		const closeOnOutside = (event: PointerEvent): void => {
			if (root?.contains(event.target as Node)) return;
			setAgentActionsOpen(null);
		};
		const handleMenuKeys = (event: KeyboardEvent): void => {
			if (event.defaultPrevented || !root) return;
			if (event.key === "Escape") {
				event.preventDefault();
				setAgentActionsOpen(null);
				agentActionsTriggerRef.current?.focus();
				return;
			}
			if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
			const items = [...root.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')];
			if (items.length === 0) return;
			event.preventDefault();
			const current = items.indexOf(document.activeElement as HTMLElement);
			const delta = event.key === "ArrowDown" ? 1 : -1;
			const next = (current + delta + items.length) % items.length;
			items[next]?.focus();
		};
		document.addEventListener("pointerdown", closeOnOutside);
		document.addEventListener("keydown", handleMenuKeys);
		return () => {
			window.cancelAnimationFrame(frame);
			document.removeEventListener("pointerdown", closeOnOutside);
			document.removeEventListener("keydown", handleMenuKeys);
		};
	}, [agentActionsOpen]);

	useEffect(() => {
		if (!modelPickerAgentId || !modelPickerKeyboardScrollRef.current) return;
		const selected = modelListRef.current?.querySelector<HTMLElement>(
			`[data-model-index="${modelPickerSelectedIndex}"]`,
		);
		selected?.scrollIntoView({ block: "nearest" });
	}, [modelPickerAgentId, modelPickerSelectedIndex]);

	useEffect(() => {
		writeTranscriptThinkingDisplayMode(thinkingDisplayMode);
	}, [thinkingDisplayMode]);

	useEffect(() => {
		writeTranscriptSmoothStreaming(smoothStreaming);
	}, [smoothStreaming]);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent): void => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if (extensionDialog) return;
			if (piSessionRenameTarget) {
				setPiSessionRenameTarget(null);
			} else if (piSessionDeleteTarget) {
				setPiSessionDeleteTarget(null);
			} else if (sessionStatsDialog) {
				setSessionStatsDialog(null);
			} else if (sessionShareDialog) {
				if (!sessionShareBusy) setSessionShareDialog(null);
			} else if (piSessionCwdDialog) {
				if (!piSessionCwdBusy) setPiSessionCwdDialog(null);
			} else if (projectTrustPromptOpen) {
				setProjectTrustPromptOpen(false);
			} else if (modelPickerAgentId) {
				setModelPickerAgentId(null);
				setModelSearch("");
			} else if (sessionPanel) setSessionPanel(null);
			else if (shellRestartDialog) setShellRestartDialog(false);
			else if (resetAgentDialog) setResetAgentDialog(null);
			else if (writeLeaseDialog) setWriteLeaseDialog(null);
			else if (selection.type === "agent" && selectedWorkItem) {
				const slot = selectedWorkItem.agentSlots.find((candidate) => candidate.role === selection.role);
				const agentId = slot?.currentInstanceId;
				if (
					slot &&
					agentId &&
					(slot.status === "running" || slot.status === "waiting" || agentActivities[agentId])
				) {
					event.preventDefault();
					void abortAgent(slot);
				}
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [
		agentActivities,
		extensionDialog,
		modelPickerAgentId,
		piSessionRenameTarget,
		piSessionDeleteTarget,
		piSessionCwdBusy,
		piSessionCwdDialog,
		projectTrustPromptOpen,
		resetAgentDialog,
		selectedWorkItem,
		selection,
		sessionPanel,
		sessionStatsDialog,
		sessionShareDialog,
		sessionShareBusy,
		shellRestartDialog,
		writeLeaseDialog,
		abortAgent,
	]);

	// Ctrl+O：切换当前会话全部工具卡展开态（对齐 Pi TUI toolOutputExpanded），按会话持久化
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent): void => {
			if (!event.ctrlKey || event.altKey || event.key.toLowerCase() !== "o") return;
			if (selection.type !== "agent") return;
			const slot = selectedWorkItem?.agentSlots.find((candidate) => candidate.role === selection.role);
			const agentId = slot?.currentInstanceId;
			const sessionId =
				((agentId ? agentSessionSnapshots[agentId]?.sessionId : undefined) ?? selectedPiSessionIdRef.current) ||
				"pending";
			if (!agentId) return;
			event.preventDefault();
			const next = !(readToolOutputExpanded(sessionId) ?? false);
			writeToolOutputExpanded(sessionId, next);
			// 与 Pi setToolsExpanded 一致：全局切换覆盖所有人工展开/收起。以前人工 pin（手动点过的卡）
			// 优先级高于全局覆盖，按 Ctrl+O 会对这些卡完全没反应，而且覆盖被持久化后完成态自动折叠
			// 也被绕开、整段坏掉。这里切换时清掉本会话全部人工披露状态，只保留全局覆盖键；
			// 之后手动点某张卡重新 pin，只影响那一张，下一次 Ctrl+O 再统一覆盖。
			clearTranscriptDisclosuresExcept(sessionId, TOOL_OUTPUT_EXPANDED_DISCLOSURE_KEY);
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [agentSessionSnapshots, selectedWorkItem, selection]);

	async function openSettings(section: SettingsSectionId = "runtime"): Promise<void> {
		settingsContentRef.current?.scrollTo({ top: 0 });
		setSettingsSection(section);
		setSelection({ type: "settings" });
		if (demoMode || !("codepiddy" in window)) return;
		const [status, piRuntime] = await Promise.all([
			window.codepiddy.getSettingsStatus(),
			window.codepiddy.getPiRuntimeStatus(),
		]);
		setSettingsStatus(status);
		setShellCommandPrefix(status.shellCommandPrefix ?? "");
		setShellCommandPrefixError(null);
		setPiRuntimeStatus(piRuntime);
	}

	/**
	 * `/thinking` 不带参数时循环到下一档。
	 *
	 * 以前这里是打开模型弹窗，因为强度那排按钮就住在弹窗里。弹窗移除强度之后，
	 * 再打开它就变成「打开模型选择器却什么都改不了」的死命令，所以改成循环 ——
	 * 和滑块控件表达的是同一个心智模型：强度是个可以连续往上调的量。
	 */
	async function cycleThinking(slot: AgentSlotSummary): Promise<void> {
		const agentId = slot.currentInstanceId;
		if (!agentId) return;
		const selection = modelSelections[agentId];
		const levels = selection?.availableThinkingLevels ?? [];
		if (levels.length === 0) {
			setError("当前模型不支持思考强度");
			return;
		}
		const index = selection ? levels.indexOf(selection.thinkingLevel) : -1;
		const next = levels[(index + 1) % levels.length];
		if (!next) return;
		const from = selection?.thinkingLevel;
		if (!(await chooseThinking(slot, next))) return;
		updateTranscript(agentId, (items) => [
			...items,
			{
				id: crypto.randomUUID(),
				type: "system",
				text: `思考强度：${from ? thinkingLevelLabel(from) : "未设置"} → ${thinkingLevelLabel(next)}`,
				createdAt: new Date().toISOString(),
			},
		]);
	}

	async function saveShellPath(value: string): Promise<void> {
		if (!("codepiddy" in window)) return;
		try {
			setSettingsStatus(await window.codepiddy.saveShellPath(value));
			setShellPath("");
			setShellRestartDialog(true);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "保存 Shell 路径失败");
		}
	}

	async function saveShellCommandPrefix(value: string): Promise<void> {
		if (!("codepiddy" in window) || shellCommandPrefixSaving) return;
		setShellCommandPrefixSaving(true);
		setShellCommandPrefixError(null);
		try {
			const next = await window.codepiddy.saveShellCommandPrefix(value);
			setSettingsStatus(next);
			setShellCommandPrefix(next.shellCommandPrefix ?? "");
			showSettingsToast(await refreshAfterShellCommandChange(), "success");
		} catch (caught) {
			setShellCommandPrefixError(caught instanceof Error ? caught.message : "保存 Shell 命令前缀失败");
		} finally {
			setShellCommandPrefixSaving(false);
		}
	}

	async function updateCacheWarmingSettings(patch: Partial<CacheWarmingSettings>): Promise<void> {
		if (!("codepiddy" in window) || cacheWarmingSaving) return;
		const previous = settingsStatus;
		if (!previous) return;
		const next: CacheWarmingSettings = { ...previous.cacheWarming, ...patch };
		setSettingsStatus({ ...previous, cacheWarming: next });
		setCacheWarmingSaving(true);
		try {
			setSettingsStatus(await window.codepiddy.saveCacheWarmingSettings(next));
		} catch (caught) {
			setSettingsStatus(previous);
			showSettingsToast(caught instanceof Error ? caught.message : "保存缓存预热设置失败", "error");
		} finally {
			setCacheWarmingSaving(false);
		}
	}

	async function updatePiNoticesSettings(patch: Partial<PiNoticesSettings>): Promise<void> {
		if (!("codepiddy" in window) || cacheWarmingSaving) return;
		const previous = settingsStatus;
		if (!previous) return;
		const next: PiNoticesSettings = { ...previous.notices, ...patch };
		setSettingsStatus({ ...previous, notices: next });
		setCacheWarmingSaving(true);
		try {
			setSettingsStatus(await window.codepiddy.savePiNoticesSettings(next));
		} catch (caught) {
			setSettingsStatus(previous);
			showSettingsToast(caught instanceof Error ? caught.message : "保存 Pi 通知设置失败", "error");
		} finally {
			setCacheWarmingSaving(false);
		}
	}

	async function updateBlockImagesSettings(nextBlocked: boolean): Promise<void> {
		if (!("codepiddy" in window) || cacheWarmingSaving) return;
		const previous = settingsStatus;
		if (!previous) return;
		setSettingsStatus({ ...previous, blockImages: nextBlocked });
		setCacheWarmingSaving(true);
		try {
			setSettingsStatus(await window.codepiddy.saveBlockImages(nextBlocked));
		} catch (caught) {
			setSettingsStatus(previous);
			showSettingsToast(caught instanceof Error ? caught.message : "保存图片发送设置失败", "error");
		} finally {
			setCacheWarmingSaving(false);
		}
	}

	async function updateHideThinkingBlockSettings(next: boolean): Promise<void> {
		if (!("codepiddy" in window) || cacheWarmingSaving) return;
		const previous = settingsStatus;
		if (!previous) return;
		setSettingsStatus({ ...previous, hideThinkingBlock: next });
		setCacheWarmingSaving(true);
		try {
			setSettingsStatus(await window.codepiddy.saveHideThinkingBlock(next));
		} catch (caught) {
			setSettingsStatus(previous);
			showSettingsToast(caught instanceof Error ? caught.message : "保存思考块设置失败", "error");
		} finally {
			setCacheWarmingSaving(false);
		}
	}

	async function updateRetrySettings(next: RetrySettings): Promise<void> {
		if (!("codepiddy" in window) || cacheWarmingSaving) return;
		const previous = settingsStatus;
		if (!previous) return;
		setSettingsStatus({ ...previous, retry: next });
		setCacheWarmingSaving(true);
		try {
			setSettingsStatus(await window.codepiddy.saveRetrySettings(next));
		} catch (caught) {
			setSettingsStatus(previous);
			showSettingsToast(caught instanceof Error ? caught.message : "保存重试设置失败", "error");
		} finally {
			setCacheWarmingSaving(false);
		}
	}

	async function openModelPicker(slot: AgentSlotSummary): Promise<void> {
		if (!project || !selectedWorkItem || !slot.currentInstanceId) return;
		// 点一下打开、再点一下收回。之前是居中对话框（有遮罩兜底关闭），
		// 改成贴着按钮的抽屉之后必须自己做这个切换。
		if (modelPickerAgentId === slot.currentInstanceId) {
			setModelPickerAgentId(null);
			setModelSearch("");
			return;
		}
		setModelPickerAgentId(slot.currentInstanceId);
		setModelSearch("");
		if (demoMode || !("codepiddy" in window)) return;
		// 已经有 selection 就直接开抽屉，把刷新放到后台做，不要顺手把工具栏禁用掉：
		// modelPickerBusy 会同时禁用思考强度按钮，disabled 一帧会让它换一套外观，
		// 用户看到的是「点模型按钮时右边闪一下」。
		if (!modelSelections[slot.currentInstanceId]) setModelPickerBusy(true);
		setError(null);
		try {
			const selection = await window.codepiddy.getAgentModelSelection({
				agentInstanceId: slot.currentInstanceId,
				projectId: project.id,
				workItemId: selectedWorkItem.id,
				role: slot.role,
			});
			setModelSelections((current) => ({ ...current, [slot.currentInstanceId!]: selection }));
		} catch (caught) {
			setError(clientErrorMessage(caught, "读取 Pi 模型失败"));
		} finally {
			setModelPickerBusy(false);
		}
	}

	async function chooseModel(slot: AgentSlotSummary, provider: string, modelId: string): Promise<boolean> {
		if (!project || !selectedWorkItem || !slot.currentInstanceId) return false;
		if (demoMode) {
			const current = modelSelections[slot.currentInstanceId];
			const model = current?.availableModels.find(
				(candidate) => candidate.provider === provider && candidate.id === modelId,
			);
			if (!current || !model) return false;
			setModelSelections((selections) => ({ ...selections, [slot.currentInstanceId!]: { ...current, model } }));
			setAgentRuntimeDiagnostics((diagnostics) => ({ ...diagnostics, [slot.currentInstanceId!]: [] }));
			setDismissedRuntimeDiagnostics((dismissed) => {
				const next = { ...dismissed };
				delete next[slot.currentInstanceId!];
				return next;
			});
			setModelPickerAgentId(null);
			setModelSearch("");
			return true;
		}
		if (!("codepiddy" in window)) return false;
		setModelPickerBusy(true);
		setError(null);
		try {
			const nextSelection = await window.codepiddy.setAgentModel({
				agentInstanceId: slot.currentInstanceId,
				projectId: project.id,
				workItemId: selectedWorkItem.id,
				role: slot.role,
				provider,
				modelId,
			});
			setModelSelections((current) => ({ ...current, [slot.currentInstanceId!]: nextSelection }));
			setAgentRuntimeDiagnostics((diagnostics) => ({ ...diagnostics, [slot.currentInstanceId!]: [] }));
			setDismissedRuntimeDiagnostics((dismissed) => {
				const next = { ...dismissed };
				delete next[slot.currentInstanceId!];
				return next;
			});
			void refreshAgentSessionSnapshot({
				agentInstanceId: slot.currentInstanceId,
				projectId: project.id,
				workItemId: selectedWorkItem.id,
				role: slot.role,
			});
			setModelPickerAgentId(null);
			setModelSearch("");
			return true;
		} catch (caught) {
			setError(clientErrorMessage(caught, "切换模型失败"));
			return false;
		} finally {
			setModelPickerBusy(false);
		}
	}

	async function chooseThinking(slot: AgentSlotSummary, level: string): Promise<boolean> {
		if (!project || !selectedWorkItem || !slot.currentInstanceId) return false;
		if (demoMode) {
			const current = modelSelections[slot.currentInstanceId];
			if (!current?.availableThinkingLevels.includes(level)) return false;
			setModelSelections((selections) => ({
				...selections,
				[slot.currentInstanceId!]: { ...current, thinkingLevel: level },
			}));
			return true;
		}
		if (!("codepiddy" in window)) return false;
		setModelPickerBusy(true);
		setError(null);
		try {
			const nextSelection = await window.codepiddy.setAgentThinking({
				agentInstanceId: slot.currentInstanceId,
				projectId: project.id,
				workItemId: selectedWorkItem.id,
				role: slot.role,
				level,
			});
			setModelSelections((current) => ({ ...current, [slot.currentInstanceId!]: nextSelection }));
			return true;
		} catch (caught) {
			setError(clientErrorMessage(caught, "切换 Thinking Level 失败"));
			return false;
		} finally {
			setModelPickerBusy(false);
		}
	}

	function renderMainContent() {
		if (selection.type === "settings") {
			return (
				<Suspense fallback={<StateBlock tone="loading" title="正在加载设置…" />}>
					<div className="settings-page">
						<aside className="settings-nav" aria-label="设置分类">
							{SETTINGS_NAV.map((group) => (
								<div className="settings-nav-group" key={group.label}>
									<span className="settings-nav-label">{group.label}</span>
									{group.items.map((item) => (
										<button
											key={item.id}
											type="button"
											className={`settings-nav-item${settingsSection === item.id ? " active" : ""}`}
											onClick={() => {
												settingsContentRef.current?.scrollTo({ top: 0 });
												setSettingsSection(item.id);
											}}
										>
											<AppIcon name={item.icon} size={14} />
											<span>{item.label}</span>
										</button>
									))}
								</div>
							))}
						</aside>
						<div className="settings-content" ref={settingsContentRef}>
							<section className="settings-card pi-runtime-card" hidden={settingsSection !== "runtime"}>
								<div className="settings-card-heading">
									<div>
										<h2>Pi 运行时</h2>
									</div>
								</div>
								<div className="settings-runtime-grid">
									<div>
										<span>当前运行</span>
										<strong>{piRuntimeStatus ? `v${piRuntimeStatus.runningVersion}` : "—"}</strong>
									</div>
									<div>
										<span>客户端内置</span>
										<strong>{piRuntimeStatus ? `v${piRuntimeStatus.bundledVersion}` : "—"}</strong>
									</div>
								</div>
							</section>
							{project ? (
								<div className="settings-section-slot" hidden={settingsSection !== "runtime"}>
									<ProjectTrustSettings
										status={projectTrustStatus}
										busy={projectTrustBusy}
										onRefresh={() => void refreshProjectTrust()}
										onSet={(decision, includeParent) => void setProjectTrust(decision, includeParent)}
									/>
									<section className="settings-card">
										<div className="settings-card-heading">
											<div>
												<h2>图片发送</h2>
											</div>
										</div>
										<div className="settings-field">
											<span>图片</span>
											<div className="cache-warming-checkbox-group">
												<SettingsCheckbox
													className="cache-warming-checkbox"
													checked={!(settingsStatus?.blockImages ?? false)}
													disabled={cacheWarmingSaving}
													onChange={(checked) => void updateBlockImagesSettings(!checked)}
												>
													发送图片给模型（Pi images.blockImages）
												</SettingsCheckbox>
											</div>
										</div>
									</section>
									<section className="settings-card">
										<div className="settings-card-heading">
											<div>
												<h2>网络重试</h2>
											</div>
											<div className="settings-status">{cacheWarmingSaving ? "保存中" : "已保存"}</div>
										</div>
										<div className="settings-field">
											<span>重试</span>
											<SettingsCheckbox
												checked={settingsStatus?.retry.enabled ?? true}
												disabled={cacheWarmingSaving || !settingsStatus}
												onChange={(checked) =>
													settingsStatus &&
													void updateRetrySettings({ ...settingsStatus.retry, enabled: checked })
												}
											>
												启用重试（Pi retry.enabled）
											</SettingsCheckbox>
										</div>
										<label className="settings-field">
											<span>最大重试次数</span>
											<input
												key={`retry-max-${settingsStatus?.retry.maxRetries ?? 3}`}
												type="number"
												min={0}
												defaultValue={settingsStatus?.retry.maxRetries ?? 3}
												disabled={cacheWarmingSaving || !settingsStatus}
												onBlur={(event) => {
													const value = Number.parseInt(event.currentTarget.value, 10);
													if (
														settingsStatus &&
														Number.isInteger(value) &&
														value >= 0 &&
														value !== settingsStatus.retry.maxRetries
													)
														void updateRetrySettings({ ...settingsStatus.retry, maxRetries: value });
												}}
											/>
										</label>
										<label className="settings-field">
											<span>基础延迟（毫秒）</span>
											<input
												key={`retry-base-${settingsStatus?.retry.baseDelayMs ?? 2000}`}
												type="number"
												min={0}
												defaultValue={settingsStatus?.retry.baseDelayMs ?? 2000}
												disabled={cacheWarmingSaving || !settingsStatus}
												onBlur={(event) => {
													const value = Number.parseInt(event.currentTarget.value, 10);
													if (
														settingsStatus &&
														Number.isInteger(value) &&
														value >= 0 &&
														value !== settingsStatus.retry.baseDelayMs
													)
														void updateRetrySettings({ ...settingsStatus.retry, baseDelayMs: value });
												}}
											/>
										</label>
										<label className="settings-field">
											<span>最大延迟（毫秒）</span>
											<input
												key={`retry-maxdelay-${settingsStatus?.retry.maxAgentDelayMs ?? 60000}`}
												type="number"
												min={0}
												defaultValue={settingsStatus?.retry.maxAgentDelayMs ?? 60000}
												disabled={cacheWarmingSaving || !settingsStatus}
												onBlur={(event) => {
													const value = Number.parseInt(event.currentTarget.value, 10);
													if (
														settingsStatus &&
														Number.isInteger(value) &&
														value >= 0 &&
														value !== settingsStatus.retry.maxAgentDelayMs
													)
														void updateRetrySettings({ ...settingsStatus.retry, maxAgentDelayMs: value });
												}}
											/>
										</label>
									</section>
								</div>
							) : null}
							<section className="settings-card" hidden={settingsSection !== "cache-warming"}>
								<div className="settings-card-heading">
									<div>
										<h2>缓存预热</h2>
									</div>
									<div className="settings-status">{cacheWarmingSaving ? "保存中" : "已保存"}</div>
								</div>
								<div className="settings-field">
									<span>预热模式</span>
									<SelectMenu
										label="缓存预热模式"
										value={settingsStatus?.cacheWarming.mode ?? "streaming"}
										options={[
											{
												value: "off",
												label: "关闭",
												description: "不主动预热，缓存过期后按正常 cache miss 计费",
											},
											{
												value: "streaming",
												label: "仅运行中",
												description: "Agent 运行时续缓存，你空闲时不产生请求",
											},
											{
												value: "idle",
												label: "运行中 + 空闲",
												description: "空闲时只要继续续缓存仍然划算就预热",
											},
										]}
										onChange={(value) => void updateCacheWarmingSettings({ mode: value as CacheWarmingMode })}
									/>
								</div>
								<div className="settings-field">
									<span>转录通知</span>
									<div className="cache-warming-checkbox-group">
										<SettingsCheckbox
											className="cache-warming-checkbox"
											checked={settingsStatus?.notices.cacheMisses ?? false}
											disabled={cacheWarmingSaving}
											onChange={(checked) => void updatePiNoticesSettings({ cacheMisses: checked })}
										>
											缓存未命中
										</SettingsCheckbox>
										<SettingsCheckbox
											className="cache-warming-checkbox"
											checked={settingsStatus?.notices.cacheWarming ?? false}
											disabled={cacheWarmingSaving}
											onChange={(checked) => void updatePiNoticesSettings({ cacheWarming: checked })}
										>
											缓存预热成本
										</SettingsCheckbox>
										<SettingsCheckbox
											className="cache-warming-checkbox"
											checked={settingsStatus?.notices.compactionCosts ?? false}
											disabled={cacheWarmingSaving}
											onChange={(checked) => void updatePiNoticesSettings({ compactionCosts: checked })}
										>
											压缩与分支摘要成本
										</SettingsCheckbox>
										<SettingsCheckbox
											className="cache-warming-checkbox"
											checked={settingsStatus?.notices.reasoningDrops ?? false}
											disabled={cacheWarmingSaving}
											onChange={(checked) => void updatePiNoticesSettings({ reasoningDrops: checked })}
										>
											Provider 丢弃推理内容
										</SettingsCheckbox>
									</div>
								</div>
							</section>
							<div className="settings-section-slot" hidden={settingsSection !== "compaction"}>
								<CompactionSettingsPanel
									settings={settingsStatus?.contextCompaction ?? null}
									projectRoot={project?.rootPath ?? null}
									onStatusChange={setSettingsStatus}
								/>
							</div>
							<section className="settings-card" hidden={settingsSection !== "shell"}>
								<div className="settings-card-heading">
									<div>
										<h2>Shell</h2>
									</div>
									<div className="settings-status">
										{settingsStatus?.shellPath ? "Bash 已配置" : "自动探测"}
									</div>
								</div>
								<form
									className="settings-shell-block"
									onSubmit={(event) => {
										event.preventDefault();
										if (shellPath.trim()) void saveShellPath(shellPath);
									}}
								>
									<div>
										<strong>Bash 可执行文件</strong>
									</div>
									{settingsStatus?.shellPath ? (
										<code className="settings-shell-current">{settingsStatus.shellPath}</code>
									) : null}
									<input
										type="text"
										value={shellPath}
										onChange={(event) => setShellPath(event.target.value)}
										placeholder="留空自动探测，或填 bash.exe 完整路径"
									/>
									<div className="settings-actions">
										<button className="primary-button" type="submit" disabled={shellPath.trim().length === 0}>
											保存
										</button>
										<button
											className="secondary-button"
											type="button"
											disabled={!settingsStatus?.shellPath}
											onClick={() => void saveShellPath("")}
										>
											清除
										</button>
									</div>
								</form>
								<div className="settings-shell-block">
									<div>
										<strong>命令前缀</strong>
									</div>
									<div className="settings-field">
										<span>shellCommandPrefix</span>
										<textarea
											rows={4}
											spellCheck={false}
											value={shellCommandPrefix}
											onChange={(event) => {
												setShellCommandPrefix(event.target.value);
												setShellCommandPrefixError(null);
											}}
											onKeyDown={(event) => {
												if (
													event.key === "Enter" &&
													(event.ctrlKey || event.metaKey) &&
													!event.nativeEvent.isComposing &&
													!shellCommandPrefixSaving &&
													shellCommandPrefix.trim()
												) {
													event.preventDefault();
													void saveShellCommandPrefix(shellCommandPrefix);
												}
											}}
											placeholder={"例如：\nshopt -s expand_aliases\nsource ~/.bashrc"}
										/>
									</div>
									<div className="settings-actions">
										<button
											className="primary-button"
											type="button"
											disabled={shellCommandPrefixSaving || shellCommandPrefix.trim().length === 0}
											onClick={() => void saveShellCommandPrefix(shellCommandPrefix)}
										>
											{shellCommandPrefixSaving ? "保存中…" : "保存前缀"}
										</button>
										<button
											className="secondary-button"
											type="button"
											disabled={shellCommandPrefixSaving || !settingsStatus?.shellCommandPrefix}
											onClick={() => void saveShellCommandPrefix("")}
										>
											清除
										</button>
									</div>
									{shellCommandPrefixError ? (
										<StateBlock compact tone="error" title={shellCommandPrefixError} />
									) : null}
								</div>
							</section>
							<div className="settings-section-slot" hidden={settingsSection !== "codemode"}>
								<CodemodeSettingsPanel
									settings={settingsStatus?.codemode ?? null}
									onStatusChange={setSettingsStatus}
								/>
							</div>
							<div className="settings-section-slot" hidden={settingsSection !== "tools"}>
								<ToolSettingsPanel
									settings={settingsStatus?.tools ?? null}
									projectRoot={project?.rootPath ?? null}
									activeAgent={activeAgentLocator ?? lastActiveAgentLocatorRef.current}
									onStatusChange={setSettingsStatus}
									onOpenMcp={() => setSettingsSection("mcp")}
									onSaved={refreshAfterToolChange}
								/>
							</div>
							<div className="settings-section-slot" hidden={settingsSection !== "diagnostics"}>
								<DiagnosticsSettings
									projectRoot={project?.rootPath ?? null}
									activeAgent={activeAgentLocator ?? lastActiveAgentLocatorRef.current}
									uiError={error}
									collectLocalStats={() => {
										let transcriptItems = 0;
										let transcriptBytesApprox = 0;
										for (const items of Object.values(transcripts)) {
											transcriptItems += items.length;
											for (const item of items) {
												if ("text" in item && typeof item.text === "string") {
													transcriptBytesApprox += item.text.length * 2;
												}
												if (item.type === "assistant") {
													transcriptBytesApprox += (item.thinking?.length ?? 0) * 2;
												}
												if (item.type === "user") {
													for (const image of item.images ?? []) {
														transcriptBytesApprox += Math.round(image.data.length * 0.75);
													}
												}
											}
										}
										return {
											retainedAgents: retainedAgentIds.length,
											transcriptAgents: Object.keys(transcripts).length,
											transcriptItems,
											transcriptBytesApprox,
											imageCacheEntries: cachedImageCount(),
										};
									}}
								/>
							</div>
							<div className="settings-section-slot" hidden={settingsSection !== "skills"}>
								<NativeSkillSettings projectRoot={project?.rootPath ?? null} />
							</div>
							<div className="settings-section-slot" hidden={settingsSection !== "prompts"}>
								<PromptTemplateSettings
									projectRoot={project?.rootPath ?? null}
									onUseTemplate={insertPromptTemplate}
									onConfigChanged={refreshAfterPromptTemplateChange}
								/>
							</div>
							<div className="settings-section-slot" hidden={settingsSection !== "packages"}>
								<PiPackageSettings
									projectRoot={project?.rootPath ?? null}
									onConfigChanged={refreshAfterPiPackageChange}
								/>
							</div>
							<section className="settings-card" hidden={settingsSection !== "transcript"}>
								<div className="settings-card-heading">
									<div>
										<h2>消息页</h2>
									</div>
									<div className="settings-status">本机设置</div>
								</div>
								<div className="settings-field">
									<span>思考显示</span>
									<SelectMenu
										label="思考显示模式"
										value={thinkingDisplayMode}
										options={[
											{ value: "compact", label: "简洁", description: "思考过程默认折叠，按需展开" },
											{ value: "detailed", label: "详细", description: "思考过程默认展开显示" },
										]}
										onChange={(value) => setThinkingDisplayMode(normalizeThinkingDisplayMode(value))}
									/>
								</div>
								<SettingsCheckbox
									checked={settingsStatus?.hideThinkingBlock ?? false}
									disabled={cacheWarmingSaving}
									onChange={(checked) => void updateHideThinkingBlockSettings(checked)}
								>
									<strong>隐藏思考块（Pi hideThinkingBlock）</strong>
								</SettingsCheckbox>
								<SettingsCheckbox checked={smoothStreaming} onChange={(checked) => setSmoothStreaming(checked)}>
									<strong>平滑流式输出</strong>
								</SettingsCheckbox>
							</section>

							<div className="settings-section-slot" hidden={settingsSection !== "providers"}>
								<ProviderSettings
									refreshToken={providerSettingsRefreshToken}
									onOpenAuth={(mode, providerId) => void openAuthDialog(mode, providerId, "provider")}
									onProvidersChanged={() => void refreshAfterProviderChange("Provider 配置已更新")}
								/>
								<ModelScopeSettings
									projectRoot={project?.rootPath ?? null}
									activeAgent={activeAgentLocator}
									refreshToken={providerSettingsRefreshToken}
									onSelectionChange={handleModelScopeSelectionChange}
								/>
								<ModelCatalogSettings
									projectRoot={project?.rootPath ?? null}
									refreshToken={providerSettingsRefreshToken}
								/>
							</div>
							<div className="settings-section-slot" hidden={settingsSection !== "mcp"}>
								<McpSettings
									projectRoot={project?.rootPath ?? null}
									activeAgent={activeAgentLocator}
									onConfigChanged={refreshAfterMcpChange}
								/>
							</div>
							<div className="settings-section-slot" hidden={settingsSection !== "llama"}>
								<Suspense fallback={<div className="provider-empty">正在加载 llama.cpp 设置…</div>}>
									<LlamaCppSettings activeAgent={activeAgentLocator ?? lastActiveAgentLocatorRef.current} />
								</Suspense>
							</div>
							<div className="settings-section-slot" hidden={settingsSection !== "share"}>
								<ShareSettings
									refreshToken={providerSettingsRefreshToken}
									onOpenAuth={(mode, providerId) => void openAuthDialog(mode, providerId, "share")}
									onOpenUrl={openExternalLink}
								/>
							</div>
						</div>
					</div>
				</Suspense>
			);
		}

		if (piSessionSwitchingId) {
			return (
				<div className="agent-pane session-switch-screen" aria-busy="true">
					<SessionSwitchLoading />
				</div>
			);
		}
		if (!project || selection.type === "welcome" || selection.type === "project") {
			return (
				<PiReadyScreen
					projectName={project?.name ?? null}
					busy={busy || piSessionBusy}
					restoring={startupRestoring}
					onOpenProject={() => void openProject()}
					onCreateSession={() => void createPiSession()}
				/>
			);
		}
		if (selection.type === "agent" && selectedWorkItem) {
			const slot = selectedWorkItem.agentSlots.find((candidate) => candidate.role === selection.role);
			if (!slot) return null;
			const agentId = slot.currentInstanceId;
			const items = activeItems;
			const draftKey = agentId ? composerKeyFor(agentId) : "";
			const draft = agentId ? (drafts[draftKey] ?? "") : "";
			const attachments = agentId ? (imageAttachments[draftKey] ?? []) : [];
			const activity = agentId ? agentActivities[agentId] : undefined;
			const toolRecoveryOffer = agentId ? toolRecoveryOffers[agentId] : undefined;
			const sessionSnapshot = agentId ? agentSessionSnapshots[agentId] : undefined;
			const visibleRuntimeDiagnostics = agentId
				? (agentRuntimeDiagnostics[agentId] ?? []).filter(
						(diagnostic) =>
							!(dismissedRuntimeDiagnostics[agentId] ?? []).includes(
								`${diagnostic.source}:${diagnostic.message}`,
							),
					)
				: [];
			const canAbort = Boolean(agentId && (activity || slot.status === "running" || slot.status === "waiting"));
			const selectedPiSession = piSessions.find((session) => session.sessionId === selectedPiSessionId) ?? null;
			const { latestTurn, latestTurnToolItems } = latestTurnInfo;
			return (
				<div className="agent-pane">
					<header className="content-header">
						<div>
							<strong>{selectedPiSession ? sessionDisplayName(selectedPiSession.name) : "Pi Session"}</strong>
							<span>{project.name}</span>
						</div>
						{agentId ? (
							<div className="agent-header-actions">
								<IconButton
									label={transcriptSearch?.agentId === agentId ? "关闭会话搜索" : "搜索当前会话"}
									active={transcriptSearch?.agentId === agentId}
									onClick={() =>
										setTranscriptSearch((current) =>
											current?.agentId === agentId ? null : { agentId, query: "" },
										)
									}
								>
									<AppIcon name="search" />
								</IconButton>
								<IconButton
									label={workPanelVisible ? "隐藏文件管理器" : "显示文件管理器"}
									active={workPanelVisible}
									onClick={() => setWorkPanelVisible((current) => !current)}
								>
									<AppIcon name="panel" />
								</IconButton>
								<div className="agent-actions-menu-wrap" ref={agentActionsMenuRef}>
									<IconButton
										buttonRef={agentActionsTriggerRef}
										label="Agent 操作"
										aria-haspopup="menu"
										aria-expanded={agentActionsOpen === agentId}
										onClick={() => setAgentActionsOpen((current) => (current === agentId ? null : agentId))}
										onKeyDown={(event) => {
											if (event.key !== "ArrowDown" || agentActionsOpen === agentId) return;
											event.preventDefault();
											setAgentActionsOpen(agentId);
										}}
									>
										<AppIcon name="more" />
									</IconButton>
									{agentActionsOpen === agentId ? (
										<div className="agent-actions-menu" role="menu" aria-label="Agent 操作">
											<button
												type="button"
												role="menuitem"
												onClick={() => {
													setAgentActionsOpen(null);
													void openSessionPanel(slot);
												}}
												disabled={sessionPanelLoading}
											>
												会话树与 Fork
											</button>
											<button
												type="button"
												role="menuitem"
												onClick={() => {
													setAgentActionsOpen(null);
													const text = conversationPlainText(transcripts[agentId] ?? []);
													if (!text.trim()) {
														setSessionNotice("当前会话还没有可复制的消息");
														return;
													}
													void writeTextToClipboard(text)
														.then(() => setSessionNotice("已复制整段对话"))
														.catch(() => setSessionNotice("复制失败，请重试"));
												}}
											>
												复制整段对话
											</button>
											<button
												role="menuitem"
												type="button"
												onClick={() => {
													setAgentActionsOpen(null);
													void reconnectAgent(slot);
												}}
												disabled={busy}
											>
												重新连接 Pi
											</button>
											<button
												type="button"
												role="menuitem"
												className="danger-menu-item"
												onClick={() => {
													setAgentActionsOpen(null);
													setResetAgentDialog({ workItem: selectedWorkItem, slot });
												}}
											>
												重置运行实例
											</button>
										</div>
									) : null}
								</div>
							</div>
						) : (
							<div className="agent-header-actions">
								<button
									className="secondary-button"
									type="button"
									onClick={() => void createAgent(slot)}
									disabled={busy || !("codepiddy" in window)}
								>
									创建 Agent
								</button>
							</div>
						)}
					</header>
					{agentId && visibleRuntimeDiagnostics.length > 0 ? (
						<div className="agent-runtime-diagnostics">
							{visibleRuntimeDiagnostics.map((diagnostic) => (
								<StateBlock
									key={`${diagnostic.source}:${diagnostic.message}`}
									compact
									tone={diagnostic.level === "error" ? "error" : "warning"}
									title={diagnostic.source === "models" ? "模型配置需要修复" : "运行时警告"}
									actions={
										<IconButton
											label="关闭提示"
											onClick={() =>
												setDismissedRuntimeDiagnostics((current) => ({
													...current,
													[agentId]: [
														...new Set([
															...(current[agentId] ?? []),
															`${diagnostic.source}:${diagnostic.message}`,
														]),
													],
												}))
											}
										>
											<AppIcon name="close" />
										</IconButton>
									}
								>
									{diagnostic.message}
								</StateBlock>
							))}
						</div>
					) : null}
					{agentId ? (
						<div className="transcript-stage">
							<TranscriptMinimap items={items} onJump={jumpToTranscriptMarker} scrollRef={activeTranscriptRef} />
							<div className="conversation-column">
								<div className="transcript-panes">
									{retainedAgentIds.map((paneAgentId) => {
										const paneSlot = agentSlotIndex.get(paneAgentId);
										const paneActivity = agentActivities[paneAgentId];
										const paneSnapshot = agentSessionSnapshots[paneAgentId];
										const paneSessionId = paneSnapshot?.sessionId ?? "pending";
										const paneScrollKey = transcriptScrollKey(paneAgentId, paneSessionId);
										const paneScrollState =
											scrollPositions.current[paneScrollKey] ??
											readTranscriptScrollState(paneAgentId, paneSessionId);
										if (paneScrollState) scrollPositions.current[paneScrollKey] = paneScrollState;
										return (
											<TranscriptPane
												key={paneAgentId}
												agentId={paneAgentId}
												items={transcripts[paneAgentId] ?? EMPTY_TRANSCRIPT_ITEMS}
												activity={paneActivity}
												assistantModel={modelSelections[paneAgentId]?.model.name}
												availableModels={modelSelections[paneAgentId]?.availableModels}
												running={Boolean(paneActivity)}
												visible={paneAgentId === agentId}
												resetKey={paneSessionId}
												sessionSnapshot={paneSnapshot}
												forkingEntryId={forkingEntryId}
												onFork={(entryId) => {
													if (!paneSlot) return;
													void forkAgentSession(entryId, {
														agentInstanceId: paneAgentId,
														projectId: project.id,
														workItemId: paneSlot.workItemId,
														role: paneSlot.role,
													});
												}}
												onOpenFile={openFileInWorkPanel}
												onResolveFile={resolveMessageFileOpenable}
												onEditImage={(image) => openImageInComposer(paneAgentId, image)}
												initialOffset={
													paneScrollState && !paneScrollState.pinnedToBottom ? paneScrollState.top : null
												}
												onScrollPosition={(offset, pinnedToBottom) =>
													rememberScrollPosition(paneAgentId, paneSessionId, offset, pinnedToBottom)
												}
												onElement={handlePaneElement}
												onShowJumpChange={(show) => handleShowJumpChange(paneAgentId, show)}
												onController={(controller) => handlePaneController(paneAgentId, controller)}
												searchOpen={transcriptSearch?.agentId === paneAgentId}
												searchQuery={
													transcriptSearch?.agentId === paneAgentId ? transcriptSearch.query : ""
												}
												onSearchQueryChange={(query) =>
													setTranscriptSearch(() => ({
														agentId: paneAgentId,
														query,
													}))
												}
												onSearchClose={() =>
													setTranscriptSearch((current) =>
														current?.agentId === paneAgentId ? null : current,
													)
												}
												thinkingDisplayMode={thinkingDisplayMode}
												hideThinkingBlock={settingsStatus?.hideThinkingBlock ?? false}
												smoothStreaming={smoothStreaming}
												invocationCommands={agentCommands[paneAgentId] ?? EMPTY_AGENT_COMMANDS}
											/>
										);
									})}
								</div>
								<div className="composer-shell">
									{activeShowJump ? (
										<button
											className="jump-to-latest"
											type="button"
											onClick={() => {
												if (!agentId) return;
												paneControllersRef.current.get(agentId)?.jumpToLatest();
												setUnreadCounts((current) => ({ ...current, [agentId]: 0 }));
											}}
										>
											{activeAgentId && (unreadCounts[activeAgentId] ?? 0) > 0
												? `${unreadCounts[activeAgentId]} 条新消息`
												: "跳到最新消息"}
											<AppIcon name="arrow-up" size={14} className="jump-arrow" />
										</button>
									) : null}
									<form
										className="composer composer-stacked"
										onDragOver={(event) => {
											if (
												event.dataTransfer.types.includes("Files") ||
												event.dataTransfer.types.includes(WORKSPACE_FILES_DRAG_TYPE)
											)
												event.preventDefault();
										}}
										onDrop={(event) => {
											const workspacePaths = workspacePathsFromDrag(event.dataTransfer);
											if (workspacePaths.length > 0) {
												event.preventDefault();
												setDrafts((current) => {
													const draft = current[draftKey] ?? "";
													const separator = draft && !draft.endsWith(" ") ? " " : "";
													return {
														...current,
														[draftKey]: `${draft}${separator}${workspacePaths
															.map((path) => `@${path}`)
															.join(" ")} `,
													};
												});
												composerInputRef.current?.focus();
												return;
											}
											const files = Array.from(event.dataTransfer.files);
											if (files.length === 0) return;
											event.preventDefault();
											void addImageFiles(agentId, files);
										}}
										onSubmit={(event) => {
											event.preventDefault();
											void sendPrompt(slot);
										}}
									>
										<SlashCommandMenu
											query={draft}
											commands={agentCommands[agentId] ?? []}
											loading={agentCommandsLoading[agentId] === true}
											onSelect={(command) => setDrafts((current) => ({ ...current, [draftKey]: command }))}
											onExecute={(command) => {
												setDrafts((current) => ({ ...current, [draftKey]: "" }));
												void sendPrompt(slot, command);
											}}
										/>
										<FileMentionMenu
											query={draft}
											files={fileMatches}
											onSelect={(file) =>
												setDrafts((current) => ({
													...current,
													[draftKey]: (current[draftKey] ?? "").replace(/@[^\s]*$/, `@${file} `),
												}))
											}
										/>
										{toolRecoveryOffer ? (
											<div className="tool-recovery-offer">
												<div>
													<strong>工具失败后本轮已结束</strong>
													<span title={toolRecoveryOffer.reason}>
														{toolRecoveryOffer.toolName}：{toolRecoveryOffer.reason}
													</span>
												</div>
												<button type="button" onClick={() => void continueAfterToolFailure(slot)}>
													让 Pi 继续处理
												</button>
											</div>
										) : null}
										{attachments.length > 0 ? (
											<div className="composer-image-strip">
												{attachments.map((image) => (
													<figure key={image.id}>
														<button
															type="button"
															className="composer-image-open"
															aria-label={`编辑图片 ${image.name}`}
															title="打开图片编辑器"
															onClick={() => setEditingImageAttachment({ agentId, image })}
														>
															<img
																src={cachedImageUrl(image)}
																alt={image.name}
																decoding="async"
																onError={handleCachedImageError(image)}
															/>
															<span className="composer-image-edit-overlay">
																<AppIcon name="edit" size={13} />
																编辑
															</span>
														</button>
														<figcaption title={image.name}>{image.name}</figcaption>
														<button
															type="button"
															className="composer-image-remove"
															aria-label={`移除 ${image.name}`}
															onClick={() => removeImageAttachment(agentId, image.id)}
														>
															<AppIcon name="close" size={12} />
														</button>
													</figure>
												))}
											</div>
										) : null}
										<ComposerTextarea
											inputRef={composerInputRef}
											value={draft}
											onChange={(event) =>
												setDrafts((current) => ({ ...current, [draftKey]: event.target.value }))
											}
											onPaste={(event) => {
												const files = Array.from(event.clipboardData.files);
												if (files.length === 0) return;
												event.preventDefault();
												void addImageFiles(agentId, files);
											}}
											onKeyDown={(event) => {
												if (event.defaultPrevented || event.nativeEvent.isComposing) return;
												if (
													handleHistoryKeyDown(event, agentId, draftKey, transcripts, (id, value) =>
														setDrafts((current) => ({ ...current, [id]: value })),
													)
												) {
													return;
												}
												if (event.key === "Enter" && event.altKey) {
													event.preventDefault();
													void sendPrompt(slot, undefined, undefined, "followUp");
												}
												if (event.key === "Enter" && !event.shiftKey && !event.altKey) {
													event.preventDefault();
													void sendPrompt(slot);
												}
											}}
											placeholder="输入消息或 / 命令；Shift+Enter 换行，Alt+Enter 排队追问"
											rows={1}
										/>
										<div className="composer-toolbar">
											<div className="composer-tools">
												<input
													ref={imageInputRef}
													type="file"
													accept="image/png,image/jpeg,image/webp,image/gif"
													multiple
													hidden
													onChange={(event) => {
														void addImageFiles(agentId, Array.from(event.target.files ?? []));
														event.target.value = "";
													}}
												/>
												<button
													className="attach-button"
													type="button"
													aria-label="添加图片"
													title="添加图片，也可粘贴或拖入"
													onClick={() => imageInputRef.current?.click()}
												>
													<AppIcon name="image-plus" size={15} />
												</button>
												<div className="model-picker-anchor">
													<button
														className="model-seat"
														type="button"
														onClick={() => void openModelPicker(slot)}
													>
														{modelSelections[agentId]?.model.name ?? "选择模型"} ▾
													</button>
													{modelPickerAgentId === agentId && modelSelections[agentId]
														? (() => {
																const modelSelection = modelSelections[agentId];
																const filtered = modelPickerOptions;
																return (
																	<div
																		ref={modelPickerRef}
																		className="modal model-picker"
																		role="dialog"
																		aria-label="选择模型"
																		onKeyDown={(event) => {
																			if (event.key === "ArrowDown" && filtered.length > 0) {
																				event.preventDefault();
																				modelPickerKeyboardScrollRef.current = true;
																				setModelPickerSelectedIndex((current) => {
																					const next = (current + 1) % filtered.length;
																					modelPickerSelectedIndexRef.current = next;
																					return next;
																				});
																			} else if (event.key === "ArrowUp" && filtered.length > 0) {
																				event.preventDefault();
																				modelPickerKeyboardScrollRef.current = true;
																				setModelPickerSelectedIndex((current) => {
																					const next =
																						(current - 1 + filtered.length) % filtered.length;
																					modelPickerSelectedIndexRef.current = next;
																					return next;
																				});
																			} else if (
																				event.key === "Enter" &&
																				event.target === modelSearchInputRef.current &&
																				!modelPickerBusy
																			) {
																				const model = filtered[modelPickerSelectedIndexRef.current];
																				if (!model) return;
																				event.preventDefault();
																				void chooseModel(slot, model.provider, model.id);
																			}
																		}}
																	>
																		<input
																			ref={modelSearchInputRef}
																			value={modelSearch}
																			onChange={(event) => {
																				setModelSearch(event.target.value);
																				modelListRef.current?.scrollTo({ top: 0 });
																				modelPickerSelectedIndexRef.current = 0;
																				modelPickerKeyboardScrollRef.current = true;
																				setModelPickerSelectedIndex(0);
																			}}
																			placeholder="搜索模型"
																		/>
																		<div
																			className="model-list"
																			ref={modelListRef}
																			onWheel={() => {
																				modelPickerKeyboardScrollRef.current = false;
																			}}
																		>
																			{modelPickerSections.map((section) => (
																				<section key={section.key}>
																					<h3>{section.label}</h3>
																					{section.models.map((model) => {
																						const index =
																							modelPickerIndexById.get(
																								`${model.provider}/${model.id}`,
																							) ?? -1;
																						return (
																							<button
																								type="button"
																								className={[
																									model.id === modelSelection.model.id &&
																									model.provider ===
																										modelSelection.model.provider
																										? "selected"
																										: "",
																									index === modelPickerSelectedIndex
																										? "keyboard-selected"
																										: "",
																								]
																									.filter(Boolean)
																									.join(" ")}
																								data-model-index={index}
																								onMouseEnter={() => {
																									modelPickerKeyboardScrollRef.current = false;
																									modelPickerSelectedIndexRef.current = index;
																									setModelPickerSelectedIndex(index);
																								}}
																								key={section.key + model.id}
																								disabled={modelPickerBusy}
																								title={model.id}
																								onClick={() =>
																									void chooseModel(
																										slot,
																										model.provider,
																										model.id,
																									)
																								}
																							>
																								<span>{model.name}</span>
																								{model.label ? (
																									<span className="model-label">
																										{model.label}
																									</span>
																								) : null}
																							</button>
																						);
																					})}
																				</section>
																			))}
																		</div>
																		{modelPickerBusy ? (
																			<div className="model-picker-footer">
																				<span className="model-picker-status">
																					正在应用 Pi 模型设置…
																				</span>
																			</div>
																		) : null}
																	</div>
																);
															})()
														: null}
												</div>
												<ContextGauge
													snapshot={sessionSnapshot}
													onClick={() =>
														void openSessionStats({
															agentInstanceId: agentId,
															projectId: project.id,
															workItemId: selectedWorkItem.id,
															role: slot.role,
														})
													}
												/>
											</div>
											<div className="composer-actions">
												<ThinkingControl
													levels={modelSelections[agentId]?.availableThinkingLevels ?? []}
													value={modelSelections[agentId]?.thinkingLevel ?? ""}
													disabled={modelPickerBusy}
													onChange={(level) => void chooseThinking(slot, level)}
												/>
												{canAbort && !draft.trim() && attachments.length === 0 ? (
													<button
														className="send-button stop-send-button"
														type="button"
														aria-label="中断当前回复"
														title="中断当前回复（Esc）"
														disabled={abortingAgents[agentId] === true}
														onClick={() => void abortAgent(slot)}
													>
														<AppIcon name="stop" size={15} />
													</button>
												) : (
													<button
														className="send-button"
														type="submit"
														aria-label="发送消息"
														disabled={!draft.trim() && attachments.length === 0}
													>
														<AppIcon name="arrow-up" />
													</button>
												)}
											</div>
										</div>
									</form>
								</div>
							</div>
							{workPanelVisible && project ? (
								<WorkPanel
									projectRoot={project.rootPath}
									projectId={project.id}
									workItemId={selectedWorkItem.id}
									agentRole={selection.role}
									turnId={latestTurn?.id ?? "turn-0"}
									turnStartedAt={latestTurn?.startedAt}
									toolItems={latestTurnToolItems}
									requestedPath={workPanelFileRequest}
									onRequestedPathHandled={clearWorkPanelFileRequest}
									onInsertMention={(path) => {
										if (!agentId) return;
										setDrafts((current) => {
											const draft = current[draftKey] ?? "";
											const separator = draft && !draft.endsWith(" ") ? " " : "";
											return { ...current, [draftKey]: `${draft}${separator}@${path} ` };
										});
										composerInputRef.current?.focus();
									}}
								/>
							) : null}
						</div>
					) : (
						<>
							<div className="transcript-placeholder">
								<div className="state-mark state-mark-muted">
									<AppIcon name="plug" size={18} />
								</div>
								<h2>{selectedPiSession ? sessionDisplayName(selectedPiSession.name) : "Pi Session"}</h2>
								<p>当前会话尚未创建运行实例。</p>
							</div>
							<div className="composer disabled-composer">
								<span>创建 Agent 后即可开始对话</span>
								<button type="button" disabled>
									<AppIcon name="arrow-up" />
								</button>
							</div>
						</>
					)}
				</div>
			);
		}
		return (
			<div className="empty-state">
				<div className="state-mark state-mark-muted">
					<AppIcon name="messages" size={18} />
				</div>
				<h1>{project.name}</h1>
				<p>从左侧选择一个 Pi Session，或新建一个会话。</p>
				<div className="work-item-actions">
					<button
						className="primary-button"
						type="button"
						disabled={piSessionBusy}
						onClick={() => void createPiSession()}
					>
						新建会话
					</button>
				</div>
			</div>
		);
	}

	const sidebarCatalog = useMemo(
		() =>
			buildSidebarCatalog({
				currentProject: project,
				recentProjects,
				sessionsByProject: piSessionsByProject,
				selectedSessionId: selection.type === "agent" ? selectedPiSessionId : null,
				query: searchQuery,
			}),
		[piSessionsByProject, project, recentProjects, searchQuery, selectedPiSessionId, selection.type],
	);
	const recentProjectForRoot = (projectRoot: string): RecentProject | null =>
		recentProjects.find((recent) => sessionPathKey(recent.rootPath) === sessionPathKey(projectRoot)) ?? null;
	const toggleSidebarProject = (group: SidebarProjectGroup): void => {
		const key = sidebarProjectKey(group.rootPath);
		const opening = !expandedSidebarProjectKeys.has(key);
		setExpandedSidebarProjectKeys((current) => {
			const next = new Set(current);
			if (opening) next.add(key);
			else next.delete(key);
			return next;
		});
		if (opening && !group.current && group.available) void loadProjectPiSessions(group.rootPath);
	};
	async function moveRecentProject(fromRoot: string, toRoot: string): Promise<void> {
		const fromKey = sessionPathKey(fromRoot);
		const toKey = sessionPathKey(toRoot);
		if (fromKey === toKey) return;
		const previous = recentProjects;
		const fromIndex = previous.findIndex((recent) => sessionPathKey(recent.rootPath) === fromKey);
		const toIndex = previous.findIndex((recent) => sessionPathKey(recent.rootPath) === toKey);
		if (fromIndex < 0 || toIndex < 0) return;
		const next = [...previous];
		const [moved] = next.splice(fromIndex, 1);
		if (!moved) return;
		const targetAfterRemoval = next.findIndex((recent) => sessionPathKey(recent.rootPath) === toKey);
		if (targetAfterRemoval < 0) return;
		next.splice(fromIndex < toIndex ? targetAfterRemoval + 1 : targetAfterRemoval, 0, moved);
		setRecentProjects(next);
		if (demoMode || !("codepiddy" in window)) return;
		try {
			setRecentProjects(await window.codepiddy.reorderRecentProjects(next.map((recent) => recent.rootPath)));
		} catch (caught) {
			setRecentProjects(previous);
			showSettingsToast(caught instanceof Error ? caught.message : "保存项目顺序失败", "error");
		}
	}

	const selectSidebarSession = (projectRoot: string, row: PiSessionRow): void => {
		const currentKey = sessionPathKey(project?.rootPath ?? "");
		if (sessionPathKey(projectRoot) === currentKey) {
			void selectPiSession(row);
			return;
		}
		const recent = recentProjectForRoot(projectRoot);
		if (recent) void switchProject(recent, row);
	};
	const renameSidebarSession = (projectRoot: string, row: PiSessionRow): void => {
		setPiSessionRenameTarget({ projectRoot, row });
	};
	const deleteSidebarSession = (projectRoot: string, row: PiSessionRow): void => {
		setPiSessionDeleteTarget({ projectRoot, row });
	};
	const useWindowOverlay = "codepiddy" in window && window.codepiddy.platform === "win32";
	const useWindowMaterial = useWindowOverlay && window.codepiddy.windowMaterial === "acrylic";
	const selectedAuthProvider = authProviders.find((provider) => provider.id === authProviderId) ?? null;
	return (
		<div
			className={`app-shell${useWindowOverlay ? " windows-overlay" : ""}${useWindowMaterial ? " window-material" : ""}${sidebarVisible ? "" : " sidebar-collapsed"}`}
			style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}
		>
			{useWindowOverlay ? (
				<header className="app-titlebar">
					<img src="./codepiddy-icon.png" alt="" />
					<span>CodePIddy</span>
				</header>
			) : null}
			<aside
				className="sidebar"
				aria-hidden={sidebarVisible ? undefined : true}
				inert={sidebarVisible ? undefined : true}
			>
				<div className="brand-row">
					<div className="brand-title">CodePIddy</div>
					<IconButton label="收起项目与会话" onClick={() => setSidebarVisible(false)}>
						<AppIcon name="sidebar" />
					</IconButton>
					<IconButton
						buttonRef={searchTriggerRef}
						label={searchOpen ? "关闭搜索" : "搜索"}
						onClick={() => {
							setSearchOpen((current) => !current);
							if (searchOpen) setSearchQuery("");
						}}
					>
						<AppIcon name="search" />
					</IconButton>
				</div>
				{searchOpen ? (
					<div className="sidebar-search">
						<AppIcon name="search" size={14} />
						<input
							value={searchQuery}
							onChange={(event) => setSearchQuery(event.target.value)}
							onKeyDown={(event) => {
								if (event.key !== "Escape") return;
								event.preventDefault();
								setSearchOpen(false);
								setSearchQuery("");
								searchTriggerRef.current?.focus();
							}}
							placeholder="搜索项目或 Pi Session"
							aria-label="搜索项目或 Pi Session"
						/>
						{searchQuery ? (
							<button type="button" onClick={() => setSearchQuery("")} aria-label="清除搜索">
								<AppIcon name="close" />
							</button>
						) : null}
					</div>
				) : null}
				<button className="new-action" type="button" onClick={() => void openProject()} disabled={busy}>
					<AppIcon name="plus" />
					{project ? "打开其他项目" : "打开项目"}
				</button>
				<div className="sidebar-scroll">
					<SessionExplorer
						recentSessions={sidebarCatalog.recentSessions}
						projectGroups={sidebarCatalog.projectGroups}
						expandedProjectKeys={expandedSidebarProjectKeys}
						busy={sessionExplorerInteractionBusy(piSessionBusy, piSessionSwitchingId)}
						onToggleProject={toggleSidebarProject}
						onSelectSession={selectSidebarSession}
						onNewSession={() => void createPiSession()}
						onRenameSession={renameSidebarSession}
						onDeleteSession={deleteSidebarSession}
						onForgetProject={(group) => {
							const recent = recentProjectForRoot(group.rootPath);
							if (recent) void forgetRecentProject(recent);
						}}
						onCloseProject={() => void closeCurrentProject()}
						onMoveProject={(fromRoot, toRoot) => void moveRecentProject(fromRoot, toRoot)}
					/>
				</div>
				<div className="sidebar-footer">
					<button type="button" onClick={() => void openSettings()}>
						<AppIcon name="settings" /> <span>设置</span>
					</button>
				</div>
			</aside>
			{sidebarVisible ? (
				<PanelResizeHandle
					label="调整项目栏宽度"
					className="sidebar-resize"
					onResizeStart={startSidebarResize}
					onResize={resizeSidebar}
					onResizeEnd={finishSidebarResize}
					onReset={resetSidebarWidth}
				/>
			) : null}
			<main className="main-pane">
				{!sidebarVisible ? (
					<button
						type="button"
						className="sidebar-reveal"
						aria-label="显示项目与会话"
						title="显示项目与会话"
						onClick={() => setSidebarVisible(true)}
					>
						<AppIcon name="sidebar" size={15} />
					</button>
				) : null}
				{error ? (
					<StateBlock
						className="app-error-state"
						tone="error"
						title={error}
						actions={
							<IconButton label="关闭错误提示" onClick={() => setError(null)}>
								<AppIcon name="close" />
							</IconButton>
						}
					/>
				) : null}
				<PageFade transitionKey={mainViewKey} animate={selection.type === "settings"}>
					{renderMainContent()}
				</PageFade>
			</main>
			<SettingsToastHost />
			{editingImageAttachment ? (
				<ImageAttachmentEditor
					image={editingImageAttachment.image}
					onClose={() => setEditingImageAttachment(null)}
					onSave={(image) => {
						replaceImageAttachment(editingImageAttachment.agentId, image);
						setEditingImageAttachment(null);
					}}
				/>
			) : null}
			{piSessionDeleteTarget ? (
				<ModalShell
					title="删除这个 Session？"
					description={`将永久删除“${piSessionDeleteTarget.row.name}”。此操作不可撤销。`}
					onClose={() => setPiSessionDeleteTarget(null)}
					closeDisabled={piSessionBusy}
					width="sm"
					className="danger-modal"
					footer={
						<>
							<button type="button" onClick={() => setPiSessionDeleteTarget(null)}>
								取消
							</button>
							<button
								className="danger-button"
								type="button"
								disabled={piSessionBusy}
								onClick={() => void deletePiSession()}
							>
								{piSessionBusy ? "删除中…" : "删除 Session"}
							</button>
						</>
					}
				/>
			) : null}
			{piSessionRenameTarget ? (
				<ModalShell
					title="重命名 Session"
					onClose={() => setPiSessionRenameTarget(null)}
					closeDisabled={piSessionBusy}
					width="sm"
					className="session-rename-modal"
					footer={
						<>
							<button type="button" onClick={() => setPiSessionRenameTarget(null)}>
								取消
							</button>
							<button
								className="primary-button"
								type="submit"
								form="pi-session-rename-form"
								disabled={!piSessionRenameTarget.row.name.trim() || piSessionBusy}
							>
								{piSessionBusy ? "保存中…" : "保存"}
							</button>
						</>
					}
				>
					<form
						id="pi-session-rename-form"
						onSubmit={(event) => {
							event.preventDefault();
							void renamePiSession();
						}}
					>
						<label>
							<span>会话名称</span>
							<input
								autoComplete="off"
								value={piSessionRenameTarget.row.name}
								disabled={piSessionBusy}
								maxLength={200}
								onFocus={(event) => event.currentTarget.select()}
								onChange={(event) =>
									setPiSessionRenameTarget({
										...piSessionRenameTarget,
										row: { ...piSessionRenameTarget.row, name: event.target.value },
									})
								}
							/>
						</label>
					</form>
				</ModalShell>
			) : null}
			{sessionPanel ? (
				<ModalShell
					title="会话树"
					description="查看当前 Pi Session 的消息节点和分支。"
					onClose={() => setSessionPanel(null)}
					closeDisabled={sessionPanelLoading}
					width="xl"
					className="session-tree-modal"
				>
					<div className="session-picker-heading">
						<strong>当前会话</strong>
						<div className="session-picker-actions">
							<button
								className="secondary-button"
								type="button"
								disabled={sessionPanelLoading}
								onClick={() =>
									void openSessionShare({
										agentInstanceId: sessionPanel.agentInstanceId,
										projectId: sessionPanel.projectId,
										workItemId: sessionPanel.workItemId,
										role: sessionPanel.role,
									})
								}
							>
								<AppIcon name="share" size={13} /> 分享
							</button>
							<button
								className="secondary-button"
								type="button"
								disabled={sessionPanelLoading}
								onClick={() =>
									void openSessionStats({
										agentInstanceId: sessionPanel.agentInstanceId,
										projectId: sessionPanel.projectId,
										workItemId: sessionPanel.workItemId,
										role: sessionPanel.role,
									})
								}
							>
								<AppIcon name="stats" size={13} /> 会话统计
							</button>
							<button
								className="secondary-button"
								type="button"
								disabled={sessionPanelLoading}
								onClick={() => void importAgentSession()}
							>
								<AppIcon name="import" size={13} /> 导入会话
							</button>
						</div>
					</div>
					<div className="session-summary">
						<span>{sessionPanel.snapshot.messageCount} 条消息</span>
						<span>{sessionPanel.snapshot.nodes.length} 个节点</span>
						{sessionPanel.snapshot.contextUsage ? (
							<span>
								上下文{" "}
								{sessionPanel.snapshot.contextUsage.tokens === null
									? "—"
									: formatTokenCount(sessionPanel.snapshot.contextUsage.tokens)}{" "}
								/ {formatTokenCount(sessionPanel.snapshot.contextUsage.contextWindow)}
								{sessionPanel.snapshot.contextUsage.percent === null
									? ""
									: ` · ${Math.round(sessionPanel.snapshot.contextUsage.percent)}%`}
							</span>
						) : null}
						{sessionPanel.snapshot.isCompacting ? (
							<strong className="summary-warning">正在压缩上下文</strong>
						) : null}
						{sessionPanel.snapshot.isStreaming ? (
							<strong className="summary-active">Agent 正在运行</strong>
						) : null}
					</div>
					<div className="session-tree-list">
						{sessionPanel.snapshot.nodes.length === 0 ? (
							<div className="session-tree-empty">
								<div className="state-mark state-mark-muted">
									<AppIcon name="branch" size={18} />
								</div>
								<strong>当前会话还没有节点</strong>
								<p>发送消息后，这里会显示可以回溯和分叉的会话路径。</p>
							</div>
						) : (
							sessionPanel.snapshot.nodes.map((node) => {
								const nodeLabel =
									node.label ||
									(node.role === "user" ? "你" : node.role === "assistant" ? "Pi" : node.role || node.type);
								return (
									<div
										className={`session-node ${node.isLeaf ? "current" : ""}`}
										key={node.entryId}
										style={{ "--session-depth": Math.min(node.depth, 8) } as CSSProperties}
									>
										<div className="session-node-rail">
											<AppIcon name="branch" size={14} />
										</div>
										<div className="session-node-copy">
											<div className="session-node-meta">
												<span>{nodeLabel}</span>
												{node.isLeaf ? <strong>当前节点</strong> : null}
												{node.timestamp ? <time>{new Date(node.timestamp).toLocaleString()}</time> : null}
											</div>
											<p>{node.text || node.type}</p>
										</div>
										{node.forkable ? (
											<button
												className="session-fork-button"
												type="button"
												disabled={sessionPanelLoading}
												aria-label={`从${nodeLabel}节点创建分支`}
												title="从此节点创建分支"
												onClick={() => void forkAgentSession(node.entryId)}
											>
												{sessionPanelLoading ? "处理中…" : "Fork"}
											</button>
										) : null}
									</div>
								);
							})
						)}
					</div>
					<div className="session-tree-footer">
						<button className="secondary-button" type="button" onClick={() => setSessionPanel(null)}>
							关闭
						</button>
					</div>
				</ModalShell>
			) : null}
			{sessionStatsDialog ? (
				<SessionStatsDialog
					stats={sessionStats}
					loading={sessionStatsLoading}
					onClose={() => setSessionStatsDialog(null)}
				/>
			) : null}
			{sessionShareDialog ? (
				<SessionShareDialog
					busy={sessionShareBusy}
					result={sessionShareDialog.result}
					error={sessionShareDialog.error}
					onConfirm={() => void shareAgentSession()}
					onClose={() => {
						if (!sessionShareBusy) setSessionShareDialog(null);
					}}
					onOpenUrl={openExternalLink}
				/>
			) : null}
			{piSessionCwdDialog ? (
				<ModalShell
					title="Session 工作目录不存在"
					description="Pi 保存的原工作目录已经被移动或删除。请选择这次如何打开该 Session。"
					onClose={() => {
						if (!piSessionCwdBusy) setPiSessionCwdDialog(null);
					}}
					closeDisabled={piSessionCwdBusy}
					width="sm"
					footer={
						<>
							<button
								className="secondary-button"
								type="button"
								disabled={piSessionCwdBusy}
								onClick={() => setPiSessionCwdDialog(null)}
							>
								取消
							</button>
							<button
								className="secondary-button"
								type="button"
								disabled={piSessionCwdBusy}
								onClick={() => void resolvePiSessionMissingCwd("fork")}
							>
								{piSessionCwdBusy ? "处理中…" : "Fork 到当前项目"}
							</button>
							<button
								className="primary-button"
								type="button"
								disabled={piSessionCwdBusy}
								onClick={() => void resolvePiSessionMissingCwd("continue")}
							>
								在当前位置继续
							</button>
						</>
					}
				>
					<StateBlock tone="warning" icon="warning" title="原目录不可用">
						原目录：<code>{piSessionCwdDialog.row.cwd}</code>
						<br />
						当前项目：<code>{project?.rootPath ?? ""}</code>
						<br />
						“继续”不修改 Session 文件，下次打开仍会询问；“Fork”会复制完整历史并生成新的 Session ID。
					</StateBlock>
				</ModalShell>
			) : null}
			{projectTrustPromptOpen && project ? (
				<ModalShell
					title="信任这个项目？"
					description={
						<>
							信任后 Pi 才会加载项目级 settings、extensions、skills 和 packages。决定写入{" "}
							<code>~/.pi/agent/trust.json</code>，当前 Agent 重新连接后生效。
						</>
					}
					onClose={() => setProjectTrustPromptOpen(false)}
					closeDisabled={projectTrustBusy}
					width="sm"
					className="project-trust-modal"
					footer={
						<div className="project-trust-actions">
							<button
								className="primary-button"
								type="button"
								disabled={projectTrustBusy}
								onClick={() => void setProjectTrust(true)}
							>
								信任当前项目
							</button>
							<button
								className="secondary-button"
								type="button"
								disabled={projectTrustBusy}
								onClick={() => void setProjectTrust(true, true)}
							>
								信任父目录
							</button>
							<button
								className="secondary-button"
								type="button"
								disabled={projectTrustBusy}
								onClick={() => void setProjectTrust(false)}
							>
								不信任
							</button>
							<button type="button" onClick={() => setProjectTrustPromptOpen(false)}>
								稍后
							</button>
						</div>
					}
				>
					<code className="project-trust-path">{project.rootPath}</code>
				</ModalShell>
			) : null}
			{writeLeaseDialog?.lease ? (
				<ModalShell
					title="发现失效的项目写锁"
					description={`${writeLeaseDialog.lease.workItemId} / ${writeLeaseDialog.lease.role} Agent 持有的写锁对应进程已经不存在。清理后可以重新发送当前消息。`}
					onClose={() => setWriteLeaseDialog(null)}
					width="sm"
					className="danger-modal"
					footer={
						<>
							<button type="button" onClick={() => setWriteLeaseDialog(null)}>
								取消
							</button>
							<button
								className="danger-button"
								type="button"
								disabled={busy}
								onClick={() => void clearStaleWriteLease()}
							>
								清理写锁
							</button>
						</>
					}
				>
					<div className="lease-details">
						<span>Agent：{writeLeaseDialog.lease.holderAgentInstanceId}</span>
						<span>最后心跳：{new Date(writeLeaseDialog.lease.heartbeatAt).toLocaleString()}</span>
					</div>
				</ModalShell>
			) : null}
			{shellRestartDialog ? (
				<ModalShell
					title="重启 CodePIddy？"
					description="Shell 路径已保存。重启客户端后，新启动的 Agent 会使用新的 bash 配置。"
					onClose={() => setShellRestartDialog(false)}
					width="sm"
					footer={
						<>
							<button type="button" onClick={() => setShellRestartDialog(false)}>
								稍后
							</button>
							<button
								className="primary-button"
								type="button"
								onClick={() => void window.codepiddy.restartCodePIddy()}
							>
								立即重启
							</button>
						</>
					}
				/>
			) : null}
			{resetAgentDialog ? (
				<ModalShell
					title="重置当前会话？"
					description="当前会话会归档到本地运行目录，然后创建新的运行实例。项目文件不会被删除。"
					onClose={() => setResetAgentDialog(null)}
					closeDisabled={busy}
					width="sm"
					className="danger-modal"
					footer={
						<>
							<button type="button" onClick={() => setResetAgentDialog(null)}>
								取消
							</button>
							<button
								className="danger-button"
								type="button"
								disabled={busy}
								onClick={() => void resetSelectedAgent()}
							>
								重置 Agent
							</button>
						</>
					}
				/>
			) : null}
			{extensionDialog ? (
				<ModalShell
					title="扩展请求"
					onClose={() => void respondToExtensionDialog({ cancelled: true })}
					width="sm"
					className="permission-modal"
					backdropDismiss={false}
				>
					<pre className="permission-message">
						{extensionDialog.title}
						{extensionDialog.message ? `\n\n${extensionDialog.message}` : ""}
					</pre>
					<button
						className="permission-defer"
						type="button"
						onClick={() => {
							setDeferredExtensionUiAgentId(extensionDialog.agentInstanceId);
							setExtensionDialog(null);
						}}
					>
						稍后处理
					</button>
					{extensionDialog.method === "select" ? (
						<div className="permission-options">
							{extensionDialog.options.map((option, index) => (
								<button
									className={index === 0 ? "primary-button" : "secondary-button"}
									type="button"
									key={option}
									onClick={() => void respondToExtensionDialog({ value: option })}
								>
									{option}
								</button>
							))}
						</div>
					) : extensionDialog.method === "confirm" ? (
						<div className="modal-actions">
							<button type="button" onClick={() => void respondToExtensionDialog({ confirmed: false })}>
								拒绝
							</button>
							<button
								className="primary-button"
								type="button"
								onClick={() => void respondToExtensionDialog({ confirmed: true })}
							>
								允许
							</button>
						</div>
					) : (
						<form
							onSubmit={(event) => {
								event.preventDefault();
								void respondToExtensionDialog({ value: extensionDialog.value });
							}}
						>
							<textarea
								rows={extensionDialog.method === "editor" ? 8 : 3}
								placeholder={extensionDialog.placeholder}
								value={extensionDialog.value}
								onChange={(event) => setExtensionDialog({ ...extensionDialog, value: event.target.value })}
							/>
							<div className="modal-actions">
								<button type="button" onClick={() => void respondToExtensionDialog({ cancelled: true })}>
									取消
								</button>
								<button className="primary-button" type="submit">
									提交
								</button>
							</div>
						</form>
					)}
					{extensionDialog.method === "select" ? (
						<button
							className="permission-cancel"
							type="button"
							onClick={() => void respondToExtensionDialog({ cancelled: true })}
						>
							取消
						</button>
					) : null}
				</ModalShell>
			) : null}
			{authDialogMode ? (
				<ModalShell
					title={authDialogMode === "login" ? "Provider 登录" : "退出 Provider"}
					description={
						authDialogMode === "login"
							? "使用 Pi 原生登录流程配置订阅或 API Key，凭据写入 ~/.pi/agent/auth.json。"
							: "移除 Pi 已保存的 Provider 凭据；环境变量和 models.json 中的 Key 不受影响。"
					}
					onClose={closeAuthDialog}
					width="md"
					className="auth-modal"
				>
					<div className="auth-form">
						<div className="settings-field">
							<span>Provider</span>
							<SelectMenu
								label="Provider"
								value={authProviderId ?? ""}
								disabled={authBusy || authRequestId !== null}
								searchable={authDialogMode === "login"}
								searchPlaceholder="搜索 Provider 名称或 ID"
								placeholder={authBusy ? "正在读取 Provider…" : "没有可用 Provider"}
								options={authProviders.map((provider) => ({
									value: provider.id,
									label: provider.name,
									icon: <ProviderIcon providerId={provider.id} size={15} />,
									...(provider.configured ? { description: "已配置" } : {}),
								}))}
								onChange={(value) => {
									const provider = authProviders.find((candidate) => candidate.id === value);
									setAuthProviderId(provider?.id ?? null);
									setAuthMethod(provider?.methods[0]?.type ?? null);
								}}
							/>
						</div>
						{authDialogMode === "login" && selectedAuthProvider && selectedAuthProvider.methods.length > 1 ? (
							<div className="settings-field">
								<span>登录方式</span>
								<SelectMenu
									label="登录方式"
									value={authMethod ?? ""}
									disabled={authBusy || authRequestId !== null}
									options={selectedAuthProvider.methods.map((method) => ({
										value: method.type,
										label: method.name,
										...(method.isSubscription ? { description: "订阅登录" } : {}),
									}))}
									onChange={(value) => setAuthMethod(value as AuthMethodType)}
								/>
							</div>
						) : null}
						{authPrompt ? (
							<form
								onSubmit={(event) => {
									event.preventDefault();
									void submitAuthPrompt();
								}}
							>
								<label className="settings-field" htmlFor={`auth-prompt-${authPrompt.promptId}`}>
									<span>{authPrompt.message}</span>
									{authPrompt.type === "select" ? (
										<SelectMenu
											label={authPrompt.message}
											value={authPromptValue}
											disabled={authBusy}
											options={(authPrompt.options ?? []).map((option) => ({
												value: option.id,
												label: option.label,
												...(option.description ? { description: option.description } : {}),
											}))}
											onChange={setAuthPromptValue}
										/>
									) : (
										<input
											id={`auth-prompt-${authPrompt.promptId}`}
											type={authPrompt.type === "secret" ? "password" : "text"}
											value={authPromptValue}
											placeholder={authPrompt.placeholder}
											disabled={authBusy}
											onChange={(event) => setAuthPromptValue(event.target.value)}
										/>
									)}
								</label>
								<div className="modal-actions">
									<button type="button" disabled={authBusy} onClick={closeAuthDialog}>
										取消
									</button>
									<button className="primary-button" type="submit" disabled={authBusy}>
										继续
									</button>
								</div>
							</form>
						) : null}
						{authMessage ? <p className="auth-message">{authMessage}</p> : null}
						{authError ? <StateBlock compact tone="error" title={authError} /> : null}
						{!authPrompt ? (
							<div className="modal-actions">
								{authDialogMode === "login" && authRequestId === null ? (
									<button
										className="primary-button"
										type="button"
										disabled={authBusy || !selectedAuthProvider || !authMethod}
										onClick={() => void startAuthLogin()}
									>
										开始登录
									</button>
								) : null}
								{authDialogMode === "logout" ? (
									<button
										className="primary-button"
										type="button"
										disabled={authBusy || !selectedAuthProvider}
										onClick={() => void logoutAuthProvider()}
									>
										退出登录
									</button>
								) : null}
								<button type="button" onClick={closeAuthDialog}>
									关闭
								</button>
							</div>
						) : null}
					</div>
				</ModalShell>
			) : null}
			{startupSplashVisible ? <StartupSplash leaving={startupSplashLeaving} /> : null}
		</div>
	);
}

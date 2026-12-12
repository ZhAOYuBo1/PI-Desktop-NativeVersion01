import { useEffect, useState } from "react";

interface TranscriptViewStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

export interface TranscriptScrollState {
	top: number;
	pinnedToBottom: boolean;
}

const DISCLOSURE_STORAGE_PREFIX = "codepiddy.transcript.disclosure";
const SCROLL_STORAGE_PREFIX = "codepiddy.transcript.scroll";
const DISCLOSURE_STORAGE_VERSION = 1;
const MAX_STORED_DISCLOSURES = 2000;

interface StoredDisclosures {
	version: number;
	values: Record<string, boolean>;
}

function browserStorage(): TranscriptViewStorage | null {
	return (globalThis as { localStorage?: TranscriptViewStorage }).localStorage ?? null;
}

function storageKey(prefix: string, ...parts: string[]): string {
	return `${prefix}.${parts.map((part) => encodeURIComponent(part)).join(".")}`;
}

function disclosureStorageKey(sessionId: string): string {
	return storageKey(DISCLOSURE_STORAGE_PREFIX, sessionId);
}

function scrollStorageKey(agentId: string, sessionId: string): string {
	return storageKey(SCROLL_STORAGE_PREFIX, agentId, sessionId);
}

function readDisclosures(sessionId: string, storage: TranscriptViewStorage): StoredDisclosures {
	try {
		const parsed: unknown = JSON.parse(storage.getItem(disclosureStorageKey(sessionId)) ?? "null");
		if (
			parsed &&
			typeof parsed === "object" &&
			"version" in parsed &&
			parsed.version === DISCLOSURE_STORAGE_VERSION &&
			"values" in parsed &&
			parsed.values &&
			typeof parsed.values === "object"
		) {
			const values: Record<string, boolean> = {};
			for (const [key, value] of Object.entries(parsed.values)) {
				if (typeof value === "boolean") values[key] = value;
			}
			return { version: DISCLOSURE_STORAGE_VERSION, values };
		}
	} catch {}
	return { version: DISCLOSURE_STORAGE_VERSION, values: {} };
}

export function readTranscriptDisclosure(
	sessionId: string,
	disclosureKey: string,
	storage: TranscriptViewStorage | null = browserStorage(),
): boolean | undefined {
	if (!storage || !sessionId || !disclosureKey) return undefined;
	return readDisclosures(sessionId, storage).values[disclosureKey];
}

export function writeTranscriptDisclosure(
	sessionId: string,
	disclosureKey: string,
	open: boolean,
	storage: TranscriptViewStorage | null = browserStorage(),
): void {
	if (!storage || !sessionId || !disclosureKey) return;
	try {
		const state = readDisclosures(sessionId, storage);
		state.values[disclosureKey] = open;
		const entries = Object.entries(state.values);
		if (entries.length > MAX_STORED_DISCLOSURES) {
			state.values = Object.fromEntries(entries.slice(-MAX_STORED_DISCLOSURES));
		}
		storage.setItem(disclosureStorageKey(sessionId), JSON.stringify(state));
	} catch {}
}

export function clearTranscriptDisclosuresExcept(
	sessionId: string,
	preserveKey: string,
	storage: TranscriptViewStorage | null = browserStorage(),
): void {
	if (!storage || !sessionId) return;
	try {
		const state = readDisclosures(sessionId, storage);
		const remaining = Object.entries(state.values).filter(([key]) => key === preserveKey);
		if (remaining.length === Object.keys(state.values).length) return;
		state.values = Object.fromEntries(remaining);
		storage.setItem(disclosureStorageKey(sessionId), JSON.stringify(state));
	} catch {}
}

export function clearTranscriptDisclosurePrefix(
	sessionId: string,
	disclosureKeyPrefix: string,
	storage: TranscriptViewStorage | null = browserStorage(),
): void {
	if (!storage || !sessionId || !disclosureKeyPrefix) return;
	try {
		const state = readDisclosures(sessionId, storage);
		const remaining = Object.entries(state.values).filter(([key]) => !key.startsWith(disclosureKeyPrefix));
		if (remaining.length === Object.keys(state.values).length) return;
		state.values = Object.fromEntries(remaining);
		storage.setItem(disclosureStorageKey(sessionId), JSON.stringify(state));
	} catch {}
}

/** Ctrl+O 会话级工具展开覆盖的 disclosure 键（对齐 Pi TUI toolOutputExpanded） */
export const TOOL_OUTPUT_EXPANDED_DISCLOSURE_KEY = "__toolOutputExpanded__";
const TOOL_OUTPUT_EXPANDED_EVENT = "codepiddy:tool-output-expanded-changed";
// 全局覆盖只在当前进程内有效（Pi 的 toolOutputExpanded 也是每次启动重置为 false）。
// 以前写进 localStorage 后，重启软件仍然生效，完成态自动折叠被永久绕开——这正是
// 「用了 Ctrl+O 之后以前的折叠逻辑全坏掉」的原因之一。所以这里只存模块内 Map。
const toolOutputExpandedBySession = new Map<string, boolean>();

export function readToolOutputExpanded(sessionId: string): boolean | undefined {
	return toolOutputExpandedBySession.get(sessionId);
}

export function writeToolOutputExpanded(sessionId: string, expanded: boolean): void {
	toolOutputExpandedBySession.set(sessionId, expanded);
	try {
		(globalThis as unknown as EventTarget).dispatchEvent(
			new CustomEvent(TOOL_OUTPUT_EXPANDED_EVENT, { detail: { sessionId } }),
		);
	} catch {}
}

export function useToolOutputExpandedOverride(sessionId: string): boolean | undefined {
	const [override, setOverride] = useState<boolean | undefined>(() => readToolOutputExpanded(sessionId));
	useEffect(() => {
		setOverride(readToolOutputExpanded(sessionId));
		const handler = (event: Event) => {
			const detail = (event as CustomEvent<{ sessionId?: string }>).detail;
			if (detail?.sessionId === sessionId) setOverride(readToolOutputExpanded(sessionId));
		};
		(globalThis as unknown as EventTarget).addEventListener(TOOL_OUTPUT_EXPANDED_EVENT, handler);
		return () => (globalThis as unknown as EventTarget).removeEventListener(TOOL_OUTPUT_EXPANDED_EVENT, handler);
	}, [sessionId]);
	return override;
}

export function readTranscriptScrollState(
	agentId: string,
	sessionId: string,
	storage: TranscriptViewStorage | null = browserStorage(),
): TranscriptScrollState | null {
	if (!storage || !agentId || !sessionId) return null;
	try {
		const parsed: unknown = JSON.parse(storage.getItem(scrollStorageKey(agentId, sessionId)) ?? "null");
		if (!parsed || typeof parsed !== "object") return null;
		if (!("top" in parsed) || typeof parsed.top !== "number" || !Number.isFinite(parsed.top) || parsed.top < 0) {
			return null;
		}
		if (!("pinnedToBottom" in parsed) || typeof parsed.pinnedToBottom !== "boolean") return null;
		return { top: parsed.top, pinnedToBottom: parsed.pinnedToBottom };
	} catch {
		return null;
	}
}

export function writeTranscriptScrollState(
	agentId: string,
	sessionId: string,
	state: TranscriptScrollState,
	storage: TranscriptViewStorage | null = browserStorage(),
): void {
	if (!storage || !agentId || !sessionId) return;
	if (!Number.isFinite(state.top) || state.top < 0) return;
	try {
		storage.setItem(
			scrollStorageKey(agentId, sessionId),
			JSON.stringify({ top: state.top, pinnedToBottom: state.pinnedToBottom }),
		);
	} catch {}
}

import { type KeyboardEvent, useCallback, useRef, useState } from "react";
import {
	appendComposerHistory,
	type ComposerHistoryNavigation,
	composerHistoryFromTexts,
	EMPTY_COMPOSER_HISTORY_NAVIGATION,
	navigateComposerHistory,
} from "./composer-history.ts";
import type { TranscriptItem } from "./transcript-types.ts";

/**
 * Caret 的视觉行判断：文本可能是一个逻辑行折成多行（比如粘贴的一大段），
 * 只看有没有换行符会误判成第一行，直接翻历史。echo 层与 textarea 同字体、
 * 同行高、同折行规则，在 echo 的文本节点里按 caret 偏移建 Range 量位置最可靠；
 * 量不到时回落到逻辑行判断。
 */
function getCaretVisualLineInfo(
	element: HTMLTextAreaElement,
	caret: number,
): { isFirstLine: boolean; isLastLine: boolean } | null {
	const shell = element.closest(".composer-textarea-shell");
	const echo = shell?.querySelector(".composer-textarea-echo");
	if (!shell || !echo) return null;
	const style = getComputedStyle(echo);
	const lineHeight = Number.parseFloat(style.lineHeight);
	if (!Number.isFinite(lineHeight) || lineHeight <= 0) return null;
	const walker = document.createTreeWalker(echo, NodeFilter.SHOW_TEXT);
	let offset = 0;
	let target: Text | null = null;
	let targetOffset = 0;
	let lastNode: Text | null = null;
	let node = walker.nextNode();
	while (node !== null && !target) {
		const textNode = node as Text;
		lastNode = textNode;
		if (caret < offset + textNode.data.length) {
			target = textNode;
			targetOffset = caret - offset;
		} else {
			offset += textNode.data.length;
			node = walker.nextNode();
		}
	}
	if (!target) {
		if (!lastNode) return { isFirstLine: true, isLastLine: true };
		target = lastNode;
		targetOffset = Math.min(caret, lastNode.data.length);
	}
	const range = document.createRange();
	range.setStart(target, targetOffset);
	range.collapse(true);
	const rects = range.getClientRects();
	if (rects.length === 0) return null;
	// echo 全部内容的 Range 矩形按视觉行分段：首行矩形顶边与 caret 所在行顶边一致即第一行。
	// 不用 scrollHeight 数行数：值刚被历史替换、shell 还还没收起时 scrollHeight 会虚高。
	const allRange = document.createRange();
	allRange.selectNodeContents(echo);
	const lineRects = allRange.getClientRects();
	if (lineRects.length === 0) return { isFirstLine: true, isLastLine: true };
	const caretTop = rects[0].top;
	return {
		isFirstLine: Math.abs(caretTop - lineRects[0].top) < lineHeight / 2,
		isLastLine: Math.abs(caretTop - lineRects[lineRects.length - 1].top) < lineHeight / 2,
	};
}

/**
 * Per-session prompt history for the composer: sent prompts remembered in this
 * run plus user messages already in the transcript, navigable with
 * ArrowUp/ArrowDown at the first/last visual line (shell style).
 * storageKey 是 (agent, Pi 会话) 维度的键，同一 agent 切会话后历史不串；
 * agentId 只用于取当前会话的 transcript 条目。
 */
export function useComposerHistory(): {
	recordSent(storageKey: string, message: string): void;
	handleHistoryKeyDown(
		event: KeyboardEvent<HTMLTextAreaElement>,
		agentId: string,
		storageKey: string,
		transcripts: Record<string, TranscriptItem[]>,
		onDraftChange: (storageKey: string, value: string) => void,
	): boolean;
} {
	const [sentPromptHistory, setSentPromptHistory] = useState<Record<string, string[]>>({});
	const navigationRef = useRef<Record<string, ComposerHistoryNavigation>>({});

	const recordSent = useCallback((storageKey: string, message: string): void => {
		if (!message) return;
		setSentPromptHistory((current) => ({
			...current,
			[storageKey]: appendComposerHistory(current[storageKey] ?? [], message),
		}));
		navigationRef.current[storageKey] = EMPTY_COMPOSER_HISTORY_NAVIGATION;
	}, []);

	const handleHistoryKeyDown = useCallback(
		(
			event: KeyboardEvent<HTMLTextAreaElement>,
			agentId: string,
			storageKey: string,
			transcripts: Record<string, TranscriptItem[]>,
			onDraftChange: (storageKey: string, value: string) => void,
		): boolean => {
			if ((event.key !== "ArrowUp" && event.key !== "ArrowDown") || event.altKey || event.ctrlKey || event.metaKey) {
				return false;
			}
			const element = event.currentTarget;
			const caret = element.selectionStart ?? element.value.length;
			// 有选区时上下键先折叠选区（原生行为），不翻历史。
			if (element.selectionStart !== element.selectionEnd) return false;
			const visual = getCaretVisualLineInfo(element, caret);
			const onFirstLine = visual ? visual.isFirstLine : !element.value.slice(0, caret).includes("\n");
			const onLastLine = visual ? visual.isLastLine : !element.value.slice(caret).includes("\n");
			if ((event.key === "ArrowUp" && !onFirstLine) || (event.key === "ArrowDown" && !onLastLine)) {
				return false;
			}
			let entries = composerHistoryFromTexts(
				(transcripts[agentId] ?? []).flatMap((item) => (item.type === "user" && item.text ? [item.text] : [])),
			);
			for (const sent of sentPromptHistory[storageKey] ?? []) {
				entries = appendComposerHistory(entries, sent);
			}
			const navigation = navigationRef.current[storageKey] ?? EMPTY_COMPOSER_HISTORY_NAVIGATION;
			const result = navigateComposerHistory(
				entries,
				navigation,
				event.key === "ArrowUp" ? "up" : "down",
				element.value,
			);
			if (!result) return false;
			event.preventDefault();
			navigationRef.current[storageKey] = result.navigation;
			onDraftChange(storageKey, result.value);
			window.requestAnimationFrame(() => {
				element.focus();
				const end = element.value.length;
				element.setSelectionRange(end, end);
			});
			return true;
		},
		[sentPromptHistory],
	);

	return { recordSent, handleHistoryKeyDown };
}

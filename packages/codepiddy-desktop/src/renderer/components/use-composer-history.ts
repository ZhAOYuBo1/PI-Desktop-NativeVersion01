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
 * Per-session prompt history for the composer: sent prompts remembered in this
 * run plus user messages already in the transcript, navigable with
 * ArrowUp/ArrowDown at the first/last line (shell style).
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
			const onFirstLine = !element.value.slice(0, caret).includes("\n");
			const onLastLine = !element.value.slice(caret).includes("\n");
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

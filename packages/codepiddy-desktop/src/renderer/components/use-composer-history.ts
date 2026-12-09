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
 * Per-agent prompt history for the composer: sent prompts remembered in this
 * run plus user messages already in the transcript, navigable with
 * ArrowUp/ArrowDown at the first/last line (shell style).
 */
export function useComposerHistory(): {
	recordSent(agentId: string, message: string): void;
	handleHistoryKeyDown(
		event: KeyboardEvent<HTMLTextAreaElement>,
		agentId: string,
		transcripts: Record<string, TranscriptItem[]>,
		onDraftChange: (agentId: string, value: string) => void,
	): boolean;
} {
	const [sentPromptHistory, setSentPromptHistory] = useState<Record<string, string[]>>({});
	const navigationRef = useRef<Record<string, ComposerHistoryNavigation>>({});

	const recordSent = useCallback((agentId: string, message: string): void => {
		if (!message) return;
		setSentPromptHistory((current) => ({
			...current,
			[agentId]: appendComposerHistory(current[agentId] ?? [], message),
		}));
		navigationRef.current[agentId] = EMPTY_COMPOSER_HISTORY_NAVIGATION;
	}, []);

	const handleHistoryKeyDown = useCallback(
		(
			event: KeyboardEvent<HTMLTextAreaElement>,
			agentId: string,
			transcripts: Record<string, TranscriptItem[]>,
			onDraftChange: (agentId: string, value: string) => void,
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
			for (const sent of sentPromptHistory[agentId] ?? []) {
				entries = appendComposerHistory(entries, sent);
			}
			const navigation = navigationRef.current[agentId] ?? EMPTY_COMPOSER_HISTORY_NAVIGATION;
			const result = navigateComposerHistory(
				entries,
				navigation,
				event.key === "ArrowUp" ? "up" : "down",
				element.value,
			);
			if (!result) return false;
			event.preventDefault();
			navigationRef.current[agentId] = result.navigation;
			onDraftChange(agentId, result.value);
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

export interface ComposerHistoryNavigation {
	index: number | null;
	stash: string;
}

export const EMPTY_COMPOSER_HISTORY_NAVIGATION: ComposerHistoryNavigation = { index: null, stash: "" };

const MAX_COMPOSER_HISTORY_ENTRIES = 100;

/** Append a sent prompt; consecutive duplicates collapse, oldest entries fall off. */
export function appendComposerHistory(entries: readonly string[], text: string): string[] {
	const value = text.trim();
	if (!value) return [...entries];
	if (entries.at(-1) === value) return [...entries];
	return [...entries.slice(-(MAX_COMPOSER_HISTORY_ENTRIES - 1)), value];
}

/** Build history (oldest first) from already-sent user texts in a transcript. */
export function composerHistoryFromTexts(texts: readonly string[]): string[] {
	let entries: string[] = [];
	for (const text of texts) entries = appendComposerHistory(entries, text);
	return entries;
}

/**
 * Arrow-key navigation through sent prompts, shell style.
 * Up from a fresh draft stashes the draft; Down past the newest entry restores it.
 * Returns null when the key should keep its default caret behaviour.
 */
export function navigateComposerHistory(
	entries: readonly string[],
	navigation: ComposerHistoryNavigation,
	direction: "up" | "down",
	currentDraft: string,
): { navigation: ComposerHistoryNavigation; value: string } | null {
	if (direction === "up") {
		if (entries.length === 0) return null;
		const index = navigation.index === null ? entries.length - 1 : Math.max(0, navigation.index - 1);
		return {
			navigation: { index, stash: navigation.index === null ? currentDraft : navigation.stash },
			value: entries[index] ?? currentDraft,
		};
	}
	if (navigation.index === null) return null;
	const index = navigation.index + 1;
	if (index >= entries.length) {
		return { navigation: EMPTY_COMPOSER_HISTORY_NAVIGATION, value: navigation.stash };
	}
	return { navigation: { ...navigation, index }, value: entries[index] ?? currentDraft };
}

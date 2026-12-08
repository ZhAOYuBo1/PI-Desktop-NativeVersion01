export const TRANSCRIPT_RENDER_PAGE_SIZE = 64;

interface TranscriptWindowItem {
	type: string;
}

function alignToUserMessage(items: readonly TranscriptWindowItem[], target: number): number {
	for (let index = Math.min(Math.max(0, target), items.length - 1); index >= 0; index--) {
		if (items[index]?.type === "user") return index;
	}
	return 0;
}

/**
 * Keep the newest window intact and extend upward by whole user turns. This
 * bounds native DOM creation for long Sessions while preserving conversation
 * boundaries in the rendered slice.
 */
export function transcriptRenderStart(items: readonly TranscriptWindowItem[], visibleLimit: number): number {
	if (items.length <= visibleLimit) return 0;
	return alignToUserMessage(items, items.length - Math.max(1, visibleLimit));
}

export function nextTranscriptVisibleLimit(
	items: readonly TranscriptWindowItem[],
	visibleLimit: number,
	pageSize = TRANSCRIPT_RENDER_PAGE_SIZE,
): number {
	return Math.min(items.length, Math.max(visibleLimit + pageSize, pageSize));
}

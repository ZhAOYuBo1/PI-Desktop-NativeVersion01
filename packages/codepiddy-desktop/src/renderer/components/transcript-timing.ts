import type { TranscriptTurn } from "./turn-group.ts";

interface TranscriptTimingItem {
	type: string;
	status?: string;
	createdAt?: string;
	completedAt?: number;
	streamStats?: { elapsedMs?: number };
}

interface TranscriptTimingSection<T extends TranscriptTimingItem> {
	entries: Array<{ item: T }>;
}

/**
 * Wall-clock duration for one user turn: from the user's message to the end of
 * the final model stream. Pi's message.durationMs is model generation time and
 * intentionally excludes tool execution, so it cannot be used for this label.
 */
export function transcriptTurnElapsedMs<T extends TranscriptTimingItem>(turn: TranscriptTurn<T>): number | null {
	const user = turn.entries.find((entry) => entry.item.type === "user");
	const startedAt = Date.parse(user?.item.createdAt ?? turn.startedAt ?? "");
	if (!Number.isFinite(startedAt)) return null;

	return transcriptItemsElapsedMs(
		turn.entries.map((entry) => entry.item),
		startedAt,
	);
}

/** Elapsed wall time for one assistant section, optionally starting at its user prompt. */
export function transcriptAssistantSectionElapsedMs<T extends TranscriptTimingItem>(
	section: TranscriptTimingSection<T>,
	userStartedAt?: string,
): number | null {
	const requestedStart = Date.parse(userStartedAt ?? "");
	const firstItemStart = Date.parse(section.entries[0]?.item.createdAt ?? "");
	const startedAt = Number.isFinite(requestedStart) ? requestedStart : firstItemStart;
	if (!Number.isFinite(startedAt)) return null;

	return transcriptItemsElapsedMs(
		section.entries.map((entry) => entry.item),
		startedAt,
	);
}

function transcriptItemsElapsedMs<T extends TranscriptTimingItem>(
	items: readonly T[],
	startedAt: number,
): number | null {
	let endedAt = startedAt;
	for (const item of items) {
		const createdAt = Date.parse(item.createdAt ?? "");
		if (item.completedAt !== undefined && Number.isFinite(item.completedAt)) {
			endedAt = Math.max(endedAt, item.completedAt);
		} else if (item.type === "assistant" && item.status !== "streaming" && Number.isFinite(createdAt)) {
			const elapsedMs = item.streamStats?.elapsedMs;
			endedAt = Math.max(
				endedAt,
				createdAt + (typeof elapsedMs === "number" && Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0),
			);
		}
	}

	return endedAt > startedAt ? endedAt - startedAt : null;
}

export interface TranscriptMarker {
	id: string;
	preview: string;
	turn: number;
}

export interface TranscriptMarkerItem {
	id: string;
	type: string;
	text?: string;
}

function compactTranscriptText(value: string, maximum: number): string {
	const normalized = value.replace(/\s+/g, " ").trim();
	return normalized.length > maximum ? `${normalized.slice(0, maximum)}…` : normalized;
}

/** 定位条只标记用户消息：一轮一个刻度，用户要的是“我发过什么”，不是回复或过程。 */
export function buildTranscriptMarkers(items: readonly TranscriptMarkerItem[]): TranscriptMarker[] {
	const markers: TranscriptMarker[] = [];
	let turn = 0;
	for (const item of items) {
		if (item.type !== "user") continue;
		turn += 1;
		markers.push({
			id: item.id,
			preview: compactTranscriptText(item.text ?? "", 140) || "图片消息",
			turn,
		});
	}
	return markers;
}

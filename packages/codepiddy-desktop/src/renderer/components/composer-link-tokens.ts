export interface ComposerTextSegment {
	text: string;
	link: boolean;
}

const URL_PATTERN = /(?:https?:\/\/|www\.)[^\s<>"'`，。！？；：、（）【】《》]+/giu;
const ALWAYS_TRAILING_PUNCTUATION = new Set([
	".",
	",",
	";",
	":",
	"!",
	"?",
	"，",
	"。",
	"！",
	"？",
	"；",
	"：",
	"、",
	"】",
]);

function trimTrailingUrlPunctuation(value: string): string {
	let end = value.length;
	while (end > 0) {
		const char = value[end - 1]!;
		if (ALWAYS_TRAILING_PUNCTUATION.has(char)) {
			end -= 1;
			continue;
		}
		if (char === ")" || char === "]" || char === "}") {
			const opening = char === ")" ? "(" : char === "]" ? "[" : "{";
			const closingCount = value.slice(0, end).split(char).length - 1;
			const openingCount = value.slice(0, end).split(opening).length - 1;
			if (closingCount > openingCount) {
				end -= 1;
				continue;
			}
		}
		break;
	}
	return value.slice(0, end);
}

/** Keep the textarea value and the coloured echo on exactly the same offsets. */
export function splitComposerLinkSegments(value: string): ComposerTextSegment[] {
	const segments: ComposerTextSegment[] = [];
	let cursor = 0;
	for (const match of value.matchAll(URL_PATTERN)) {
		const index = match.index ?? 0;
		const trimmed = trimTrailingUrlPunctuation(match[0]);
		if (!trimmed) continue;
		if (index > cursor) segments.push({ text: value.slice(cursor, index), link: false });
		segments.push({ text: trimmed, link: true });
		cursor = index + trimmed.length;
	}
	if (cursor < value.length) segments.push({ text: value.slice(cursor), link: false });
	return segments;
}

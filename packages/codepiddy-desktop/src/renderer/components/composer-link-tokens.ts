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

function markdownLinkEnd(value: string, start: number): number {
	let open = start;
	if (value[open] === "!" && value[open + 1] === "[") open += 1;
	if (value[open] !== "[") return -1;
	const destinationStart = value.indexOf("](", open + 1);
	if (destinationStart < 0) return -1;
	let depth = 1;
	for (let index = destinationStart + 2; index < value.length; index += 1) {
		const char = value[index];
		if (char === "(") depth += 1;
		else if (char === ")") {
			depth -= 1;
			if (depth === 0) return index + 1;
		}
	}
	return -1;
}

function nextProtectedMarkdownSpan(value: string, start: number): { start: number; end: number } | null {
	for (let index = start; index < value.length; index += 1) {
		const char = value[index];
		if (char === "`") {
			let ticks = 1;
			while (value[index + ticks] === "`") ticks += 1;
			const marker = "`".repeat(ticks);
			const close = value.indexOf(marker, index + ticks);
			if (close >= 0) return { start: index, end: close + ticks };
		}
		if (char === "[" || (char === "!" && value[index + 1] === "[")) {
			const open = char === "!" ? index + 1 : index;
			const end = markdownLinkEnd(value, open);
			if (end >= 0) return { start: index, end };
		}
		if (char === "<") {
			const close = value.indexOf(">", index + 1);
			if (close >= 0) return { start: index, end: close + 1 };
		}
	}
	return null;
}

function normalizeBareLinksInLine(value: string): string {
	let result = "";
	let cursor = 0;
	while (cursor < value.length) {
		const protectedSpan = nextProtectedMarkdownSpan(value, cursor);
		URL_PATTERN.lastIndex = cursor;
		const urlMatch = URL_PATTERN.exec(value);
		if (protectedSpan && (!urlMatch || protectedSpan.start <= urlMatch.index)) {
			result += value.slice(cursor, protectedSpan.start);
			result += value.slice(protectedSpan.start, protectedSpan.end);
			cursor = protectedSpan.end;
			continue;
		}
		if (!urlMatch) {
			result += value.slice(cursor);
			break;
		}
		const trimmed = trimTrailingUrlPunctuation(urlMatch[0]);
		result += value.slice(cursor, urlMatch.index);
		if (!trimmed) {
			result += urlMatch[0][0] ?? "";
			cursor = urlMatch.index + 1;
			continue;
		}
		const href = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
		result += `[${trimmed}](${href})`;
		cursor = urlMatch.index + trimmed.length;
	}
	return result;
}

/**
 * Message markdown uses the same URL boundary rules as the composer echo.
 * Bare URLs are made explicit before GFM autolink parsing so CJK punctuation,
 * bold markers and following prose cannot be swallowed into the anchor.
 */
export function normalizeBareLinksForMarkdown(value: string): string {
	const lines = value.split("\n");
	let fence: string | null = null;
	return lines
		.map((line) => {
			const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? null;
			if (fence) {
				if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null;
				return line;
			}
			if (marker) {
				fence = marker;
				return line;
			}
			return normalizeBareLinksInLine(line);
		})
		.join("\n");
}

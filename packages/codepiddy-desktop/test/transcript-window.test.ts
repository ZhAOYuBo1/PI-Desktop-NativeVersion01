import { describe, expect, it } from "vitest";
import {
	nextTranscriptVisibleLimit,
	TRANSCRIPT_RENDER_PAGE_SIZE,
	transcriptRenderStart,
} from "../src/renderer/components/transcript-window.ts";

const items = [
	{ type: "assistant" },
	{ type: "user" },
	{ type: "assistant" },
	{ type: "tool" },
	{ type: "user" },
	{ type: "assistant" },
	{ type: "tool" },
	{ type: "assistant" },
];

describe("transcript render window", () => {
	it("starts at a user boundary near the requested bottom window", () => {
		expect(transcriptRenderStart(items, 3)).toBe(4);
		expect(transcriptRenderStart(items, 6)).toBe(1);
	});

	it("renders everything when the history fits", () => {
		expect(transcriptRenderStart(items, items.length)).toBe(0);
		expect(transcriptRenderStart(items, items.length + 10)).toBe(0);
	});

	it("expands by whole pages and clamps to history length", () => {
		expect(nextTranscriptVisibleLimit(items, TRANSCRIPT_RENDER_PAGE_SIZE, 20)).toBe(items.length);
		expect(nextTranscriptVisibleLimit(items, 3, 2)).toBe(5);
		expect(nextTranscriptVisibleLimit(items, 7, 10)).toBe(items.length);
	});
});

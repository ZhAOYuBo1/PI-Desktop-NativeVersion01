import { describe, expect, it } from "vitest";
import {
	clearTranscriptDisclosurePrefix,
	clearTranscriptDisclosuresExcept,
	readTranscriptDisclosure,
	readTranscriptScrollState,
	writeTranscriptDisclosure,
	writeTranscriptScrollState,
} from "../src/renderer/components/transcript-view-state.ts";
import { resolveProcessDisclosure } from "../src/renderer/components/turn-group.ts";

class MemoryStorage {
	private readonly values = new Map<string, string>();
	getItem(key: string): string | null {
		return this.values.get(key) ?? null;
	}
	setItem(key: string, value: string): void {
		this.values.set(key, value);
	}
	removeItem(key: string): void {
		this.values.delete(key);
	}
}

describe("transcript view state", () => {
	it("keeps disclosure state per session across renderer restarts", () => {
		const storage = new MemoryStorage();
		writeTranscriptDisclosure("session-a", "assistant-1:thinking-0", false, storage);
		writeTranscriptDisclosure("session-b", "assistant-1:thinking-0", true, storage);

		expect(readTranscriptDisclosure("session-a", "assistant-1:thinking-0", storage)).toBe(false);
		expect(readTranscriptDisclosure("session-b", "assistant-1:thinking-0", storage)).toBe(true);
		expect(readTranscriptDisclosure("session-a", "missing", storage)).toBeUndefined();
	});

	it("clears every nested disclosure under a parent prefix", () => {
		const storage = new MemoryStorage();
		writeTranscriptDisclosure("session-a", "tool-1:tool", true, storage);
		writeTranscriptDisclosure("session-a", "tool-1:tool:show-all", true, storage);
		writeTranscriptDisclosure("session-a", "assistant-1:text:0:code:abc:collapsed", false, storage);
		writeTranscriptDisclosure("session-a", "tool-2:tool", true, storage);

		clearTranscriptDisclosurePrefix("session-a", "tool-1:", storage);
		clearTranscriptDisclosurePrefix("session-a", "assistant-1:", storage);

		expect(readTranscriptDisclosure("session-a", "tool-1:tool", storage)).toBeUndefined();
		expect(readTranscriptDisclosure("session-a", "tool-1:tool:show-all", storage)).toBeUndefined();
		expect(readTranscriptDisclosure("session-a", "assistant-1:text:0:code:abc:collapsed", storage)).toBeUndefined();
		expect(readTranscriptDisclosure("session-a", "tool-2:tool", storage)).toBe(true);
	});

	it("clears every disclosure except the preserved key (Ctrl+O global toggle)", () => {
		const storage = new MemoryStorage();
		writeTranscriptDisclosure("session-a", "tool-1:tool", true, storage);
		writeTranscriptDisclosure("session-a", "process:process-tool-1", false, storage);
		writeTranscriptDisclosure("session-a", "__toolOutputExpanded__", true, storage);
		writeTranscriptDisclosure("session-b", "tool-1:tool", true, storage);

		clearTranscriptDisclosuresExcept("session-a", "__toolOutputExpanded__", storage);

		expect(readTranscriptDisclosure("session-a", "tool-1:tool", storage)).toBeUndefined();
		expect(readTranscriptDisclosure("session-a", "process:process-tool-1", storage)).toBeUndefined();
		expect(readTranscriptDisclosure("session-a", "__toolOutputExpanded__", storage)).toBe(true);
		expect(readTranscriptDisclosure("session-b", "tool-1:tool", storage)).toBe(true);
	});

	it("rehydrates a child-held process group after restart", () => {
		const storage = new MemoryStorage();
		const sessionId = "session-a";
		const detailHoldKey = "process:process-tool-1:detail-open";
		writeTranscriptDisclosure(sessionId, "tool-1:tool", true, storage);
		writeTranscriptDisclosure(sessionId, detailHoldKey, true, storage);

		const expandedDetails = new Map([
			["tool-1:tool", readTranscriptDisclosure(sessionId, "tool-1:tool", storage) === true],
		]);
		const restored = resolveProcessDisclosure({
			active: false,
			errorCount: 0,
			detailHoldOpen: readTranscriptDisclosure(sessionId, detailHoldKey, storage) === true,
			expandedDetails,
		});
		expect(restored).toEqual({ collapsed: false, detailHoldAction: "open" });

		writeTranscriptDisclosure(sessionId, "tool-1:tool", false, storage);
		const afterChildClose = resolveProcessDisclosure({
			active: false,
			errorCount: 0,
			detailHoldOpen: readTranscriptDisclosure(sessionId, detailHoldKey, storage) === true,
			expandedDetails: new Map(),
		});
		expect(afterChildClose).toEqual({ collapsed: true, detailHoldAction: "closed" });
	});

	it("distinguishes pinned-to-bottom from a saved scroll offset", () => {
		const storage = new MemoryStorage();
		writeTranscriptScrollState("agent-a", "session-a", { top: 420, pinnedToBottom: false }, storage);
		writeTranscriptScrollState("agent-a", "session-b", { top: 1200, pinnedToBottom: true }, storage);

		expect(readTranscriptScrollState("agent-a", "session-a", storage)).toEqual({
			top: 420,
			pinnedToBottom: false,
		});
		expect(readTranscriptScrollState("agent-a", "session-b", storage)).toEqual({
			top: 1200,
			pinnedToBottom: true,
		});
	});

	it("ignores malformed persisted state", () => {
		const storage = new MemoryStorage();
		storage.setItem("codepiddy.transcript.disclosure.session-a", "{broken");
		storage.setItem("codepiddy.transcript.scroll.agent-a.session-a", JSON.stringify({ top: -1 }));

		expect(readTranscriptDisclosure("session-a", "thinking", storage)).toBeUndefined();
		expect(readTranscriptScrollState("agent-a", "session-a", storage)).toBeNull();
	});
});

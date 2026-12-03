import { describe, expect, it } from "vitest";
import {
	readTranscriptDisclosure,
	readTranscriptScrollState,
	writeTranscriptDisclosure,
	writeTranscriptScrollState,
} from "../src/renderer/components/transcript-view-state.ts";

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

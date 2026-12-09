import { describe, expect, it } from "vitest";
import { transcriptHistorySignature } from "../src/renderer/components/transcript-history-signature.ts";

describe("transcriptHistorySignature", () => {
	it("is stable for equal entry identities in different objects", () => {
		const a = [{ id: "one" }, { id: "two" }, { id: "three" }];
		const b = [{ id: "one" }, { id: "two" }, { id: "three" }];
		expect(transcriptHistorySignature(a)).toBe(transcriptHistorySignature(b));
	});

	it("changes when entries are appended or replaced", () => {
		const base = [{ id: "one" }, { id: "two" }];
		expect(transcriptHistorySignature([...base, { id: "three" }])).not.toBe(transcriptHistorySignature(base));
		expect(transcriptHistorySignature([{ id: "one" }, { id: "changed" }])).not.toBe(transcriptHistorySignature(base));
	});

	it("handles empty and message-shaped entries", () => {
		expect(transcriptHistorySignature([])).toBe("0");
		expect(transcriptHistorySignature([{ role: "user", timestamp: "2026-01-01" }])).toContain("2026-01-01");
	});
});

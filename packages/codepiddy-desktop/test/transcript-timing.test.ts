import { describe, expect, it } from "vitest";
import {
	transcriptAssistantSectionElapsedMs,
	transcriptTurnElapsedMs,
} from "../src/renderer/components/transcript-timing.ts";
import { groupTranscriptIntoTurns } from "../src/renderer/components/turn-group.ts";

describe("transcript turn timing", () => {
	it("includes thinking and tool time in the wall-clock turn duration", () => {
		const turn = groupTranscriptIntoTurns([
			{ id: "user", type: "user", createdAt: "2026-12-02T14:16:00.000Z" },
			{
				id: "thinking",
				type: "assistant",
				status: "complete",
				createdAt: "2026-12-02T14:16:05.000Z",
				completedAt: Date.parse("2026-12-02T14:16:10.000Z"),
				streamStats: { elapsedMs: 5_000 },
			},
			{
				id: "tool",
				type: "tool",
				createdAt: "2026-12-02T14:17:00.000Z",
				completedAt: Date.parse("2026-12-02T14:23:00.000Z"),
			},
			{
				id: "answer",
				type: "assistant",
				status: "complete",
				createdAt: "2026-12-02T14:23:00.000Z",
				completedAt: Date.parse("2026-12-02T14:23:31.800Z"),
				streamStats: { elapsedMs: 31_800 },
			},
		])[0];

		expect(turn).toBeDefined();
		expect(transcriptTurnElapsedMs(turn!)).toBe(451_800);
	});

	it("does not turn the model generation duration into the full turn duration", () => {
		const turn = groupTranscriptIntoTurns([
			{ id: "user", type: "user", createdAt: "2026-12-02T14:23:00.000Z" },
			{
				id: "answer",
				type: "assistant",
				status: "complete",
				createdAt: "2026-12-02T14:23:00.000Z",
				streamStats: { elapsedMs: 31_800 },
			},
		])[0];

		expect(transcriptTurnElapsedMs(turn!)).toBe(31_800);
	});

	it("treats Pi history timestamps as completion time instead of adding duration twice", () => {
		const completedAt = Date.parse("2026-12-02T14:29:37.147Z");
		const turn = groupTranscriptIntoTurns([
			{ id: "user", type: "user", createdAt: "2026-12-02T14:22:15.405Z" },
			{
				id: "answer",
				type: "assistant",
				status: "complete",
				createdAt: new Date(completedAt).toISOString(),
				completedAt,
				streamStats: { elapsedMs: 31_827 },
			},
		])[0];

		expect(transcriptTurnElapsedMs(turn!)).toBe(441_742);
	});

	it("measures an assistant section from the user prompt through its final row", () => {
		const startedAt = "2026-12-02T14:16:00.000Z";
		const section = {
			kind: "assistant" as const,
			id: "assistant-1",
			entries: [
				{
					index: 1,
					item: {
						id: "answer",
						type: "assistant",
						status: "complete",
						createdAt: "2026-12-02T14:16:20.000Z",
						completedAt: Date.parse("2026-12-02T14:16:31.800Z"),
					},
				},
			],
		};

		expect(transcriptAssistantSectionElapsedMs(section, startedAt)).toBe(31_800);
	});
});

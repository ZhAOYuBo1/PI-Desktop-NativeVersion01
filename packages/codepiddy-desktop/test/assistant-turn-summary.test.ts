import { describe, expect, it } from "vitest";
import { sumAssistantUsage } from "../src/renderer/components/assistant-turn-summary.ts";

describe("assistant turn usage", () => {
	it("sums every provider call in the turn", () => {
		expect(
			sumAssistantUsage([
				{
					usage: {
						input: 100,
						output: 20,
						cacheRead: 300,
						cacheWrite: 5,
						reasoning: 4,
						total: 425,
						cost: 0.001,
					},
				},
				{
					usage: {
						input: 50,
						output: 10,
						cacheRead: 700,
						cacheWrite: 0,
						reasoning: 2,
						total: 762,
						cost: 0.002,
					},
				},
			]),
		).toEqual({
			input: 150,
			output: 30,
			cacheRead: 1000,
			cacheWrite: 5,
			reasoning: 6,
			total: 1187,
			cost: 0.003,
		});
	});

	it("returns undefined when no provider usage was recorded", () => {
		expect(sumAssistantUsage([{}, { usage: undefined }])).toBeUndefined();
	});
});

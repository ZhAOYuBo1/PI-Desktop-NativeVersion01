import { describe, expect, it } from "vitest";
import {
	assistantModelRouteLabel,
	formatUsageCost,
	sumTurnUsage,
} from "../src/renderer/components/assistant-turn-summary.ts";

describe("assistant turn usage", () => {
	it("sums every provider call in the turn", () => {
		expect(
			sumTurnUsage([
				{
					usage: {
						input: 100,
						output: 20,
						cacheRead: 300,
						cacheWrite: 5,
						reasoning: 4,
						total: 425,
						cost: 0.001,
						costSource: "provider",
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
						costSource: "provider",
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
			costSource: "provider",
		});
	});

	it("marks mixed provider and catalog costs instead of presenting them as billed", () => {
		const usage = sumTurnUsage([
			{
				usage: {
					input: 1,
					output: 1,
					cacheRead: 0,
					cacheWrite: 0,
					reasoning: 0,
					total: 2,
					cost: 0.1,
					costSource: "provider",
				},
			},
			{
				usage: {
					input: 1,
					output: 1,
					cacheRead: 0,
					cacheWrite: 0,
					reasoning: 0,
					total: 2,
					cost: 0.2,
					costSource: "catalog",
				},
			},
		]);
		expect(usage?.costSource).toBe("mixed");
		expect(formatUsageCost(usage!)).toBe("混合 $0.30");
	});

	it("formats billed and estimated costs explicitly", () => {
		const base = { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 2, cost: 0.3 };
		expect(formatUsageCost({ ...base, costSource: "provider" })).toBe("实付 $0.30");
		expect(formatUsageCost({ ...base, costSource: "catalog" })).toBe("估算 $0.30");
		expect(formatUsageCost({ ...base, cost: 0, costSource: "catalog" })).toBeNull();
	});

	it("shows a response model only when it differs from the requested model", () => {
		expect(assistantModelRouteLabel("virtual-coder", "openai/gpt-5.5")).toBe("virtual-coder → openai/gpt-5.5");
		expect(assistantModelRouteLabel("gpt-5.5", "gpt-5.5")).toBe("gpt-5.5");
		expect(assistantModelRouteLabel(undefined, "gpt-5.5")).toBe("gpt-5.5");
	});

	it("returns undefined when no provider usage was recorded", () => {
		expect(sumTurnUsage([{}, { usage: undefined }])).toBeUndefined();
	});
});

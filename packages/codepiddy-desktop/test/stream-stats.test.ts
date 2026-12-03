import { describe, expect, it } from "vitest";
import {
	extractStreamDurationMs,
	extractUsageSummary,
	formatFinalStats,
} from "../src/renderer/components/stream-stats.ts";

describe("extractUsageSummary (Pi core native usage)", () => {
	it("reads the full native usage shape including cost", () => {
		const summary = extractUsageSummary({
			usage: {
				input: 218,
				output: 87,
				cacheRead: 4224,
				cacheWrite: 0,
				reasoning: 23,
				totalTokens: 4529,
				cost: { input: 0.0001, output: 0.0002, cacheRead: 0, cacheWrite: 0, total: 0.0003 },
			},
		});
		expect(summary).toEqual({
			input: 218,
			output: 87,
			cacheRead: 4224,
			cacheWrite: 0,
			reasoning: 23,
			total: 4529,
			cost: 0.0003,
			costSource: "catalog",
		});
	});

	it("marks provider-reported totals separately from catalog estimates", () => {
		const providerCost = extractUsageSummary({
			usage: { input: 1, output: 1, cost: { total: 0.25, totalFromProvider: true } },
		});
		const catalogCost = extractUsageSummary({
			usage: { input: 1, output: 1, cost: { total: 0.25, totalFromProvider: false } },
		});
		expect(providerCost?.costSource).toBe("provider");
		expect(catalogCost?.costSource).toBe("catalog");
	});

	it("derives total when totalTokens is absent", () => {
		const summary = extractUsageSummary({ usage: { input: 10, output: 5, cacheRead: 2, cacheWrite: 1 } });
		expect(summary?.total).toBe(18);
		expect(summary?.cost).toBe(0);
	});

	it("returns null when there is no usable usage", () => {
		expect(extractUsageSummary(null)).toBeNull();
		expect(extractUsageSummary({})).toBeNull();
		expect(extractUsageSummary({ usage: {} })).toBeNull();
	});

	it("uses Pi duration for final token rate and never falls back to total tokens", () => {
		expect(extractStreamDurationMs({ durationMs: 6015 })).toBe(6015);
		expect(formatFinalStats({ tokens: 150, estimated: false, elapsedMs: 6000 })).toBe("25.0 tok/s");
		expect(formatFinalStats({ tokens: 761, estimated: false })).toBe("— tok/s");
	});

	it("keeps the final stats row limited to output-token throughput", () => {
		const formatted = formatFinalStats({
			tokens: 2_859,
			estimated: false,
			elapsedMs: 31_800,
			usage: {
				input: 997,
				output: 2_859,
				cacheRead: 53_000,
				cacheWrite: 0,
				reasoning: 147,
				total: 57_000,
				cost: 0.002,
				costSource: "catalog",
			},
		});
		expect(formatted).toContain("89.9 tok/s");
		expect(formatted).not.toContain("5.7万");
		expect(formatted).not.toContain("31.8s");
	});
});

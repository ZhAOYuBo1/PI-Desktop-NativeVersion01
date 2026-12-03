import { describe, expect, it } from "vitest";
import { buildTranscriptMarkers } from "../src/renderer/components/transcript-markers.ts";

describe("buildTranscriptMarkers", () => {
	it("creates exactly one marker for each user turn", () => {
		const markers = buildTranscriptMarkers([
			{ id: "system", type: "model_change" },
			{ id: "user-1", type: "user", text: "第一轮" },
			{ id: "thinking", type: "assistant", text: "思考" },
			{ id: "tool", type: "tool", text: "" },
			{ id: "answer-1", type: "assistant", text: "第一轮回答" },
			{ id: "user-2", type: "user", text: "第二轮" },
			{ id: "answer-2", type: "assistant", text: "第二轮回答" },
		]);

		expect(markers).toEqual([
			{ id: "user-1", preview: "第一轮", turn: 1 },
			{ id: "user-2", preview: "第二轮", turn: 2 },
		]);
	});

	it("uses a placeholder for an image-only user turn", () => {
		expect(buildTranscriptMarkers([{ id: "user-image", type: "user", text: "   " }])).toEqual([
			{ id: "user-image", preview: "图片消息", turn: 1 },
		]);
	});
});

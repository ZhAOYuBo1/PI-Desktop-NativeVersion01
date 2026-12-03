import { describe, expect, it } from "vitest";
import { extractToolResultImages } from "../src/renderer/components/tool-result-images.ts";

describe("tool result images", () => {
	it("extracts image blocks from tool result content without retaining arbitrary text", () => {
		expect(
			extractToolResultImages({
				role: "toolResult",
				content: [
					{ type: "text", text: "[Image saved to C:\\Temp\\pi-codemode\\one.png (image/png, 68 B)]" },
					{ type: "image", data: "iVBORw0KGgo=", mimeType: "image/png", note: "生成图片" },
					{ type: "text", text: "unrelated text" },
				],
			}),
		).toEqual([
			{
				id: "tool-image-0-iVBORw0KGgo=",
				name: "生成图片",
				mimeType: "image/png",
				data: "iVBORw0KGgo=",
				path: "C:\\Temp\\pi-codemode\\one.png",
			},
		]);
	});

	it("accepts a bare image block and rejects remote or unsupported image data", () => {
		expect(extractToolResultImages({ type: "image", data: "R0lGODlh", mimeType: "image/gif" })).toHaveLength(1);
		expect(extractToolResultImages([{ type: "image", data: "abc", mimeType: "image/svg+xml" }])).toEqual([]);
		expect(extractToolResultImages([{ type: "image", data: "", mimeType: "image/png" }])).toEqual([]);
	});
});

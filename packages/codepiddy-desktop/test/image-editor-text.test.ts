import { describe, expect, it } from "vitest";
import { COMMENT_DISPLAY_FONT_SIZE, commentCanvasFontSize } from "../src/renderer/components/image-editor-text.ts";

describe("image editor comment text scale", () => {
	it("keeps the saved comment at the same on-screen size as the input", () => {
		expect(commentCanvasFontSize(1) * 1).toBe(COMMENT_DISPLAY_FONT_SIZE);
		expect(commentCanvasFontSize(1.82) * 1.82).toBeCloseTo(COMMENT_DISPLAY_FONT_SIZE, 5);
		expect(commentCanvasFontSize(0.5) * 0.5).toBe(COMMENT_DISPLAY_FONT_SIZE);
	});
});

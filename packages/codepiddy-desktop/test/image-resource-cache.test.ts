import { describe, expect, it } from "vitest";
import { cachedImageUrl } from "../src/renderer/components/image-resource-cache.ts";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z7xQAAAAASUVORK5CYII=";

describe("transcript image resource cache", () => {
	it("reuses the same object URL for identical image data", () => {
		const first = cachedImageUrl({ data: png, mimeType: "image/png" });
		const second = cachedImageUrl({ data: png, mimeType: "image/png" });
		expect(first.startsWith("blob:")).toBe(true);
		expect(second).toBe(first);
	});

	it("does not conflate different image payloads", () => {
		const first = cachedImageUrl({ data: png, mimeType: "image/png" });
		const second = cachedImageUrl({ data: `${png}A`, mimeType: "image/png" });
		expect(second).not.toBe(first);
	});
});

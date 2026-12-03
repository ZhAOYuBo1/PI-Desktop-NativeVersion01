import { describe, expect, it } from "vitest";
import { normalizeBareLinksForMarkdown } from "../src/renderer/components/composer-link-tokens.ts";

describe("message link normalization", () => {
	it("uses composer URL boundaries for bare links", () => {
		const source = "来自 www.nipic.com（昵图网）**免费素材**，不是链接的一部分。";
		expect(normalizeBareLinksForMarkdown(source)).toBe(
			"来自 [www.nipic.com](https://www.nipic.com)（昵图网）**免费素材**，不是链接的一部分。",
		);
	});

	it("does not rewrite existing links, autolinks or code spans", () => {
		const source = "[Pi](https://example.com/pi) <https://example.com/angle> `https://example.com/code`";
		expect(normalizeBareLinksForMarkdown(source)).toBe(source);
	});

	it("does not rewrite URLs inside fenced code blocks", () => {
		const source = "```text\nwww.example.com（说明）\n```";
		expect(normalizeBareLinksForMarkdown(source)).toBe(source);
	});
});

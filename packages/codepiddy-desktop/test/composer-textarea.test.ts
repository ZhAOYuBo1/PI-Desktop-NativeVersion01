import { describe, expect, it } from "vitest";
import { splitComposerLinkSegments } from "../src/renderer/components/composer-link-tokens.ts";

describe("composer link highlighting", () => {
	it("marks http, https and www tokens without changing the text", () => {
		const value = "看 https://pi.dev/changelog，以及 www.example.com/docs。";
		const segments = splitComposerLinkSegments(value);
		expect(segments.map((segment) => segment.text).join("")).toBe(value);
		expect(segments.filter((segment) => segment.link).map((segment) => segment.text)).toEqual([
			"https://pi.dev/changelog",
			"www.example.com/docs",
		]);
	});

	it("keeps trailing sentence punctuation outside the link", () => {
		expect(splitComposerLinkSegments("https://example.com/path).")).toEqual([
			{ text: "https://example.com/path", link: true },
			{ text: ").", link: false },
		]);
	});

	it("keeps balanced parentheses that belong to the URL", () => {
		expect(splitComposerLinkSegments("https://example.com/Function_(mathematics)。")[0]).toEqual({
			text: "https://example.com/Function_(mathematics)",
			link: true,
		});
	});
});

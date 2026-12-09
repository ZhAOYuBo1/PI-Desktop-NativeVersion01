import { describe, expect, it } from "vitest";
import {
	appendComposerHistory,
	composerHistoryFromTexts,
	EMPTY_COMPOSER_HISTORY_NAVIGATION,
	navigateComposerHistory,
} from "../src/renderer/components/composer-history.ts";

describe("composer history", () => {
	it("appends sent prompts and collapses consecutive duplicates", () => {
		expect(appendComposerHistory([], "  hello  ")).toEqual(["hello"]);
		expect(appendComposerHistory(["hello"], "hello")).toEqual(["hello"]);
		expect(appendComposerHistory(["hello"], "   ")).toEqual(["hello"]);
	});

	it("builds oldest-first history from transcript user texts", () => {
		expect(composerHistoryFromTexts(["one", "", "two", "two", "three"])).toEqual(["one", "two", "three"]);
	});

	it("navigates up through entries and restores the stashed draft past the newest", () => {
		const entries = ["one", "two"];
		const first = navigateComposerHistory(entries, EMPTY_COMPOSER_HISTORY_NAVIGATION, "up", "draft");
		expect(first?.value).toBe("two");
		const second = navigateComposerHistory(entries, first!.navigation, "up", first!.value);
		expect(second?.value).toBe("one");
		const third = navigateComposerHistory(entries, second!.navigation, "up", second!.value);
		expect(third?.value).toBe("one");
		const down = navigateComposerHistory(entries, third!.navigation, "down", third!.value);
		expect(down?.value).toBe("two");
		const restored = navigateComposerHistory(entries, down!.navigation, "down", down!.value);
		expect(restored?.value).toBe("draft");
		expect(restored?.navigation).toEqual(EMPTY_COMPOSER_HISTORY_NAVIGATION);
	});

	it("leaves the key alone with no entries or when navigating down from a fresh draft", () => {
		expect(navigateComposerHistory([], EMPTY_COMPOSER_HISTORY_NAVIGATION, "up", "")).toBeNull();
		expect(navigateComposerHistory(["one"], EMPTY_COMPOSER_HISTORY_NAVIGATION, "down", "")).toBeNull();
	});
});

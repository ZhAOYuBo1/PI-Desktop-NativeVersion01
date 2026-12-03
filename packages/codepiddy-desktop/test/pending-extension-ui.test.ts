import { describe, expect, it } from "vitest";
import {
	appendPendingExtensionRequest,
	firstPendingExtensionRequest,
	removePendingExtensionRequest,
} from "../src/pending-extension-ui.ts";

describe("pending extension UI queue", () => {
	it("preserves concurrent dialogs in arrival order", () => {
		const first = { requestId: "first", title: "First" };
		const second = { requestId: "second", title: "Second" };
		const queued = appendPendingExtensionRequest(appendPendingExtensionRequest([], first), second);
		expect(firstPendingExtensionRequest(queued)).toEqual(first);
		expect(removePendingExtensionRequest(queued, "first")).toEqual([second]);
	});

	it("replaces a repeated request id instead of duplicating it", () => {
		expect(
			appendPendingExtensionRequest([{ requestId: "same", value: "old" }], {
				requestId: "same",
				value: "new",
			}),
		).toEqual([{ requestId: "same", value: "new" }]);
	});
});

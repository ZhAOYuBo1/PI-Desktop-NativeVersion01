import { describe, expect, it } from "vitest";
import { parseListPiResourcesInput } from "../src/main/ipc-validation.ts";

describe("Pi resource refresh input", () => {
	it("accepts the credential-triggered catalog refresh flag", () => {
		expect(parseListPiResourcesInput({ refreshCatalog: true })).toEqual({ refreshCatalog: true });
		expect(parseListPiResourcesInput({ refreshCatalog: false })).toEqual({});
	});

	it("rejects a non-boolean refresh flag", () => {
		expect(() => parseListPiResourcesInput({ refreshCatalog: "true" })).toThrow("refreshCatalog 必须是布尔值");
	});
});

import { describe, expect, it } from "vitest";
import { resolveWindowMaterial } from "../src/main/window-material.ts";

describe("window material capability", () => {
	it("uses acrylic on Windows 11 22H2 and newer", () => {
		expect(
			resolveWindowMaterial({
				platform: "win32",
				systemVersion: "10.0.22621",
				prefersReducedTransparency: false,
			}),
		).toBe("acrylic");
	});

	it("falls back on older Windows builds", () => {
		expect(
			resolveWindowMaterial({
				platform: "win32",
				systemVersion: "10.0.19045",
				prefersReducedTransparency: false,
			}),
		).toBe("none");
	});

	it("respects the Windows transparency preference", () => {
		expect(
			resolveWindowMaterial({
				platform: "win32",
				systemVersion: "10.0.26100",
				prefersReducedTransparency: true,
			}),
		).toBe("none");
	});

	it("does not request Windows material on other platforms", () => {
		expect(
			resolveWindowMaterial({
				platform: "darwin",
				systemVersion: "15.0.0",
				prefersReducedTransparency: false,
			}),
		).toBe("none");
	});
});

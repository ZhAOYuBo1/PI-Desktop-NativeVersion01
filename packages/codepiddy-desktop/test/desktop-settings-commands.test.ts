import { describe, expect, it } from "vitest";
import { resolveDesktopSettingsCommand } from "../src/renderer/components/desktop-settings-commands.ts";

describe("desktop settings slash commands", () => {
	it("routes /mcp to MCP settings regardless of the runtime command source", () => {
		expect(resolveDesktopSettingsCommand("mcp")).toBe("mcp");
	});

	it("keeps other desktop settings commands on their existing routes", () => {
		expect(resolveDesktopSettingsCommand("llama")).toBe("llama");
		expect(resolveDesktopSettingsCommand("debug")).toBe("diagnostics");
		expect(resolveDesktopSettingsCommand("compact")).toBeNull();
	});
});

import { describe, expect, it } from "vitest";
import { parseTerminalResizeInput, tryParseTerminalResizeInput } from "../src/main/ipc-validation.ts";

describe("terminal resize IPC validation", () => {
	it("accepts normal xterm dimensions", () => {
		expect(parseTerminalResizeInput({ terminalId: "terminal-1", cols: 120, rows: 32 })).toEqual({
			terminalId: "terminal-1",
			cols: 120,
			rows: 32,
		});
	});

	it("rejects transient zero or fractional dimensions in the strict parser", () => {
		expect(() => parseTerminalResizeInput({ terminalId: "terminal-1", cols: 0, rows: 24 })).toThrow("终端列数无效");
		expect(() => parseTerminalResizeInput({ terminalId: "terminal-1", cols: 80.5, rows: 24 })).toThrow(
			"终端列数无效",
		);
	});

	it("treats invalid layout-observer values as a no-op", () => {
		expect(tryParseTerminalResizeInput({ terminalId: "terminal-1", cols: 0, rows: 0 })).toBeNull();
		expect(tryParseTerminalResizeInput({ terminalId: "", cols: 80, rows: 24 })).toBeNull();
	});
});

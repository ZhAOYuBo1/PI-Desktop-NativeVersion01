import { describe, expect, it } from "vitest";
import {
	assistantMessageStatus,
	assistantTextOrTerminalFallback,
	shouldKeepHistoryMessage,
} from "../src/renderer/components/assistant-message-status.ts";

describe("assistant message status", () => {
	it("preserves aborted and failed messages even when their content is empty", () => {
		expect(assistantMessageStatus({ stopReason: "aborted" })).toBe("aborted");
		expect(assistantMessageStatus({ stopReason: "error" })).toBe("error");
		expect(
			shouldKeepHistoryMessage({
				role: "assistant",
				text: "",
				thinking: "",
				hasUserImages: false,
				hasToolImages: false,
				status: "aborted",
			}),
		).toBe(true);
	});

	it("restores the terminal marker text after history reload", () => {
		expect(assistantTextOrTerminalFallback("", "aborted")).toBe("本轮已中断。");
		expect(assistantTextOrTerminalFallback("", "error", "Provider failed")).toBe("Provider failed");
		expect(assistantTextOrTerminalFallback("", "error")).toBe("本轮回复失败。");
		expect(assistantTextOrTerminalFallback("已有内容", "aborted")).toBe("已有内容");
	});
});

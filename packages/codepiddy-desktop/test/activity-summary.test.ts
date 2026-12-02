import { describe, expect, it } from "vitest";
import {
	activeToolActivityLabel,
	completedToolActivitySummary,
	thinkingActivityPreview,
} from "../src/renderer/components/activity-summary.ts";

describe("process activity summary", () => {
	it("describes completed tools by what they did", () => {
		expect(completedToolActivitySummary(["read", "bash"])).toBe("读取文件并运行命令");
		expect(completedToolActivitySummary(["edit", "write", "powershell"])).toBe("修改文件并运行命令");
		expect(completedToolActivitySummary(["mcp__demo__search", "read"])).toBe("调用 mcp__demo__search并读取文件");
	});

	it("shows the current native tool and its argument summary while running", () => {
		expect(activeToolActivityLabel("read", '{"path":"src/App.tsx"}')).toBe("正在读取 src/App.tsx");
		expect(activeToolActivityLabel("powershell", '{"command":"npm run check"}')).toBe("正在运行 npm run check");
		expect(activeToolActivityLabel("custom_tool", "")).toBe("正在运行 custom_tool");
	});

	it("keeps the latest thinking text in the collapsed summary", () => {
		expect(thinkingActivityPreview("first\nsecond   third")).toBe("first second third");
		expect(thinkingActivityPreview("0123456789", 4)).toBe("…6789");
	});
});

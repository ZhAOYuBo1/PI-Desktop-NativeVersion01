import {
	type NativeToolAction,
	nativeToolAction,
	parseToolArgs,
	toolActionLabel,
	toolSummary,
} from "./tool-display.ts";

const COMPLETED_ACTION_LABELS: Record<NativeToolAction, string> = {
	read: "读取文件",
	write: "修改文件",
	edit: "修改文件",
	run: "运行命令",
	search: "搜索内容",
	find: "查找文件",
	list: "浏览目录",
};

function joinLabels(labels: string[]): string {
	if (labels.length <= 1) return labels[0] ?? "";
	if (labels.length === 2) return `${labels[0]}并${labels[1]}`;
	return `${labels.slice(0, -1).join("、")}并${labels.at(-1)}`;
}

/** 完成后的过程行只说做了什么，不再使用无信息量的“已处理”。 */
export function completedToolActivitySummary(toolNames: readonly string[]): string {
	const labels: string[] = [];
	for (const toolName of toolNames) {
		const action = nativeToolAction(toolName);
		const label = action ? COMPLETED_ACTION_LABELS[action] : `调用 ${toolName}`;
		if (!labels.includes(label)) labels.push(label);
	}
	return joinLabels(labels);
}

/** 运行中优先显示当前工具和参数，让过程行本身就是实时状态。 */
export function activeToolActivityLabel(toolName: string, rawArgs: string): string {
	const action = nativeToolAction(toolName);
	if (!action) return `正在运行 ${toolName}`;
	const summary = toolSummary(toolName, parseToolArgs(rawArgs));
	if (summary) return `正在${toolActionLabel(action)} ${summary}`;
	switch (action) {
		case "read":
			return "正在读取文件";
		case "write":
		case "edit":
			return "正在修改文件";
		case "run":
			return "正在运行命令";
		case "search":
			return "正在搜索内容";
		case "find":
			return "正在查找文件";
		case "list":
			return "正在浏览目录";
	}
}

/** 折叠的思考行显示最近一段内容，避免长思考把一行摘要撑成正文。 */
export function thinkingActivityPreview(text: string, maximum = 220): string {
	const normalized = text.replace(/\s+/g, " ").trim();
	return normalized.length > maximum ? `…${normalized.slice(-maximum)}` : normalized;
}

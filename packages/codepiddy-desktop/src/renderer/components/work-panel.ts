// 右侧工作看板：tool 事件投影（desktop-work-panel），纯函数，供 WorkPanel 与单测共用。
export type WorkPanelView = "file" | "terminal" | "review";

export interface WorkPanelEntry {
	id: string;
	toolName: string;
	title: string;
	path: string | null;
	timestamp: number;
	view: WorkPanelView;
	/** 传给 ToolCallOutput 的渲染名：write/edit 走 diff 样式，bash 走终端样式。 */
	renderName: string;
	body: string;
	isError: boolean;
	running: boolean;
}

export type PanelDiffLineType = "add" | "remove" | "context" | "hunk";

export interface PanelDiffLine {
	type: PanelDiffLineType;
	text: string;
}

export interface PanelDiffSummary {
	additions: number;
	deletions: number;
}

export interface ProjectableToolItem {
	id: string;
	name: string;
	args: string;
	text: string;
	status: "running" | "completed";
	isError: boolean;
	startedAt?: number;
	completedAt?: number;
}

const PATH_KEYS = ["file_path", "filePath", "path", "file", "absPath", "filename"];
const CONTENT_KEYS = ["content", "text", "newText", "newString"];
const OLD_CONTENT_KEYS = ["oldText", "oldString", "old_string"];
const NEW_CONTENT_KEYS = ["newText", "newString", "new_string"];

/** args 恒为 JSON 字符串，解析失败返回空对象。 */
export function parseToolArgs(args: string): Record<string, unknown> {
	if (!args) return {};
	try {
		const value: unknown = JSON.parse(args);
		if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
	} catch {}
	return {};
}

function firstString(record: Record<string, unknown>, keys: string[]): string | null {
	for (const key of keys) {
		const value = record[key];
		if (typeof value === "string" && value) return value;
	}
	return null;
}

function basename(path: string): string {
	const parts = path.split(/[/\\]/).filter(Boolean);
	return parts.length > 0 ? parts[parts.length - 1]! : path;
}

export function stripAnsi(value: string): string {
	return value.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "");
}

export function inferPanelPathFromText(value: string): string | null {
	// 新文件的 patch 第一行是 `--- /dev/null`，必须优先取 +++ 的新路径。
	const newHeader = /^\+\+\+\s+(?:[ab]\/)?(.+?)\s*$/m.exec(value);
	if (newHeader?.[1] && newHeader[1] !== "/dev/null") return normalizePanelPath(newHeader[1]);
	const oldHeader = /^---\s+(?:[ab]\/)?(.+?)\s*$/m.exec(value);
	if (oldHeader?.[1] && oldHeader[1] !== "/dev/null") return normalizePanelPath(oldHeader[1]);
	const quoted = /(?:filePath|path)["']?\s*[:=]\s*["']([^"']+)["']/i.exec(value);
	if (quoted?.[1]) return normalizePanelPath(quoted[1]);
	const replaced = /\bin\s+((?:[A-Za-z]:[\\/]|\/)[^\r\n]+?)(?:[.!]?\s*)$/i.exec(value);
	if (replaced?.[1]) return normalizePanelPath(replaced[1].trim());
	const written = /(?:created|wrote|updated|modified)\s+(?:file\s+)?([^\n]+?\.(?:[a-z0-9]+))/i.exec(value);
	return written?.[1]
		? normalizePanelPath(
				written[1]
					.trim()
					.replace(/^to\s+/i, "")
					.replace(/^["']|["']$/g, ""),
			)
		: null;
}

function buildTextDiff(oldText: string, newText: string): string {
	const oldLines = oldText.replace(/\r\n?/g, "\n").split("\n");
	const newLines = newText.replace(/\r\n?/g, "\n").split("\n");
	let prefix = 0;
	while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) {
		prefix += 1;
	}
	let suffix = 0;
	while (
		suffix < oldLines.length - prefix &&
		suffix < newLines.length - prefix &&
		oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
	) {
		suffix += 1;
	}
	const contextBefore = oldLines.slice(Math.max(0, prefix - 3), prefix);
	const contextAfter = oldLines.slice(oldLines.length - suffix, oldLines.length - suffix + 3);
	const removed = oldLines.slice(prefix, oldLines.length - suffix).map((line) => `-${line}`);
	const added = newLines.slice(prefix, newLines.length - suffix).map((line) => `+${line}`);
	const oldStart = Math.max(1, prefix - contextBefore.length + 1);
	const newStart = Math.max(1, prefix - contextBefore.length + 1);
	const oldCount = contextBefore.length + removed.length + contextAfter.length;
	const newCount = contextBefore.length + added.length + contextAfter.length;
	return [
		`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`,
		...contextBefore,
		...removed,
		...added,
		...contextAfter,
	].join("\n");
}

/** B / KB / MB 紧凑格式，与 PI-Desktop 文件树一致。 */
export function formatPanelSize(size: number): string {
	if (!Number.isFinite(size) || size < 0) return "—";
	if (size < 1024) return `${size} B`;
	if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
	return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

/** 斜杠归一化（Windows 反斜杠 → /），与 IPC 返回的相对路径口径一致。 */
export function normalizePanelPath(path: string): string {
	return path.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
}

/**
 * Convert a workspace file path to a project-relative path. Absolute paths outside
 * the project, parent traversal and non-file roots are rejected.
 */
export function toProjectRelativePath(value: string, projectRoot: string): string | null {
	const raw = value.trim().replace(/\\/g, "/");
	const root = projectRoot.trim().replace(/\\/g, "/").replace(/\/+$/, "");
	if (!raw || !root) return null;
	const lowerRaw = raw.toLowerCase();
	const lowerRoot = root.toLowerCase();
	let relative = raw;
	if (lowerRaw === lowerRoot) return null;
	if (lowerRaw.startsWith(`${lowerRoot}/`)) relative = raw.slice(root.length + 1);
	else if (/^[A-Za-z]:\//.test(raw) || raw.startsWith("/")) return null;
	relative = relative.replace(/^\.\/+/, "").replace(/^\/+/, "");
	const parts = relative.split("/").filter((part) => part && part !== ".");
	if (parts.length === 0 || parts.some((part) => part === ".." || part === "..." || part.includes("…"))) return null;
	return parts.join("/");
}

/**
 * 严格判断一段文本是不是 unified diff。
 *
 * 不能用“有行以 + 或 - 开头”这种弱判断：write 的正文可能是 Markdown 列表、
 * 分隔线或代码，`- 朝代：唐` 会被误认成删除行。必须有 @@ hunk 头，或同时出现
 * ---/+++ 文件头，才按 diff 解析。
 */
export function isUnifiedDiffText(value: string): boolean {
	if (!value) return false;
	const lines = stripAnsi(value).replace(/\r\n?/g, "\n").split("\n");
	let hasOldHeader = false;
	let hasNewHeader = false;
	for (const line of lines) {
		if (line.startsWith("@@")) return true;
		if (line.startsWith("--- ")) hasOldHeader = true;
		else if (line.startsWith("+++ ")) hasNewHeader = true;
	}
	return hasOldHeader && hasNewHeader;
}

/** write/edit/read 参数里的文件路径（归一化后），无路径返回 null。 */
export function extractPanelPath(toolName: string, args: string): string | null {
	const name = toolName.toLowerCase();
	if (name !== "write" && name !== "edit" && name !== "read") return null;
	const path = firstString(parseToolArgs(args), PATH_KEYS);
	return path ? normalizePanelPath(path) : null;
}

/** 文件类工具取路径尾名，命令类工具取首行命令，无路径回退工具名。 */
export function extractPanelTitle(toolName: string, args: string): string {
	const record = parseToolArgs(args);
	const path = firstString(record, PATH_KEYS);
	if (path) return basename(path);
	const command = firstString(record, ["command", "cmd", "script"]);
	if (command) {
		const firstLine = command.split("\n")[0]!.trim();
		return firstLine.length > 48 ? `${firstLine.slice(0, 48)}…` : firstLine;
	}
	return toolName;
}

/**
 * 看板数据源 = tool 事件投影（与时间线所见即所得，不二次读磁盘）。
 * write/edit → 文件/审阅，read → 文件，bash/powershell → 终端，其余工具返回 null。
 */
export function projectToolToPanel(item: ProjectableToolItem): WorkPanelEntry | null {
	const name = item.name.toLowerCase();
	const record = parseToolArgs(item.args);
	if (name === "write") {
		// 扩展会在 tool result 里带上执行前后生成的 patch；有 patch 就用 patch，
		// 否则退回 write 的正文，整文件按新增渲染。
		const patch = isUnifiedDiffText(item.text) ? item.text : null;
		const body = patch ?? firstString(record, CONTENT_KEYS) ?? item.text;
		if (!body && item.status !== "running") return null;
		return {
			id: item.id,
			toolName: item.name,
			title: extractPanelTitle(item.name, item.args),
			path: extractPanelPath(item.name, item.args) ?? inferPanelPathFromText(body),
			timestamp: item.completedAt ?? item.startedAt ?? Date.now(),
			view: "file",
			renderName: "write",
			body,
			isError: item.isError,
			running: item.status === "running",
		};
	}
	if (name === "edit") {
		const oldText = firstString(record, OLD_CONTENT_KEYS);
		const newText = firstString(record, NEW_CONTENT_KEYS);
		const edits = Array.isArray(record.edits)
			? record.edits.filter(
					(edit): edit is { oldText: string; newText: string } =>
						typeof edit === "object" &&
						edit !== null &&
						!Array.isArray(edit) &&
						typeof (edit as Record<string, unknown>).oldText === "string" &&
						typeof (edit as Record<string, unknown>).newText === "string",
				)
			: [];
		const generatedDiff =
			edits.length > 0
				? edits.map((edit) => buildTextDiff(edit.oldText, edit.newText)).join("\n")
				: oldText !== null && newText !== null
					? buildTextDiff(oldText, newText)
					: null;
		const argsDiff = firstString(record, ["diff"]);
		const body =
			(isUnifiedDiffText(item.text) ? item.text : null) ??
			generatedDiff ??
			(argsDiff && isUnifiedDiffText(argsDiff) ? argsDiff : null) ??
			newText ??
			item.text ??
			"";
		if (!body && item.status !== "running") return null;
		return {
			id: item.id,
			toolName: item.name,
			title: extractPanelTitle(item.name, item.args),
			path: extractPanelPath(item.name, item.args) ?? inferPanelPathFromText(body),
			timestamp: item.completedAt ?? item.startedAt ?? Date.now(),
			view: "review",
			renderName: "edit",
			body,
			isError: item.isError,
			running: item.status === "running",
		};
	}
	if (name === "read") {
		if (!item.text && item.status !== "running") return null;
		return {
			id: item.id,
			toolName: item.name,
			title: extractPanelTitle(item.name, item.args),
			path: extractPanelPath(item.name, item.args),
			timestamp: item.completedAt ?? item.startedAt ?? Date.now(),
			view: "file",
			renderName: "read",
			body: item.text,
			isError: item.isError,
			running: item.status === "running",
		};
	}
	if (name === "bash" || name === "powershell") {
		if (!item.text && item.status !== "running") return null;
		return {
			id: item.id,
			toolName: item.name,
			title: extractPanelTitle("终端输出", item.args),
			path: null,
			timestamp: item.completedAt ?? item.startedAt ?? Date.now(),
			view: "terminal",
			renderName: "bash",
			body: item.text,
			isError: item.isError,
			running: item.status === "running",
		};
	}
	return null;
}

/** 工具输出里已有 +/-/@@ 标记时直接采用；write 的原始内容按整文件新增展示。 */
export function panelDiffLines(entry: WorkPanelEntry): PanelDiffLine[] {
	const lines = stripAnsi(entry.body).replace(/\r\n?/g, "\n").split("\n");
	const unified = isUnifiedDiffText(entry.body);
	if (unified) {
		while (lines.length > 0 && /^(?:---|\+\+\+)\s/.test(lines[0]!)) lines.shift();
	}
	if (lines.at(-1) === "") lines.pop();
	const statusOnly =
		!unified &&
		/^(?:successfully|file\s+(?:created|written)|created\s+file|wrote\s+file|updated\s+file|modified\s+file)/i.test(
			lines.join("\n").trimStart(),
		);
	if (statusOnly) return [];
	const toolName = entry.toolName.toLowerCase();
	if (!unified) {
		// 没有结构化 diff 时不再猜测符号：write/edit 的正文就是变更后的内容，按新增展示；
		// 其他工具输出按普通文本展示，不染色。
		if (toolName === "write" || toolName === "edit") {
			return lines.map((text) => ({ type: "add" as const, text }));
		}
		return lines.map((text) => ({ type: "context" as const, text }));
	}
	return lines.map((line) => {
		if (line.startsWith("@@")) return { type: "hunk", text: line };
		if (line.startsWith("+")) return { type: "add", text: line.slice(1) };
		if (line.startsWith("-")) return { type: "remove", text: line.slice(1) };
		return { type: "context", text: line.startsWith(" ") ? line.slice(1) : line };
	});
}

export function summarizePanelDiff(lines: PanelDiffLine[]): PanelDiffSummary {
	let additions = 0;
	let deletions = 0;
	for (const line of lines) {
		if (line.type === "add") additions += 1;
		else if (line.type === "remove") deletions += 1;
	}
	return { additions, deletions };
}

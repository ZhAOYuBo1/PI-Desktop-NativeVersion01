import {
	BookOpen,
	Braces,
	ChevronRight,
	CircleCheck,
	CircleX,
	Clock,
	FilePlus,
	FileSearch,
	List,
	ListChecks,
	type LucideIcon,
	MessageCircleQuestion,
	Pencil,
	Plug,
	Puzzle,
	Shield,
	Terminal,
	TextSearch,
} from "lucide-react";
import { memo } from "react";
import { PiMark } from "./pi-mark.tsx";

/** 工具卡图标同样走 lucide-react，和应用图标共用一套几何语言。 */
export type ToolIconName =
	| "read"
	| "braces"
	| "terminal"
	| "edit"
	| "file-plus"
	| "text-search"
	| "file-search"
	| "list"
	| "puzzle"
	| "pi"
	| "plug"
	| "checklist"
	| "message-question"
	| "clock"
	| "check-circle"
	| "x-circle"
	| "caret"
	| "shield";

export function toolIconForTool(toolName: string): ToolIconName {
	const name = toolName.toLowerCase();
	if (name === "read") return "read";
	if (name === "codemode") return "braces";
	if (name === "bash" || name === "powershell") return "terminal";
	if (name === "edit") return "edit";
	if (name === "write") return "file-plus";
	if (name === "grep") return "text-search";
	if (name === "find") return "file-search";
	if (name === "ls") return "list";
	if (name === "skill") return "puzzle";
	if (name === "mcp") return "plug";
	if (name === "todo") return "checklist";
	if (name === "question") return "message-question";
	if (name.startsWith("mcp__")) return "plug";
	return "pi";
}

const TOOL_ICONS: Record<Exclude<ToolIconName, "pi">, LucideIcon> = {
	read: BookOpen,
	braces: Braces,
	terminal: Terminal,
	edit: Pencil,
	"file-plus": FilePlus,
	"text-search": TextSearch,
	"file-search": FileSearch,
	list: List,
	puzzle: Puzzle,
	plug: Plug,
	checklist: ListChecks,
	"message-question": MessageCircleQuestion,
	clock: Clock,
	"check-circle": CircleCheck,
	"x-circle": CircleX,
	caret: ChevronRight,
	shield: Shield,
};

export const ToolIcon = memo(function ToolIcon({
	name,
	size = 14,
	className = "",
}: {
	name: ToolIconName;
	size?: number;
	className?: string;
}) {
	if (name === "pi") return <PiMark className={`tool-glyph pi-mark ${className}`.trim()} />;
	const Icon = TOOL_ICONS[name];
	return (
		<Icon className={`app-svg-icon tool-glyph ${className}`.trim()} size={size} strokeWidth={2} aria-hidden="true" />
	);
});

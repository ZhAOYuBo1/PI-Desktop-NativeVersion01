import {
	ArrowUp,
	Braces,
	Brain,
	Bug,
	ChartColumn,
	ChevronRight,
	CircleCheck,
	CircleX,
	Clock,
	Copy,
	CornerDownLeft,
	Cpu,
	Ellipsis,
	FilePlus,
	FileSearch,
	FileText,
	Flame,
	Folder,
	GitBranch,
	Globe,
	ImagePlus,
	Import,
	Inbox,
	List,
	type LucideIcon,
	MessageCircleQuestion,
	MessagesSquare,
	Package,
	PanelLeft,
	PanelRight,
	Pencil,
	Plug,
	Plus,
	Puzzle,
	RefreshCw,
	RotateCcw,
	Search,
	Server,
	Settings,
	Share2,
	Shield,
	Shrink,
	Square,
	Terminal,
	TextSearch,
	TriangleAlert,
	Wrench,
	X,
} from "lucide-react";

/**
 * 图标统一取自 lucide-react（24 网格、2px 描边、圆角端点、无实心点缀）。
 * 之前每个图标都是手写 path，线宽、圆角半径、视觉重心各不相同，放在一起就成了
 * 「AI 拼出来」的第一眼来源。设计源文件见仓库根的 codepiddy-icons/。
 */
export type AppIconName =
	| "arrow-up"
	| "braces"
	| "branch"
	| "bug"
	| "chevron"
	| "close"
	| "compaction"
	| "copy"
	| "edit"
	| "file-plus"
	| "file-search"
	| "flame"
	| "folder"
	| "globe"
	| "image-plus"
	| "import"
	| "inbox"
	| "insert"
	| "list"
	| "message-question"
	| "messages"
	| "model"
	| "more"
	| "package"
	| "panel"
	| "plug"
	| "plus"
	| "puzzle"
	| "refresh"
	| "replay"
	| "search"
	| "server"
	| "settings"
	| "share"
	| "shield"
	| "sidebar"
	| "stats"
	| "stop"
	| "template"
	| "terminal"
	| "text-search"
	| "thinking"
	| "warning"
	| "wrench"
	| "clock"
	| "check-circle"
	| "x-circle"
	| "caret";

const APP_ICONS: Record<AppIconName, LucideIcon> = {
	"arrow-up": ArrowUp,
	braces: Braces,
	branch: GitBranch,
	bug: Bug,
	chevron: ChevronRight,
	close: X,
	compaction: Shrink,
	copy: Copy,
	edit: Pencil,
	"file-plus": FilePlus,
	"file-search": FileSearch,
	flame: Flame,
	folder: Folder,
	globe: Globe,
	"image-plus": ImagePlus,
	import: Import,
	inbox: Inbox,
	insert: CornerDownLeft,
	list: List,
	"message-question": MessageCircleQuestion,
	messages: MessagesSquare,
	model: Cpu,
	more: Ellipsis,
	package: Package,
	panel: PanelRight,
	plug: Plug,
	plus: Plus,
	puzzle: Puzzle,
	refresh: RefreshCw,
	replay: RotateCcw,
	search: Search,
	server: Server,
	settings: Settings,
	share: Share2,
	shield: Shield,
	sidebar: PanelLeft,
	stats: ChartColumn,
	stop: Square,
	template: FileText,
	terminal: Terminal,
	"text-search": TextSearch,
	thinking: Brain,
	warning: TriangleAlert,
	wrench: Wrench,
	clock: Clock,
	"check-circle": CircleCheck,
	"x-circle": CircleX,
	caret: ChevronRight,
};

export function AppIcon({ name, size = 16, className = "" }: { name: AppIconName; size?: number; className?: string }) {
	const Icon = APP_ICONS[name];
	return (
		<Icon
			className={`app-svg-icon ${className}`.trim()}
			size={size}
			strokeWidth={2}
			fill={name === "stop" ? "currentColor" : "none"}
			aria-hidden="true"
		/>
	);
}

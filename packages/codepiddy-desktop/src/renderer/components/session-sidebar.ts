import type { PiSessionSummary } from "@codepiddy/shared";

export const UNTITLED_SESSION_NAME = "PI";

const DEFAULT_TITLES = new Set(["", "new task", "new chat", "新建任务", "新对话", "未命名会话"]);

export function isDefaultSessionTitle(name: string | null | undefined): boolean {
	return DEFAULT_TITLES.has((name ?? "").trim().toLowerCase());
}

export function sessionDisplayName(name: string | null | undefined): string {
	const trimmed = (name ?? "").trim();
	return trimmed && !isDefaultSessionTitle(trimmed) ? trimmed : UNTITLED_SESSION_NAME;
}

export interface PiSessionRow extends Omit<PiSessionSummary, "name"> {
	name: string;
	selected: boolean;
	activity: NonNullable<PiSessionSummary["activity"]>;
}

const SESSION_ACTIVITY_ORDER = {
	compacting: 0,
	running: 1,
	waiting: 2,
	failed: 3,
	idle: 4,
} as const;

export function sessionActivityLabel(activity: NonNullable<PiSessionSummary["activity"]>, selected: boolean): string {
	if (activity === "compacting") return "压缩中";
	if (activity === "running") return "回复中";
	if (activity === "waiting") return "等待确认";
	if (activity === "failed") return "运行失败";
	return selected ? "当前 · 空闲" : "空闲";
}

export function buildPiSessionRows(
	sessions: PiSessionSummary[],
	selectedSessionId: string | null,
	query = "",
	options: { stableOrder?: boolean } = {},
): PiSessionRow[] {
	const normalizedQuery = query.trim().toLowerCase();
	return sessions
		.map((session) => ({
			...session,
			name: sessionDisplayName(session.name),
			preview: String(session.preview ?? ""),
			sessionId: String(session.sessionId ?? ""),
			updatedAt: String(session.updatedAt ?? ""),
			selected: session.sessionId === selectedSessionId,
			activity: session.activity ?? "idle",
		}))
		.filter(
			(row) =>
				!normalizedQuery ||
				row.name.toLowerCase().includes(normalizedQuery) ||
				row.sessionId.toLowerCase().includes(normalizedQuery) ||
				row.preview.toLowerCase().includes(normalizedQuery),
		)
		.sort((left, right) => {
			if (options.stableOrder) {
				return (
					right.createdAt.localeCompare(left.createdAt) ||
					left.name.localeCompare(right.name) ||
					left.sessionId.localeCompare(right.sessionId)
				);
			}
			return (
				SESSION_ACTIVITY_ORDER[left.activity] - SESSION_ACTIVITY_ORDER[right.activity] ||
				right.updatedAt.localeCompare(left.updatedAt) ||
				left.name.localeCompare(right.name) ||
				left.sessionId.localeCompare(right.sessionId)
			);
		});
}

export function demoPiSessions(): PiSessionSummary[] {
	const now = new Date().toISOString();
	return [
		{
			sessionId: "demo-login",
			name: "登录实现",
			path: "C:/demo/login.jsonl",
			cwd: "C:/demo",
			cwdExists: true,
			preview: "实现登录",
			messageCount: 6,
			createdAt: now,
			updatedAt: now,
			activity: "running",
		},
		{
			sessionId: "demo-bug",
			name: "白屏排查",
			path: "C:/demo/bug.jsonl",
			cwd: "C:/demo",
			cwdExists: true,
			preview: "复现白屏",
			messageCount: 3,
			createdAt: now,
			updatedAt: now,
		},
		{
			sessionId: "demo-missing-cwd",
			name: "旧目录会话",
			path: "C:/demo/old-project.jsonl",
			cwd: "C:/demo/old-project",
			cwdExists: false,
			preview: "演示原工作目录丢失后的恢复流程",
			messageCount: 9,
			createdAt: now,
			updatedAt: now,
		},
	];
}

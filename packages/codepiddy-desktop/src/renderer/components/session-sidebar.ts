import type { PiSessionSummary } from "@codepiddy/shared";

export const UNTITLED_SESSION_NAME = "未命名会话";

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
}

export function buildPiSessionRows(
	sessions: PiSessionSummary[],
	selectedSessionId: string | null,
	query = "",
): PiSessionRow[] {
	const normalizedQuery = query.trim().toLowerCase();
	return sessions
		.map((session) => ({
			...session,
			name: sessionDisplayName(session.name),
			selected: session.sessionId === selectedSessionId,
		}))
		.filter(
			(row) =>
				!normalizedQuery ||
				row.name.toLowerCase().includes(normalizedQuery) ||
				row.sessionId.toLowerCase().includes(normalizedQuery) ||
				row.preview.toLowerCase().includes(normalizedQuery),
		)
		.sort(
			(left, right) =>
				right.updatedAt.localeCompare(left.updatedAt) ||
				left.name.localeCompare(right.name) ||
				left.sessionId.localeCompare(right.sessionId),
		);
}

export function demoPiSessions(): PiSessionSummary[] {
	const now = new Date().toISOString();
	return [
		{
			sessionId: "demo-login",
			name: "登录实现",
			path: "C:/demo/login.jsonl",
			cwd: "C:/demo",
			preview: "实现登录",
			messageCount: 6,
			createdAt: now,
			updatedAt: now,
		},
		{
			sessionId: "demo-bug",
			name: "白屏排查",
			path: "C:/demo/bug.jsonl",
			cwd: "C:/demo",
			preview: "复现白屏",
			messageCount: 3,
			createdAt: now,
			updatedAt: now,
		},
	];
}

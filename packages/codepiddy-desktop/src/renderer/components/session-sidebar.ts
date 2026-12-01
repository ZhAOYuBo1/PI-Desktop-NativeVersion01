import type { AgentRole, AgentStatus, LaneKind, ProjectSessionSummary, ProjectSummary } from "@codepiddy/shared";

export const UNTITLED_SESSION_NAME = "未命名会话";

const DEFAULT_TITLES = new Set(["", "new task", "new chat", "新建任务", "新对话", "未命名会话"]);

export function isDefaultSessionTitle(name: string | null | undefined): boolean {
	return DEFAULT_TITLES.has((name ?? "").trim().toLowerCase());
}

export function sessionDisplayName(name: string | null | undefined): string {
	const trimmed = (name ?? "").trim();
	return trimmed && !isDefaultSessionTitle(trimmed) ? trimmed : UNTITLED_SESSION_NAME;
}

export interface ProjectSessionRow extends Omit<ProjectSessionSummary, "name"> {
	name: string;
	lane: LaneKind;
	role: AgentRole;
	status: Exclude<AgentStatus, "not-created">;
	displayName: string;
	selected: boolean;
}

export function buildProjectSessionRows(
	project: ProjectSummary,
	sessions: ProjectSessionSummary[],
	selectedAgentId: string | null,
	query = "",
): ProjectSessionRow[] {
	const byAgent = new Map<
		string,
		{ lane: LaneKind; role: AgentRole; status: Exclude<AgentStatus, "not-created">; displayName: string }
	>();
	for (const lane of project.lanes) {
		for (const item of lane.workItems) {
			if (item.status !== "active") continue;
			for (const slot of item.agentSlots) {
				if (!slot.currentInstanceId || slot.status === "not-created") continue;
				byAgent.set(slot.currentInstanceId, {
					lane: lane.kind,
					role: slot.role,
					status: slot.status,
					displayName: slot.displayName,
				});
			}
		}
	}
	const normalizedQuery = query.trim().toLowerCase();
	const rows: ProjectSessionRow[] = [];
	for (const session of sessions) {
		const meta = byAgent.get(session.agentInstanceId);
		if (!meta) continue;
		const name = sessionDisplayName(session.name);
		if (
			normalizedQuery &&
			!name.toLowerCase().includes(normalizedQuery) &&
			!session.sessionId.toLowerCase().includes(normalizedQuery) &&
			!session.workItemId.toLowerCase().includes(normalizedQuery)
		)
			continue;
		rows.push({ ...session, ...meta, name, selected: session.agentInstanceId === selectedAgentId });
	}
	return rows.sort((left, right) => {
		const leftRunning = left.status === "running" || left.status === "waiting" ? 0 : 1;
		const rightRunning = right.status === "running" || right.status === "waiting" ? 0 : 1;
		return (
			leftRunning - rightRunning ||
			(right.updatedAt ?? "").localeCompare(left.updatedAt ?? "") ||
			left.name.localeCompare(right.name) ||
			left.sessionId.localeCompare(right.sessionId)
		);
	});
}

export function demoProjectSessions(project: ProjectSummary): ProjectSessionSummary[] {
	const now = new Date().toISOString();
	const names = new Map<string, string>([
		["RA-001", "登录需求澄清"],
		["CODE-001", "登录实现"],
		["RA-002", "导出报告梳理"],
		["FIX-001", "白屏排查"],
	]);
	const result: ProjectSessionSummary[] = [];
	for (const lane of project.lanes) {
		for (const item of lane.workItems) {
			for (const slot of item.agentSlots) {
				if (!slot.currentInstanceId) continue;
				result.push({
					sessionId: `${slot.currentInstanceId}-session`,
					name: names.get(slot.currentInstanceId) ?? UNTITLED_SESSION_NAME,
					preview: "",
					messageCount: 0,
					createdAt: now,
					updatedAt: now,
					isCurrent: true,
					agentInstanceId: slot.currentInstanceId,
					projectId: project.id,
					workItemId: item.id,
					role: slot.role,
				});
			}
		}
	}
	return result;
}

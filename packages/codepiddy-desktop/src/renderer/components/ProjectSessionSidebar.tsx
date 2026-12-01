import type { ProjectSessionSummary, ProjectSummary } from "@codepiddy/shared";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { AppIcon } from "./app-icon.tsx";
import { PanelIconButton } from "./panel-icon-button.tsx";
import { buildProjectSessionRows, type ProjectSessionRow } from "./session-sidebar.ts";
import { StateBlock } from "./state-block.tsx";

export function ProjectSessionSidebar({
	project,
	sessions,
	selectedAgentId,
	searchQuery,
	onSelect,
	onNewSession,
	onRename,
	onDelete,
}: {
	project: ProjectSummary;
	sessions: ProjectSessionSummary[];
	selectedAgentId: string | null;
	searchQuery: string;
	onSelect(row: ProjectSessionRow): void;
	onNewSession(): void;
	onRename(row: ProjectSessionRow): void;
	onDelete(row: ProjectSessionRow): void;
}) {
	const rows = useMemo(
		() => buildProjectSessionRows(project, sessions, selectedAgentId, searchQuery),
		[project, searchQuery, selectedAgentId, sessions],
	);
	return (
		<div className="project-session-sidebar">
			<div className="project-session-heading">
				<AppIcon name="message-question" size={14} />
				<span>Pi Sessions</span>
				<span className="settings-status">{rows.length}</span>
				<PanelIconButton label="新建会话" onClick={onNewSession}>
					<Plus size={14} strokeWidth={2} />
				</PanelIconButton>
			</div>
			<div className="project-session-list">
				{rows.length === 0 ? (
					<StateBlock tone="neutral" title="暂无 Pi Session" compact />
				) : (
					rows.map((row) => (
						<div
							className={`project-session-row${row.selected ? " selected" : ""}`}
							key={`${row.agentInstanceId}:${row.sessionId}`}
						>
							<button
								type="button"
								className="project-session-open"
								title={`${row.name} · ${row.workItemId}`}
								onClick={() => onSelect(row)}
							>
								<span className={`native-session-dot status-${row.status}`} aria-hidden="true" />
								<span className="project-session-copy">
									<strong>{row.name}</strong>
									<small>{row.workItemId}</small>
								</span>
							</button>
							<div className="project-session-actions">
								<PanelIconButton label={`重命名 ${row.name}`} onClick={() => onRename(row)}>
									<Pencil size={13} strokeWidth={2} />
								</PanelIconButton>
								<PanelIconButton label={`删除 ${row.name}`} onClick={() => onDelete(row)}>
									<Trash2 size={13} strokeWidth={2} />
								</PanelIconButton>
							</div>
						</div>
					))
				)}
			</div>
		</div>
	);
}

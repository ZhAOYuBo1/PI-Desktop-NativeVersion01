import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppIcon } from "./app-icon.tsx";
import { PanelIconButton } from "./panel-icon-button.tsx";
import type { PiSessionRow } from "./session-sidebar.ts";
import {
	RECENT_SESSIONS_PAGE_SIZE,
	type SidebarProjectGroup,
	type SidebarRecentSession,
	sidebarProjectKey,
} from "./sidebar-catalog.ts";

function formatSessionTime(value: string): string {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return "";
	return new Intl.DateTimeFormat(undefined, {
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
	}).format(date);
}

function SessionRow({
	row,
	projectName,
	showProject,
	busy,
	onSelect,
	onRename,
	onDelete,
}: {
	row: PiSessionRow;
	projectName?: string;
	showProject: boolean;
	busy: boolean;
	onSelect(): void;
	onRename(): void;
	onDelete(): void;
}) {
	return (
		<div className={`session-explorer-row${row.selected ? " selected" : ""}`}>
			<button
				type="button"
				className="session-explorer-row-main"
				disabled={busy}
				onClick={onSelect}
				title={showProject && projectName ? `${row.name} · ${projectName}` : row.name}
				aria-current={row.selected ? "page" : undefined}
			>
				<span className={`session-explorer-dot activity-${row.activity}`} aria-hidden="true" />
				<span className="session-explorer-title">{row.name}</span>
				{showProject && projectName ? <span className="session-explorer-project-name">{projectName}</span> : null}
				<span className="session-explorer-time">{formatSessionTime(row.updatedAt)}</span>
			</button>
			<div className="session-explorer-actions">
				<PanelIconButton label={`重命名 ${row.name}`} onClick={onRename}>
					<Pencil size={12} strokeWidth={2} />
				</PanelIconButton>
				<PanelIconButton label={`删除 ${row.name}`} onClick={onDelete}>
					<Trash2 size={12} strokeWidth={2} />
				</PanelIconButton>
			</div>
		</div>
	);
}

export function SessionExplorer({
	recentSessions,
	projectGroups,
	expandedProjectKeys,
	busy,
	onToggleProject,
	onSelectSession,
	onNewSession,
	onRenameSession,
	onDeleteSession,
	onForgetProject,
	onCloseProject,
	onMoveProject,
}: {
	recentSessions: SidebarRecentSession[];
	projectGroups: SidebarProjectGroup[];
	expandedProjectKeys: Set<string>;
	busy: boolean;
	onToggleProject(group: SidebarProjectGroup): void;
	onSelectSession(projectRoot: string, row: PiSessionRow): void;
	onNewSession(): void;
	onRenameSession(projectRoot: string, row: PiSessionRow): void;
	onDeleteSession(projectRoot: string, row: PiSessionRow): void;
	onForgetProject(group: SidebarProjectGroup): void;
	onCloseProject(group: SidebarProjectGroup): void;
	onMoveProject(fromRoot: string, toRoot: string): void;
}) {
	const [recentLimit, setRecentLimit] = useState(RECENT_SESSIONS_PAGE_SIZE);
	const [draggingProjectRoot, setDraggingProjectRoot] = useState<string | null>(null);
	const [dragOverProjectRoot, setDragOverProjectRoot] = useState<string | null>(null);
	const suppressProjectClickRef = useRef<string | null>(null);
	const projectDragCleanupRef = useRef<(() => void) | null>(null);
	const visibleRecentSessions = recentSessions.slice(0, recentLimit);

	useEffect(() => () => projectDragCleanupRef.current?.(), []);

	function beginProjectDrag(event: React.PointerEvent<HTMLButtonElement>, group: SidebarProjectGroup): void {
		if (event.button !== 0) return;
		projectDragCleanupRef.current?.();
		const startX = event.clientX;
		const startY = event.clientY;
		let active = false;
		let overRoot: string | null = null;
		let timer = 0;
		const removeListeners = (): void => {
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", finish);
			window.removeEventListener("pointercancel", finish);
			window.clearTimeout(timer);
		};
		const finish = (): void => {
			removeListeners();
			projectDragCleanupRef.current = null;
			setDraggingProjectRoot(null);
			setDragOverProjectRoot(null);
			if (!active) return;
			suppressProjectClickRef.current = group.rootPath;
			window.setTimeout(() => {
				if (suppressProjectClickRef.current === group.rootPath) suppressProjectClickRef.current = null;
			}, 0);
			if (overRoot && overRoot !== group.rootPath) onMoveProject(group.rootPath, overRoot);
		};
		const move = (moveEvent: PointerEvent): void => {
			const distance = Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY);
			if (!active) {
				if (distance > 6) finish();
				return;
			}
			moveEvent.preventDefault();
			const target = document
				.elementFromPoint(moveEvent.clientX, moveEvent.clientY)
				?.closest<HTMLElement>("[data-project-root]");
			overRoot = target?.dataset.projectRoot ?? null;
			setDragOverProjectRoot(overRoot);
		};
		projectDragCleanupRef.current = removeListeners;
		timer = window.setTimeout(() => {
			active = true;
			overRoot = group.rootPath;
			setDraggingProjectRoot(group.rootPath);
			setDragOverProjectRoot(group.rootPath);
		}, 280);
		window.addEventListener("pointermove", move, { passive: false });
		window.addEventListener("pointerup", finish);
		window.addEventListener("pointercancel", finish);
	}
	const hiddenRecentCount = Math.max(0, recentSessions.length - visibleRecentSessions.length);
	return (
		<div className="session-explorer">
			<section className="session-explorer-section" aria-labelledby="sidebar-projects-heading">
				<div className="session-explorer-section-heading" id="sidebar-projects-heading">
					<span>项目</span>
					<span>{projectGroups.length}</span>
				</div>
				<div className="session-explorer-projects">
					{projectGroups.map((group) => {
						const expanded = expandedProjectKeys.has(sidebarProjectKey(group.rootPath));
						return (
							<div
								className={`session-explorer-project${group.current ? " current" : ""}${draggingProjectRoot === group.rootPath ? " is-dragging" : ""}${dragOverProjectRoot === group.rootPath && draggingProjectRoot !== group.rootPath ? " is-drag-over" : ""}`}
								data-project-root={group.rootPath}
								key={group.rootPath}
							>
								<div className="session-explorer-project-head">
									<button
										type="button"
										className="session-explorer-disclosure"
										aria-expanded={expanded}
										aria-label={expanded ? `收起 ${group.name}` : `展开 ${group.name}`}
										onClick={() => onToggleProject(group)}
									>
										<AppIcon name="chevron" size={13} className={expanded ? "expanded" : ""} />
									</button>
									<button
										type="button"
										className="session-explorer-project-main"
										disabled={!group.available}
										onPointerDown={(event) => beginProjectDrag(event, group)}
										onClick={() => {
											if (suppressProjectClickRef.current === group.rootPath) {
												suppressProjectClickRef.current = null;
												return;
											}
											onToggleProject(group);
										}}
										title={`${group.rootPath} · 长按拖动排序`}
									>
										<AppIcon name={group.available ? "folder" : "warning"} size={14} />
										<span>{group.name}</span>
									</button>
									{group.current ? (
										<>
											<PanelIconButton label="新建会话" onClick={onNewSession} disabled={busy}>
												<Plus size={13} strokeWidth={2} />
											</PanelIconButton>
											<PanelIconButton label="关闭项目" onClick={() => onCloseProject(group)}>
												<X size={12} strokeWidth={2} />
											</PanelIconButton>
										</>
									) : (
										<PanelIconButton
											label={`从最近项目移除 ${group.name}`}
											onClick={() => onForgetProject(group)}
										>
											<X size={12} strokeWidth={2} />
										</PanelIconButton>
									)}
								</div>
								{expanded ? (
									<div className="session-explorer-project-sessions">
										{group.sessions.length > 0 ? (
											group.sessions.map((row) => (
												<SessionRow
													key={`${group.rootPath}:${row.sessionId}`}
													row={row}
													showProject={false}
													busy={busy}
													onSelect={() => onSelectSession(group.rootPath, row)}
													onRename={() => onRenameSession(group.rootPath, row)}
													onDelete={() => onDeleteSession(group.rootPath, row)}
												/>
											))
										) : (
											<div className="session-explorer-empty">暂无会话</div>
										)}
									</div>
								) : null}
							</div>
						);
					})}
					{projectGroups.length === 0 ? <div className="session-explorer-empty">尚未打开项目</div> : null}
				</div>
			</section>

			<section className="session-explorer-section" aria-labelledby="sidebar-recent-heading">
				<div className="session-explorer-section-heading" id="sidebar-recent-heading">
					<span>最近</span>
					<span>{recentSessions.length}</span>
				</div>
				<div className="session-explorer-list session-explorer-recent">
					{visibleRecentSessions.map((entry) => (
						<SessionRow
							key={`${entry.projectRoot}:${entry.row.sessionId}:recent`}
							row={entry.row}
							projectName={entry.projectName}
							showProject
							busy={busy}
							onSelect={() => onSelectSession(entry.projectRoot, entry.row)}
							onRename={() => onRenameSession(entry.projectRoot, entry.row)}
							onDelete={() => onDeleteSession(entry.projectRoot, entry.row)}
						/>
					))}
					{hiddenRecentCount > 0 ? (
						<button
							type="button"
							className="session-explorer-load-more"
							onClick={() => setRecentLimit((limit) => limit + RECENT_SESSIONS_PAGE_SIZE)}
						>
							显示更多 {hiddenRecentCount} 条
						</button>
					) : null}
					{recentSessions.length === 0 ? <div className="session-explorer-empty">暂无会话</div> : null}
				</div>
			</section>
		</div>
	);
}

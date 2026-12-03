import type { PiSessionSummary, RecentProject } from "@codepiddy/shared";
import { buildPiSessionRows, type PiSessionRow } from "./session-sidebar.ts";

export const RECENT_SESSIONS_PAGE_SIZE = 10;

export interface SidebarProjectGroup {
	/** 与持久化展开键一致，来自 RecentProject.id / ProjectSummary.id。 */
	id: string;
	name: string;
	rootPath: string;
	available: boolean;
	current: boolean;
	sessions: PiSessionRow[];
}

export interface SidebarRecentSession {
	projectId: string;
	projectName: string;
	projectRoot: string;
	current: boolean;
	row: PiSessionRow;
}

interface CurrentProjectLike {
	id: string;
	name: string;
	rootPath: string;
}

interface ProjectSource {
	id: string;
	name: string;
	rootPath: string;
	key: string;
	available: boolean;
	current: boolean;
}

function normalizedPath(value: string): string {
	return value.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

export function sidebarProjectKey(rootPath: string): string {
	return normalizedPath(rootPath);
}

function recentTimestamp(value: string): number {
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
}

/** 项目按最近项目列表原顺序展示；当前项目只在原位标记，不移动到顶部。 */
export function buildSidebarCatalog(input: {
	currentProject: CurrentProjectLike | null;
	recentProjects: RecentProject[];
	sessionsByProject: Record<string, PiSessionSummary[]>;
	selectedSessionId: string | null;
	query?: string;
}): { projectGroups: SidebarProjectGroup[]; recentSessions: SidebarRecentSession[] } {
	const query = input.query?.trim().toLowerCase() ?? "";
	const sources: ProjectSource[] = input.recentProjects.map((recent) => ({
		id: recent.id,
		name: recent.name,
		rootPath: recent.rootPath,
		key: normalizedPath(recent.rootPath),
		available: recent.available,
		current: false,
	}));
	if (input.currentProject) {
		const key = normalizedPath(input.currentProject.rootPath);
		const index = sources.findIndex((source) => source.key === key);
		if (index >= 0) {
			const source = sources[index];
			if (source) {
				sources[index] = {
					...source,
					name: input.currentProject.name,
					rootPath: input.currentProject.rootPath,
					available: true,
					current: true,
				};
			}
		} else {
			sources.push({
				id: input.currentProject.id,
				name: input.currentProject.name,
				rootPath: input.currentProject.rootPath,
				key,
				available: true,
				current: true,
			});
		}
	}

	const projectGroups: SidebarProjectGroup[] = [];
	const recentSessions: SidebarRecentSession[] = [];
	for (const source of sources) {
		const sessions = input.sessionsByProject[source.key] ?? [];
		const selectedSessionId = source.current ? input.selectedSessionId : null;
		const allRows = buildPiSessionRows(sessions, selectedSessionId, "", { stableOrder: true });
		const projectMatches =
			Boolean(query) && (source.name.toLowerCase().includes(query) || source.rootPath.toLowerCase().includes(query));
		const matchingRows = projectMatches
			? allRows
			: query
				? buildPiSessionRows(sessions, selectedSessionId, query, { stableOrder: true })
				: allRows;
		if (!query || projectMatches || matchingRows.length > 0) {
			projectGroups.push({
				id: source.id,
				name: source.name,
				rootPath: source.rootPath,
				available: source.available,
				current: source.current,
				sessions: matchingRows,
			});
		}
		for (const row of matchingRows) {
			recentSessions.push({
				projectId: source.id,
				projectName: source.name,
				projectRoot: source.rootPath,
				current: source.current,
				row,
			});
		}
	}
	recentSessions.sort((left, right) => {
		const byRecent = recentTimestamp(right.row.updatedAt) - recentTimestamp(left.row.updatedAt);
		if (Number.isFinite(byRecent) && byRecent !== 0) return byRecent;
		return (
			left.projectName.localeCompare(right.projectName) ||
			left.row.name.localeCompare(right.row.name) ||
			left.row.sessionId.localeCompare(right.row.sessionId)
		);
	});
	return { projectGroups, recentSessions };
}

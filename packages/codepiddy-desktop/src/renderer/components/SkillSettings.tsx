import type { AgentInstanceLocator, AgentSkillSummary } from "@codepiddy/shared";
import { FolderOpen, RefreshCw, Sparkles } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { showSettingsToast } from "./settings-toast-store.ts";
import { StateBlock } from "./state-block.tsx";

export function SkillSettings({
	activeAgent,
	projectRoot,
}: {
	activeAgent: AgentInstanceLocator | null;
	projectRoot: string | null;
}) {
	const [skills, setSkills] = useState<AgentSkillSummary[]>([]);
	const [loading, setLoading] = useState(false);

	const load = useCallback(async (): Promise<void> => {
		if (!activeAgent || !("codepiddy" in window)) {
			setSkills([]);
			return;
		}
		setLoading(true);
		try {
			setSkills(await window.codepiddy.listAgentSkills(activeAgent));
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "读取 Pi Skill 失败", "error");
		} finally {
			setLoading(false);
		}
	}, [activeAgent]);

	useEffect(() => {
		void load();
	}, [load]);

	async function openFolder(scope: "user" | "project"): Promise<void> {
		if (!("codepiddy" in window)) return;
		try {
			if (scope === "user") await window.codepiddy.openUserSkillsFolder();
			else if (projectRoot) await window.codepiddy.openProjectSkillsFolder(projectRoot);
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "打开 Skill 目录失败", "error");
		}
	}

	return (
		<section className="settings-card skill-native-card">
			<div className="settings-card-heading">
				<div>
					<h2>Skills</h2>
				</div>
				<div className="skill-native-actions">
					<div className="settings-status">{skills.length} 个可用</div>
					<button className="secondary-button" type="button" disabled={loading} onClick={() => void load()}>
						<RefreshCw size={13} strokeWidth={2} /> 刷新
					</button>
					<button className="secondary-button" type="button" onClick={() => void openFolder("user")}>
						<FolderOpen size={13} strokeWidth={2} /> 用户目录
					</button>
					<button
						className="secondary-button"
						type="button"
						disabled={!projectRoot}
						onClick={() => void openFolder("project")}
					>
						<FolderOpen size={13} strokeWidth={2} /> 项目目录
					</button>
				</div>
			</div>

			{!activeAgent ? (
				<StateBlock tone="neutral" title="先打开一个 Agent Session" compact>
					选择一个已创建的 Session。
				</StateBlock>
			) : skills.length === 0 ? (
				<StateBlock tone="neutral" title="当前 Agent 没有发现 Skill" compact>
					可放入 <code>~/.pi/agent/skills</code> 或 <code>.pi/skills</code>。
				</StateBlock>
			) : (
				<div className="skill-native-list">
					{skills.map((skill) => (
						<div className="skill-native-row" key={skill.id}>
							<Sparkles size={14} strokeWidth={2} aria-hidden="true" />
							<span className="skill-native-copy">
								<strong>{skill.name}</strong>
								<small>{skill.description || skill.filePath}</small>
							</span>
							<span className="skill-native-source">{skill.sourceLabel}</span>
						</div>
					))}
				</div>
			)}
		</section>
	);
}

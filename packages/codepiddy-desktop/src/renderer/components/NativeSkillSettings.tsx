import type { AgentSkillSummary, PiResourceSnapshot } from "@codepiddy/shared";
import { FolderOpen, Puzzle, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { showSettingsToast } from "./settings-toast-store.ts";
import { StateBlock } from "./state-block.tsx";

const demoMode = import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");

const DEMO_SNAPSHOT: PiResourceSnapshot = {
	updatedAt: new Date().toISOString(),
	skills: [
		{
			id: "review",
			name: "review",
			description: "代码审核",
			filePath: "~/.pi/agent/skills/review/SKILL.md",
			source: "user",
			sourceLabel: "user",
		},
		{
			id: "release",
			name: "release",
			description: "发布检查",
			filePath: ".pi/skills/release/SKILL.md",
			source: "project",
			sourceLabel: "project",
		},
	],
	models: [],
	enabledModelIds: null,
	catalog: { version: 1, updatedAt: new Date().toISOString(), models: [], errors: [] },
	errors: [],
};

export function NativeSkillSettings({ projectRoot }: { projectRoot: string | null }) {
	const [skills, setSkills] = useState<AgentSkillSummary[]>(demoMode ? DEMO_SNAPSHOT.skills : []);
	const [loading, setLoading] = useState(false);

	const load = useCallback(async (): Promise<void> => {
		if (demoMode || !("codepiddy" in window)) return;
		setLoading(true);
		try {
			const snapshot = await window.codepiddy.listPiResources(projectRoot ? { projectRoot } : {});
			setSkills(snapshot.skills);
			if (snapshot.errors.length > 0) showSettingsToast(snapshot.errors[0] ?? "读取 Pi Skill 失败", "error");
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "读取 Pi Skill 失败", "error");
		} finally {
			setLoading(false);
		}
	}, [projectRoot]);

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
				<h2>Skills</h2>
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
			{skills.length === 0 ? (
				<StateBlock tone="neutral" icon="puzzle" title="未发现 Skill" compact />
			) : (
				<div className="skill-native-list">
					{skills.map((skill) => (
						<div className="skill-native-row" key={skill.id}>
							<Puzzle size={14} strokeWidth={2} aria-hidden="true" />
							<span className="skill-native-copy">
								<strong title={skill.name}>{skill.name}</strong>
								<small title={skill.description || "无描述"}>{skill.description || "无描述"}</small>
								<code className="skill-native-path" title={skill.filePath}>
									{skill.filePath}
								</code>
							</span>
							<span className="skill-native-source" title={skill.sourceLabel}>
								{skill.sourceLabel}
							</span>
						</div>
					))}
				</div>
			)}
		</section>
	);
}

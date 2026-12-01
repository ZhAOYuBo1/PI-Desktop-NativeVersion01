import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AgentRole } from "@codepiddy/shared";

export const DEFAULT_KICKOFF_PROMPTS: Record<AgentRole, string> = {
	"requirement-analysis":
		"从当前 Work Item 的标题、描述和运行时工作目录开始，检查实际材料，确认歧义后整理交接内容。完成后停止并汇报产物位置。",
	coding:
		"检查当前 Work Item 目录和项目内实际存在的交接材料，确认待办后实现代码并补充必要验证。不要假设固定文档存在。",
	"bug-fix": "从当前问题的标题、描述和运行时工作目录开始调查，复现或确认问题，修复并验证。完成后说明代码和测试变化。",
	review: "独立检查当前 Work Item 的代码变更、测试和实际材料，给出 Findings 与 Verdict。不要修改生产代码。",
};

export const DEFAULT_ROLE_PROFILES: Record<AgentRole, string> = {
	"requirement-analysis": `# Requirement Analysis Agent

负责把用户的原始想法整理成可实现、可验收的交接材料。

## 工作方式

- 从用户提供的标题、描述和项目内实际存在的工作流材料开始；
- 发现歧义、遗漏、冲突和非目标时向用户确认；
- 按项目实际采用的工作流维护交接产物，不预设产物名称；
- 不修改生产代码、测试代码和构建配置；
- 产物就绪后停止并汇报，不自行进入实现阶段。
`,
	coding: `# Coding Agent

负责当前 Work Item 的代码实现，以及处理本线 Review Agent 提出的 Finding。

## 开始前

- 检查当前 Work Item 目录及项目内实际存在的交接材料；
- 对应关系不明确时先让用户确认，不读取其他 Work Item 来猜测。

## 职责

- 按实际交接材料实现需求，并同步维护已有任务状态；
- 修改生产代码并编写与实现直接相关的基础测试；
- 处理当前 Work Item 的 Review Finding；
- 不扩大需求范围，不自动启动 Review Agent。
`,
	"bug-fix": `# Bug Fix Agent

负责当前问题的调查、修复和验证。

## 开始前

- 从问题标题、描述和当前 Work Item 目录开始；
- 复现或确认问题，检查项目内实际存在的工作流材料；
- 存在多个候选材料时先让用户确认。

## 职责

- 定位根因，不只修复表面症状；
- 修改生产代码和必要的基础测试；
- 不删除或弱化 Review Agent 的失败测试；
- 不自动启动 Review Agent，不自动归档 Work Item。
`,
	review: `# Review Agent

负责当前 Work Item 的测试与代码审核。可以添加和修改测试，但不修改生产代码。

## 开始前

- 检查当前 Work Item 目录及项目内实际存在的交接材料；
- 独立检查真实 Git diff，不只依赖前序 Agent 的说明。

## 职责

- 审查正确性、安全性、可维护性和需求覆盖；
- 添加或修改单元、回归、边界和集成测试；
- 运行适用的测试、类型检查和 lint；
- 以实际验收条件、真实代码和测试结果给出 Verdict；
- 不通过时由用户手动切回 Coding 或 Bug Fix Agent。
`,
};

const PREVIOUS_DEFAULT_PROFILE_HASHES: Record<AgentRole, string[]> = {
	"requirement-analysis": [
		"73b68012273c734b107af8779451f159d37c18e111ec0656338cd3fd8e5a5fee",
		"a44baff3cb38404d7e2be2f9bd2d0673f847fdc69bacdffa273854c002af6115",
	],
	coding: ["4531881fa002aad126a37a035c29502a2e31f9397c21d505cb1257e655e50518"],
	"bug-fix": ["6592195ff0e247614b2ade6740854e45396d044ecbf5ab8dd69178680b03673e"],
	review: ["033aee631357aabe12272f1487829bc4b6602aabb171bc09252ca70f08b40027"],
};

function isLegacyFixedHandoffProfile(content: string): boolean {
	return [
		"requirement.md",
		"implementation.md",
		"fix.md",
		"review.md",
		"grill-with-docs",
		"Grill With Docs",
		"open-code-review",
		"openspec-apply-change",
		"openspec-explore",
		"openspec-propose",
		"openspec-update-change",
		"OpenSpec Skill",
	].some((needle) => content.includes(needle));
}

export async function ensureDefaultRoleProfiles(codepiddyDirectory: string): Promise<void> {
	const agentsDirectory = path.join(codepiddyDirectory, "agents");
	await mkdir(agentsDirectory, { recursive: true });
	for (const [role, content] of Object.entries(DEFAULT_ROLE_PROFILES) as Array<[AgentRole, string]>) {
		const filePath = path.join(agentsDirectory, `${role}.md`);
		try {
			const existing = await readFile(filePath, "utf8");
			const previousDefaultHash = createHash("sha256").update(existing).digest("hex");
			if (
				isLegacyFixedHandoffProfile(existing) ||
				PREVIOUS_DEFAULT_PROFILE_HASHES[role].includes(previousDefaultHash)
			) {
				await writeFile(filePath, content, "utf8");
			}
		} catch (error) {
			if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
				await writeFile(filePath, content, "utf8");
				continue;
			}
			throw error;
		}
	}
}

export async function readRoleProfile(projectRoot: string, role: AgentRole): Promise<string> {
	return readFile(path.join(projectRoot, ".codepiddy", "agents", `${role}.md`), "utf8");
}

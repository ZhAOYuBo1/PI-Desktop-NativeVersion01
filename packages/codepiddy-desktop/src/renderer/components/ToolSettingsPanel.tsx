import type {
	AgentInstanceLocator,
	AgentToolInventorySnapshot,
	McpExposure,
	McpServerSummary,
	PiBuiltinToolName,
	SettingsStatus,
	ToolSettings,
} from "@codepiddy/shared";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppIcon } from "./app-icon.tsx";
import { SettingsCheckbox } from "./settings-checkbox.tsx";
import { showSettingsToast } from "./settings-toast-store.ts";
import { StateBlock } from "./state-block.tsx";

const demoMode = import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");

const PI_BUILTIN_TOOL_NAMES = [
	"read",
	"bash",
	"powershell",
	"edit",
	"write",
	"grep",
	"find",
	"ls",
] as const satisfies readonly PiBuiltinToolName[];

const PI_DEFAULT_TOOL_NAMES = ["read", "bash", "edit", "write"];

const TOOL_OPTIONS: Array<{ name: string; description: string; kind: "内置" | "扩展" }> = [
	{ name: "read", description: "读取文件和图片", kind: "内置" },
	{ name: "bash", description: "通过 bash 执行命令", kind: "内置" },
	{ name: "powershell", description: "通过 PowerShell 执行命令", kind: "内置" },
	{ name: "edit", description: "精确修改文件内容", kind: "内置" },
	{ name: "write", description: "创建或覆盖文件", kind: "内置" },
	{ name: "grep", description: "搜索文件内容", kind: "内置" },
	{ name: "find", description: "按路径和 glob 查找文件", kind: "内置" },
	{ name: "ls", description: "列出目录内容", kind: "内置" },
	{ name: "codemode", description: "用 JavaScript 批量调用工具", kind: "扩展" },
];

const DEMO_MCP_SERVERS: McpServerSummary[] = [
	{
		name: "filesystem",
		transport: "stdio",
		command: "npx",
		args: ["-y", "@modelcontextprotocol/server-filesystem@2026.1.14"],
		url: null,
		env: {},
		headers: {},
		enabled: true,
		protocol: "auto",
		exposure: "codemode",
		toolExposure: {},
		description: "Filesystem access tools",
		timeout: 30,
		oauth: null,
		authProvider: null,
		projectOverride: null,
	},
	{
		name: "chrome-devtools",
		transport: "stdio",
		command: "npx",
		args: ["-y", "chrome-devtools-mcp@1.6.0"],
		url: null,
		env: {},
		headers: {},
		enabled: true,
		protocol: "auto",
		exposure: "codemode",
		toolExposure: {},
		description: "Browser inspection and automation tools",
		timeout: 30,
		oauth: null,
		authProvider: null,
		projectOverride: null,
	},
];

function effectiveEnabled(server: McpServerSummary): boolean {
	return server.projectOverride?.enabled ?? server.enabled;
}

function effectiveExposure(server: McpServerSummary): McpExposure {
	return server.projectOverride?.exposure ?? server.exposure;
}

function effectiveToolExposure(server: McpServerSummary): Record<string, McpExposure> {
	return {
		...server.toolExposure,
		...(server.projectOverride?.toolExposure ?? {}),
	};
}

function runtimeToolStatus(snapshot: AgentToolInventorySnapshot | null, name: string): string {
	const tool = snapshot?.tools.find((entry) => entry.name === name);
	if (!tool) return snapshot ? "未发现" : "等待 Agent";
	if (tool.active) return "已启用";
	if (tool.exposure === "deferred") return "按需加载";
	if (tool.exposure === "codemode") return "脚本可用";
	if (tool.exposure === "hidden") return "隐藏";
	return "未激活";
}

export function ToolSettingsPanel({
	settings,
	projectRoot,
	activeAgent,
	onStatusChange,
	onOpenMcp,
	onSaved,
}: {
	settings: ToolSettings | null;
	projectRoot: string | null;
	activeAgent?: AgentInstanceLocator | null;
	onStatusChange?: (status: SettingsStatus) => void;
	onOpenMcp: () => void;
	onSaved?: () => Promise<string | null> | string | null;
}) {
	const [draft, setDraft] = useState<ToolSettings>(
		() => settings ?? { defaultTools: null, advancedDefaultTools: null },
	);
	const [dirty, setDirty] = useState(false);
	const [saving, setSaving] = useState(false);
	const [servers, setServers] = useState<McpServerSummary[] | null>(demoMode ? DEMO_MCP_SERVERS : null);
	const [serversLoading, setServersLoading] = useState(false);
	const [toolInventory, setToolInventory] = useState<AgentToolInventorySnapshot | null>(null);
	const [toolInventoryLoading, setToolInventoryLoading] = useState(false);

	useEffect(() => {
		setDraft(settings ?? { defaultTools: null, advancedDefaultTools: null });
		setDirty(false);
	}, [settings]);

	const loadMcpServers = useCallback(async (): Promise<void> => {
		if (demoMode) {
			setServers(DEMO_MCP_SERVERS);
			return;
		}
		if (!("codepiddy" in window)) {
			setServers([]);
			return;
		}
		setServersLoading(true);
		try {
			setServers(await window.codepiddy.listMcpServers(projectRoot ?? undefined));
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "读取 MCP 配置失败", "error");
		} finally {
			setServersLoading(false);
		}
	}, [projectRoot]);

	useEffect(() => {
		void loadMcpServers();
	}, [loadMcpServers]);

	const loadToolInventory = useCallback(async (): Promise<void> => {
		if (demoMode || !activeAgent || !("codepiddy" in window)) {
			setToolInventory(null);
			return;
		}
		setToolInventoryLoading(true);
		try {
			setToolInventory(await window.codepiddy.getAgentToolInventory(activeAgent));
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "读取 Agent 工具清单失败", "error");
		} finally {
			setToolInventoryLoading(false);
		}
	}, [activeAgent]);

	useEffect(() => {
		void loadToolInventory();
	}, [loadToolInventory]);

	const effectiveTools = new Set<string>(draft.defaultTools ?? PI_DEFAULT_TOOL_NAMES);
	const advanced = draft.advancedDefaultTools !== null;
	const custom = draft.defaultTools !== null || advanced;

	function toggleTool(name: string, checked: boolean): void {
		const next = new Set<string>(draft.defaultTools ?? PI_DEFAULT_TOOL_NAMES);
		if (checked) next.add(name);
		else next.delete(name);
		setDraft({
			defaultTools: [
				...PI_BUILTIN_TOOL_NAMES.filter((tool) => next.has(tool)),
				...(next.has("codemode") ? ["codemode"] : []),
			],
			advancedDefaultTools: null,
		});
		setDirty(true);
	}

	function resetToPiDefault(): void {
		setDraft({ defaultTools: null, advancedDefaultTools: null });
		setDirty(true);
	}

	function useCodePIddySelection(): void {
		setDraft({
			defaultTools: draft.defaultTools ?? PI_DEFAULT_TOOL_NAMES,
			advancedDefaultTools: null,
		});
		setDirty(true);
	}

	async function save(): Promise<void> {
		if (saving) return;
		if (demoMode || !("codepiddy" in window)) {
			setDirty(false);
			showSettingsToast("工具设置已保存。", "success");
			return;
		}
		setSaving(true);
		try {
			const status = await window.codepiddy.saveToolSettings(draft);
			setDraft(status.tools);
			setDirty(false);
			onStatusChange?.(status);
			const refreshMessage = (await onSaved?.()) ?? "工具设置已保存；新启动或重置后的 Agent 生效。";
			showSettingsToast(refreshMessage, "success");
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "保存工具设置失败", "error");
		} finally {
			setSaving(false);
		}
	}

	const activeToolCount = toolInventory?.activeToolNames.length ?? 0;
	const runtimeToolCount = toolInventory?.tools.length ?? 0;
	const enabledMcpCount = servers?.filter(effectiveEnabled).length ?? null;

	return (
		<>
			<section className="settings-card tool-settings-card">
				<div className="settings-card-heading">
					<div>
						<h2>默认工具</h2>
						<p>
							选择新 Agent 启动时默认激活的 Pi 工具，写入原生 <code>settings.json</code> 的{" "}
							<code>defaultTools</code>。
						</p>
					</div>
					<div className="skill-settings-actions">
						<div className="settings-status">{advanced ? "Pi 高级" : custom ? "自定义" : "Pi 默认"}</div>
						<button className="secondary-button" type="button" disabled={!custom} onClick={resetToPiDefault}>
							恢复 Pi 默认
						</button>
						{advanced ? (
							<button className="secondary-button" type="button" onClick={useCodePIddySelection}>
								改用 CodePIddy 选择
							</button>
						) : null}
					</div>
				</div>

				{advanced ? (
					<StateBlock tone="warning" compact title="settings.json 使用 Pi 高级工具选择">
						<div className="tool-settings-advanced-list">
							{draft.advancedDefaultTools?.map((entry) => (
								<code key={entry}>{entry}</code>
							))}
						</div>
						这里包含 +name / -name 或扩展工具名，CodePIddy 不会自动改写。
					</StateBlock>
				) : null}

				<div className="tool-settings-grid">
					{TOOL_OPTIONS.map((tool) => (
						<SettingsCheckbox
							className="tool-settings-option"
							key={tool.name}
							disabled={advanced}
							checked={effectiveTools.has(tool.name)}
							onChange={(checked) => toggleTool(tool.name, checked)}
							trailing={
								<span className={`tool-settings-kind${tool.kind === "扩展" ? " is-extension" : ""}`}>
									{tool.kind}
								</span>
							}
						>
							<span className="tool-settings-option-copy">
								<strong>{tool.name}</strong>
								<small>{tool.description}</small>
							</span>
						</SettingsCheckbox>
					))}
				</div>

				<StateBlock tone="neutral" icon="settings" compact>
					Pi 默认集合是 <code>read / bash / edit / write</code>。扩展工具和 MCP 由各自配置管理。
				</StateBlock>

				<div className="settings-actions">
					<button className="primary-button" type="button" disabled={saving || !dirty} onClick={() => void save()}>
						{saving ? "保存中…" : "保存工具设置"}
					</button>
				</div>
				<small>保存后空闲 Agent 会自动重连；运行中的 Agent 停止或手动重连后生效。</small>
			</section>

			<section className="settings-card tool-runtime-card">
				<div className="settings-card-heading">
					<div>
						<h2>运行状态</h2>
						<p>读取当前 Agent 实际加载的工具，以及当前项目的 MCP 服务。</p>
					</div>
					<div className="skill-settings-actions">
						<span className="settings-status">
							{toolInventory
								? `${activeToolCount} / ${runtimeToolCount} 已激活`
								: toolInventoryLoading
									? "读取中"
									: "等待 Agent"}
						</span>
						<button
							className="work-panel-icon-button"
							type="button"
							aria-label="刷新 Agent 工具清单"
							title="刷新 Agent 工具清单"
							disabled={toolInventoryLoading || !activeAgent}
							onClick={() => void loadToolInventory()}
						>
							<RefreshCw size={14} strokeWidth={2} />
						</button>
					</div>
				</div>

				<div className="tool-runtime-summary">
					<div>
						<span>Agent 工具</span>
						<strong>{toolInventory ? `${activeToolCount} / ${runtimeToolCount}` : "—"}</strong>
						<small>已激活 / 已加载</small>
					</div>
					<div>
						<span>Codemode</span>
						<strong>{runtimeToolStatus(toolInventory, "codemode")}</strong>
						<small>当前 Session</small>
					</div>
					<div>
						<span>MCP 服务</span>
						<strong>{enabledMcpCount === null ? "—" : enabledMcpCount}</strong>
						<small>{servers ? `共 ${servers.length} 个` : "读取中"}</small>
					</div>
				</div>

				<div className="tool-catalog-section">
					<div className="tool-catalog-heading">
						<div>
							<h3>当前 Agent</h3>
							<p>来源、曝光方式和激活状态均来自 Pi runtime。</p>
						</div>
					</div>
					{toolInventoryLoading && toolInventory === null ? (
						<StateBlock tone="loading" title="正在读取 Agent 工具清单" compact />
					) : toolInventory ? (
						<details className="tool-runtime-details">
							<summary>
								<span>查看全部 {toolInventory.tools.length} 个工具</span>
								<small>{toolInventory.activeToolNames.length} 个当前激活</small>
							</summary>
							<div className="tool-catalog-list">
								{toolInventory.tools.map((tool) => (
									<div className={`tool-catalog-row${tool.active ? "" : " is-disabled"}`} key={tool.name}>
										<div className="tool-catalog-icon">
											<AppIcon
												name={tool.name === "mcp" ? "plug" : tool.name === "codemode" ? "braces" : "search"}
											/>
										</div>
										<div className="tool-catalog-copy">
											<strong>{tool.name}</strong>
											<small title={tool.path || tool.description}>
												{tool.source} · {tool.exposure}
												{tool.scope !== "unknown" ? ` · ${tool.scope}` : ""}
											</small>
										</div>
										<span className={`tool-settings-badge${tool.active ? " is-enabled" : ""}`}>
											{tool.active ? "已启用" : tool.exposure}
										</span>
									</div>
								))}
							</div>
							{toolInventory.errors.length > 0 ? (
								<StateBlock tone="warning" title="工具清单诊断" compact>
									{toolInventory.errors.join("；")}
								</StateBlock>
							) : null}
						</details>
					) : (
						<StateBlock tone="neutral" title="尚未读取到运行时工具" compact>
							打开一个 Agent Session 后可查看 Pi 实际加载结果。
						</StateBlock>
					)}
				</div>

				<div className="tool-catalog-section">
					<div className="tool-catalog-heading">
						<div>
							<h3>MCP 服务</h3>
							<p>当前项目的有效开关与工具曝光。</p>
						</div>
						<div className="skill-settings-actions">
							<button
								className="work-panel-icon-button"
								type="button"
								aria-label="刷新 MCP 配置"
								title="刷新 MCP 配置"
								disabled={serversLoading}
								onClick={() => void loadMcpServers()}
							>
								<RefreshCw size={14} strokeWidth={2} />
							</button>
							<button className="secondary-button" type="button" onClick={onOpenMcp}>
								打开 MCP 设置
							</button>
						</div>
					</div>

					{serversLoading && servers === null ? (
						<StateBlock tone="loading" title="正在读取 MCP 配置" compact>
							正在检查项目级覆盖和工具级 exposure。
						</StateBlock>
					) : servers && servers.length > 0 ? (
						<div className="tool-mcp-list">
							{servers.map((server) => {
								const enabled = effectiveEnabled(server);
								const exposure = effectiveExposure(server);
								const toolExposure = effectiveToolExposure(server);
								const overrides = Object.entries(toolExposure);
								return (
									<div className={`tool-mcp-row${enabled ? "" : " is-disabled"}`} key={server.name}>
										<div className="tool-mcp-icon">
											<AppIcon name="plug" />
										</div>
										<div className="tool-mcp-copy">
											<strong>{server.name}</strong>
											<small>{server.description || server.transport}</small>
											<small>
												{overrides.length > 0
													? overrides.map(([tool, value]) => `${tool}=${value}`).join(" · ")
													: "工具级 exposure 继承服务级"}
											</small>
										</div>
										<div className="tool-mcp-badges">
											<span className={`tool-settings-badge${enabled ? " is-enabled" : ""}`}>
												{enabled ? "启用" : "禁用"}
											</span>
											<span className="tool-settings-badge">{exposure}</span>
										</div>
									</div>
								);
							})}
						</div>
					) : (
						<StateBlock
							tone="neutral"
							icon="plug"
							title="未配置 MCP 服务"
							compact
							actions={
								<button className="secondary-button" type="button" onClick={onOpenMcp}>
									配置 MCP 服务
								</button>
							}
						>
							添加 MCP 服务后，这里会显示服务级和工具级 exposure。
						</StateBlock>
					)}
				</div>
			</section>
		</>
	);
}

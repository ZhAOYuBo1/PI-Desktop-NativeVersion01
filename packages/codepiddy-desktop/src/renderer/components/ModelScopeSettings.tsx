import type { AgentInstanceLocator, AgentModelOption, AgentModelSelection } from "@codepiddy/shared";
import { ChevronDown, ChevronUp, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ProviderIcon } from "./provider-icon.tsx";
import { SettingsCheckbox } from "./settings-checkbox.tsx";
import { showSettingsToast } from "./settings-toast-store.ts";

const demoMode = import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");

const DEMO_MODELS: AgentModelOption[] = [
	{ provider: "openai", id: "gpt-5.5", name: "GPT-5.5", reasoning: true },
	{ provider: "openai", id: "gpt-5.4-mini", name: "GPT-5.4 Mini", reasoning: true },
	{ provider: "anthropic", id: "claude-sonnet-4-6", name: "Claude Sonnet 4.6", reasoning: true },
];

function modelId(model: AgentModelOption): string {
	return `${model.provider}/${model.id}`;
}

function normalizeSelection(selection: string[], allIds: string[]): string[] | null {
	return selection.length === allIds.length && allIds.every((id) => selection.includes(id)) ? null : selection;
}

export function ModelScopeSettings({
	projectRoot,
	activeAgent,
	refreshToken = 0,
	onSelectionChange,
}: {
	projectRoot: string | null;
	activeAgent?: AgentInstanceLocator | null;
	refreshToken?: number;
	onSelectionChange?: (locator: AgentInstanceLocator, selection: AgentModelSelection) => void;
}) {
	const [models, setModels] = useState<AgentModelOption[]>(demoMode ? DEMO_MODELS : []);
	const [enabledModelIds, setEnabledModelIds] = useState<string[] | null>(null);
	const [draft, setDraft] = useState<string[] | null>(null);
	const [search, setSearch] = useState("");
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	const load = useCallback(async (): Promise<void> => {
		if (refreshToken < 0 || demoMode || !("codepiddy" in window)) return;
		setLoading(true);
		try {
			const snapshot = await window.codepiddy.listPiResources(projectRoot ? { projectRoot } : {});
			setModels(snapshot.models);
			setEnabledModelIds(snapshot.enabledModelIds);
			setDraft(snapshot.enabledModelIds);
			if (snapshot.errors.length > 0) showSettingsToast(snapshot.errors[0] ?? "读取模型目录失败", "error");
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "读取模型目录失败", "error");
		} finally {
			setLoading(false);
		}
	}, [projectRoot, refreshToken]);

	useEffect(() => {
		void load();
	}, [load]);

	const allIds = useMemo(() => models.map(modelId), [models]);
	const enabledIds = useMemo(() => (draft === null ? allIds : draft), [allIds, draft]);
	const enabledSet = useMemo(() => new Set(enabledIds), [enabledIds]);
	const dirty = useMemo(() => {
		if (draft === null || enabledModelIds === null) return draft !== enabledModelIds;
		return draft.length !== enabledModelIds.length || draft.some((id, index) => id !== enabledModelIds[index]);
	}, [draft, enabledModelIds]);
	const normalizedSearch = search.trim().toLowerCase();
	const enabledOrder = useMemo(
		() => (draft === null ? new Map<string, number>() : new Map(enabledIds.map((id, index) => [id, index] as const))),
		[draft, enabledIds],
	);
	const visibleModels = useMemo(
		() =>
			models.filter((model) =>
				`${model.provider} ${model.name} ${model.id}`.toLowerCase().includes(normalizedSearch),
			),
		[models, normalizedSearch],
	);
	const providerEnabledCounts = useMemo(() => {
		const counts = new Map<string, number>();
		if (draft === null) return counts;
		for (const model of visibleModels) {
			if (!enabledSet.has(modelId(model))) continue;
			counts.set(model.provider, (counts.get(model.provider) ?? 0) + 1);
		}
		return counts;
	}, [draft, enabledSet, visibleModels]);
	const visibleProviders = useMemo(
		() =>
			[...new Set(visibleModels.map((model) => model.provider))].sort((left, right) => {
				const leftEnabled = providerEnabledCounts.get(left) ?? 0;
				const rightEnabled = providerEnabledCounts.get(right) ?? 0;
				return rightEnabled - leftEnabled || left.localeCompare(right);
			}),
		[providerEnabledCounts, visibleModels],
	);

	function materializedSelection(): string[] {
		return draft === null ? [...allIds] : [...draft];
	}

	function toggleModel(id: string): void {
		const current = materializedSelection();
		const next = current.includes(id) ? current.filter((candidate) => candidate !== id) : [...current, id];
		setDraft(normalizeSelection(next, allIds));
	}

	function toggleProvider(provider: string): void {
		const providerIds = models.filter((model) => model.provider === provider).map(modelId);
		const allProviderEnabled = providerIds.every((id) => enabledSet.has(id));
		const current = materializedSelection();
		const next = allProviderEnabled
			? current.filter((id) => !providerIds.includes(id))
			: [...current, ...providerIds.filter((id) => !current.includes(id))];
		setDraft(normalizeSelection(next, allIds));
	}

	function moveModel(id: string, direction: -1 | 1): void {
		const current = materializedSelection();
		const index = current.indexOf(id);
		const nextIndex = index + direction;
		if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return;
		const next = [...current];
		next[index] = current[nextIndex] ?? "";
		next[nextIndex] = id;
		setDraft(normalizeSelection(next, allIds));
	}

	async function save(): Promise<void> {
		if (demoMode || !("codepiddy" in window)) return;
		setSaving(true);
		try {
			const nextEnabled = draft === null ? null : materializedSelection();
			const snapshot = await window.codepiddy.setPiModelScope({ enabledModelIds: nextEnabled });
			setModels(snapshot.models);
			setEnabledModelIds(snapshot.enabledModelIds);
			setDraft(snapshot.enabledModelIds);
			if (activeAgent) {
				const result = await window.codepiddy.refreshAgentModelScope(activeAgent);
				onSelectionChange?.(activeAgent, result.selection);
			}
		} catch (caught) {
			showSettingsToast(caught instanceof Error ? caught.message : "保存常用模型失败", "error");
		} finally {
			setSaving(false);
		}
	}

	return (
		<section className="settings-card model-scope-card">
			<div className="settings-card-heading">
				<h2>常用模型</h2>
				<div className="model-scope-actions">
					<div className={`settings-status${dirty ? " is-warning" : ""}`}>
						{draft === null ? "全部常用" : `${enabledIds.length} / ${allIds.length} 常用`}
						{dirty ? " · 未保存" : ""}
					</div>
					<button
						className="work-panel-icon-button"
						type="button"
						aria-label="刷新模型"
						title="刷新模型"
						disabled={loading || saving}
						onClick={() => void load()}
					>
						<RefreshCw size={14} strokeWidth={2} />
					</button>
				</div>
			</div>
			<div className="model-scope-toolbar">
				<label className="model-scope-search">
					<Search size={14} strokeWidth={2} aria-hidden="true" />
					<input
						value={search}
						onChange={(event) => setSearch(event.target.value)}
						placeholder="搜索模型或 Provider"
						aria-label="搜索模型或 Provider"
					/>
				</label>
				<div className="model-scope-bulk-actions">
					<button className="secondary-button" type="button" onClick={() => setDraft(null)}>
						全部设为常用
					</button>
					<button className="secondary-button" type="button" onClick={() => setDraft([])}>
						清空常用
					</button>
				</div>
			</div>
			<div className="model-scope-list">
				{visibleProviders.map((provider) => {
					const providerModels = visibleModels
						.filter((model) => model.provider === provider)
						.sort((left, right) => {
							const leftIndex = enabledOrder.get(modelId(left));
							const rightIndex = enabledOrder.get(modelId(right));
							if (leftIndex === undefined && rightIndex === undefined) return 0;
							if (leftIndex === undefined) return 1;
							if (rightIndex === undefined) return -1;
							return leftIndex - rightIndex;
						});
					const providerIds = providerModels.map(modelId);
					const providerEnabled = providerIds.length > 0 && providerIds.every((id) => enabledSet.has(id));
					return (
						<section className="model-scope-provider" key={provider}>
							<div className="model-scope-provider-heading">
								<ProviderIcon providerId={provider} size={15} />
								<strong>{provider}</strong>
								<span>
									{providerIds.filter((id) => enabledSet.has(id)).length}/{providerIds.length}
								</span>
								<button
									className="model-scope-provider-toggle"
									type="button"
									aria-pressed={providerEnabled}
									onClick={() => toggleProvider(provider)}
								>
									{providerEnabled ? "取消常用" : "全部设为常用"}
								</button>
							</div>
							<div className="model-scope-model-list">
								{providerModels.map((model) => {
									const id = modelId(model);
									const enabled = enabledSet.has(id);
									return (
										<div className={`model-scope-row${enabled ? " is-enabled" : ""}`} key={id}>
											<SettingsCheckbox
												className="model-scope-check"
												checked={enabled}
												onChange={() => toggleModel(id)}
											>
												<span className="model-scope-model-copy">
													<strong>{model.name}</strong>
													<small title={id}>{id}</small>
												</span>
											</SettingsCheckbox>
											<span className="model-scope-reorder">
												<button
													type="button"
													aria-label={`上移 ${model.name}`}
													disabled={!enabled}
													onClick={() => moveModel(id, -1)}
												>
													<ChevronUp size={14} />
												</button>
												<button
													type="button"
													aria-label={`下移 ${model.name}`}
													disabled={!enabled}
													onClick={() => moveModel(id, 1)}
												>
													<ChevronDown size={14} />
												</button>
											</span>
										</div>
									);
								})}
							</div>
						</section>
					);
				})}
				{visibleModels.length === 0 ? <p className="provider-empty">没有匹配的模型。</p> : null}
			</div>
			<div className="settings-actions">
				<button
					className="primary-button"
					type="button"
					disabled={saving || loading || !dirty}
					onClick={() => void save()}
				>
					{saving ? "保存中…" : "保存常用模型"}
				</button>
			</div>
		</section>
	);
}

import type {
	SpecialModelCatalogEntry,
	SpecialModelCatalogSnapshot,
	SpecialModelCatalogSource,
	SpecialModelCatalogType,
} from "@codepiddy/shared";
import { RefreshCw, Search } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { ProviderIcon } from "./provider-icon.tsx";
import { StateBlock } from "./state-block.tsx";

const demoMode = import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");

const DEMO_SNAPSHOT: SpecialModelCatalogSnapshot = {
	version: 1,
	updatedAt: new Date().toISOString(),
	models: [
		{
			provider: "openai",
			id: "gpt-5.5",
			name: "GPT-5.5",
			type: "chat",
			api: "openai-responses",
			source: "configured",
			available: true,
		},
		{
			provider: "router",
			id: "auto",
			name: "Auto Router",
			type: "virtual",
			api: "pi-virtual",
			source: "virtual",
			available: true,
		},
		{
			provider: "typesafe",
			id: "jev-latest",
			name: "Jev Classifier",
			type: "classifier",
			api: "typesafe",
			source: "extension",
			available: false,
		},
	],
	errors: [],
};

const TYPE_ORDER: readonly SpecialModelCatalogType[] = ["chat", "virtual", "classifier", "image"];
const INITIAL_MODELS_PER_TYPE = 40;
const MODEL_PAGE_SIZE = 40;

const TYPE_LABELS: Record<SpecialModelCatalogType, string> = {
	chat: "Chat",
	virtual: "Virtual",
	classifier: "Classifier",
	image: "Image",
};

const SOURCE_LABELS: Record<SpecialModelCatalogSource, string> = {
	configured: "Pi 目录",
	extension: "扩展 Provider",
	virtual: "虚拟模型",
};

function availabilityLabel(available: boolean | null): string {
	if (available === true) return "可用";
	if (available === false) return "缺少凭据";
	return "未检查";
}

function modelSearchText(model: SpecialModelCatalogEntry): string {
	return `${model.provider} ${model.id} ${model.name} ${model.type} ${model.api}`.toLowerCase();
}

function ModelCatalogRow({ model }: { model: SpecialModelCatalogEntry }) {
	return (
		<div className="model-catalog-row">
			<ProviderIcon providerId={model.provider} size={15} />
			<div className="model-catalog-copy">
				<strong>{model.name}</strong>
				<small>
					{model.provider}/{model.id}
				</small>
			</div>
			<span className={`model-catalog-source is-${model.source}`}>{SOURCE_LABELS[model.source]}</span>
			<span className={`model-catalog-availability is-${model.available ?? "unknown"}`}>
				<i aria-hidden="true" />
				{availabilityLabel(model.available)}
			</span>
		</div>
	);
}

export function ModelCatalogSettings({
	projectRoot,
	refreshToken = 0,
}: {
	projectRoot: string | null;
	refreshToken?: number;
}) {
	const [snapshot, setSnapshot] = useState<SpecialModelCatalogSnapshot | null>(demoMode ? DEMO_SNAPSHOT : null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [search, setSearch] = useState("");
	const [visibleLimits, setVisibleLimits] = useState<Partial<Record<SpecialModelCatalogType, number>>>({});
	const deferredSearch = useDeferredValue(search);

	const load = useCallback(async (): Promise<void> => {
		if (refreshToken < 0 || demoMode || !("codepiddy" in window)) return;
		setLoading(true);
		try {
			const resources = await window.codepiddy.listPiResources({
				...(projectRoot ? { projectRoot } : {}),
				...(refreshToken > 0 ? { refreshCatalog: true } : {}),
			});
			setSnapshot(resources.catalog);
			setError(resources.errors[0] ?? null);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "读取特殊模型目录失败");
		} finally {
			setLoading(false);
		}
	}, [projectRoot, refreshToken]);

	useEffect(() => {
		void load();
	}, [load]);

	const visibleModels = useMemo(() => {
		const query = deferredSearch.trim().toLowerCase();
		return (snapshot?.models ?? []).filter((model) => !query || modelSearchText(model).includes(query));
	}, [deferredSearch, snapshot]);
	const groups = useMemo(
		() =>
			TYPE_ORDER.map((type) => ({ type, models: visibleModels.filter((model) => model.type === type) })).filter(
				(group) => group.models.length > 0,
			),
		[visibleModels],
	);

	return (
		<section className="settings-card model-catalog-card">
			<div className="settings-card-heading">
				<h2>特殊模型目录</h2>
				<div className="skill-settings-actions">
					<div className="settings-status">
						{snapshot ? `${snapshot.models.length} 个模型` : loading ? "读取中" : "尚无数据"}
					</div>
					<button
						className="work-panel-icon-button"
						type="button"
						aria-label="刷新特殊模型目录"
						title="刷新特殊模型目录"
						disabled={loading}
						onClick={() => void load()}
					>
						<RefreshCw size={14} strokeWidth={2} />
					</button>
				</div>
			</div>
			{error ? (
				<StateBlock tone="error" title="特殊模型目录读取失败" compact>
					{error}
				</StateBlock>
			) : null}
			{!error && !snapshot ? <StateBlock tone="neutral" title="尚无模型目录" compact /> : null}
			{snapshot ? (
				<>
					<label className="model-catalog-search">
						<Search size={14} strokeWidth={2} aria-hidden="true" />
						<input
							value={search}
							onChange={(event) => setSearch(event.target.value)}
							placeholder="搜索模型、Provider 或 API"
							aria-label="搜索特殊模型"
						/>
					</label>
					<div className="model-catalog-groups">
						{groups.map((group) => (
							<section className="model-catalog-group" key={group.type}>
								<div className="model-catalog-group-heading">
									<strong>{TYPE_LABELS[group.type]}</strong>
									<em>{group.models.length}</em>
								</div>
								<div className="model-catalog-list">
									{group.models.slice(0, visibleLimits[group.type] ?? INITIAL_MODELS_PER_TYPE).map((model) => (
										<ModelCatalogRow key={`${group.type}:${model.provider}:${model.id}`} model={model} />
									))}
								</div>
								{group.models.length > (visibleLimits[group.type] ?? INITIAL_MODELS_PER_TYPE) ? (
									<button
										className="model-catalog-more"
										type="button"
										onClick={() =>
											setVisibleLimits((current) => ({
												...current,
												[group.type]: (current[group.type] ?? INITIAL_MODELS_PER_TYPE) + MODEL_PAGE_SIZE,
											}))
										}
									>
										显示更多
									</button>
								) : null}
							</section>
						))}
						{groups.length === 0 ? <StateBlock tone="neutral" title="没有匹配的模型" compact /> : null}
					</div>
				</>
			) : null}
		</section>
	);
}

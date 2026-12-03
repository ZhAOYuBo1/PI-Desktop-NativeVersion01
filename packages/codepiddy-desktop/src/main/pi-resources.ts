import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ListPiResourcesInput, PiResourceSnapshot, SetPiModelScopeInput } from "@codepiddy/shared";
import type { AppSettingsStore } from "./settings-store.ts";

const execFileAsync = promisify(execFile);

interface PiResourceManagerOptions {
	helperPath: string;
	nodeExecutable: string;
	packageDir: string;
	agentDir: string;
	settingsStore: AppSettingsStore;
}

interface HelperResult {
	type: string;
	snapshot?: PiResourceSnapshot;
	error?: string;
}

function emptySnapshot(errors: string[]): PiResourceSnapshot {
	return {
		updatedAt: new Date().toISOString(),
		skills: [],
		models: [],
		enabledModelIds: null,
		enabledModelPatterns: null,
		catalog: { version: 1, updatedAt: new Date().toISOString(), models: [], errors },
		errors,
	};
}

export class PiResourceManager {
	private readonly options: PiResourceManagerOptions;
	private enabledModelCache: { key: string; ids: string[] | null; expiresAt: number } | null = null;

	constructor(options: PiResourceManagerOptions) {
		this.options = options;
	}

	async listResources(input: ListPiResourcesInput): Promise<PiResourceSnapshot> {
		const args = [
			this.options.helperPath,
			"--package-dir",
			this.options.packageDir,
			"--agent-dir",
			this.options.agentDir,
			...(input.projectRoot ? ["--project-root", input.projectRoot] : []),
			...(input.refreshCatalog ? ["--refresh-catalog", "true"] : []),
		];
		try {
			const { stdout } = await execFileAsync(this.options.nodeExecutable, args, {
				env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
				maxBuffer: 16 * 1024 * 1024,
				windowsHide: true,
				timeout: 30_000,
			});
			const result = stdout
				.split("\n")
				.map((line) => line.trim())
				.filter(Boolean)
				.flatMap((line): HelperResult[] => {
					try {
						return [JSON.parse(line) as HelperResult];
					} catch {
						return [];
					}
				})
				.find((entry) => entry.type === "resources" || entry.type === "error");
			if (!result) return emptySnapshot(["Pi runtime resource helper returned no JSON"]);
			if (result.type === "error" || !result.snapshot) {
				return emptySnapshot([result.error ?? "Pi runtime resource helper failed"]);
			}
			this.rememberEnabledModels(result.snapshot);
			return result.snapshot;
		} catch (error) {
			return emptySnapshot([error instanceof Error ? error.message : String(error)]);
		}
	}

	async setModelScope(input: SetPiModelScopeInput): Promise<PiResourceSnapshot> {
		await this.options.settingsStore.setEnabledModels(input.enabledModelIds);
		const snapshot = await this.listResources({});
		this.rememberEnabledModels(snapshot);
		return snapshot;
	}

	async resolveEnabledModelIds(patterns: string[] | null): Promise<string[] | null> {
		if (patterns === null) return null;
		const key = JSON.stringify(patterns);
		if (this.enabledModelCache?.key === key && this.enabledModelCache.expiresAt > Date.now()) {
			return this.enabledModelCache.ids;
		}
		const snapshot = await this.listResources({});
		this.rememberEnabledModels(snapshot);
		return snapshot.enabledModelIds;
	}

	private rememberEnabledModels(snapshot: PiResourceSnapshot): void {
		if (snapshot.enabledModelPatterns === undefined) return;
		this.enabledModelCache = {
			key: JSON.stringify(snapshot.enabledModelPatterns ?? []),
			ids: snapshot.enabledModelIds,
			expiresAt: Date.now() + 30_000,
		};
	}
}

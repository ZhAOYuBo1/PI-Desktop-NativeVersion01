/** Each catalog entry with its kind, in catalog order. */
export function classifyLlamaModels(catalog) {
    const repos = presetRepos(catalog, "--hf-repo");
    const drafts = presetRepos(catalog, "--hf-repo-draft");
    return catalog.map((model) => ({ model, kind: kindOf(model, repos, drafts) }));
}
// The router renders each preset option under its long flag name (`--hf-repo`, `--hf-repo-draft`).
function presetRepos(catalog, flag) {
    const repos = [];
    for (const model of catalog) {
        if (model.source !== "preset")
            continue;
        const args = model.status.args ?? [];
        for (let index = 0; index < args.length - 1; index++) {
            if (args[index] === flag)
                repos.push({ preset: model.id, repo: args[index + 1].toLowerCase() });
        }
    }
    return repos;
}
function kindOf(model, repos, drafts) {
    switch (model.source) {
        case "preset":
            return { type: "preset" };
        case "models_dir":
            return { type: "models-dir" };
        case "cache": {
            const repo = repos.find((entry) => cacheEntryOf(model.id, entry.repo));
            if (repo)
                return { type: "preset-repo", preset: repo.preset };
            const draft = drafts.find((entry) => cacheEntryOf(model.id, entry.repo));
            return draft ? { type: "preset-draft", preset: draft.preset } : { type: "cache" };
        }
        default:
            return { type: "unknown" };
    }
}
// Cache IDs are `owner/name:tag`. A preset naming no tag lets llama.cpp pick the quantization,
// so every cached tag of that repository counts: Pi cannot tell which one the router picked.
function cacheEntryOf(id, repo) {
    const lower = id.toLowerCase();
    return repo.includes(":") ? lower === repo : lower.startsWith(`${repo}:`);
}
/** `Model.rank`: presets and own model files first, then cache entries, then the preset's second entries. */
export function llamaModelRank(kind) {
    switch (kind.type) {
        case "preset":
        case "models-dir":
        case "unknown":
            return 0;
        case "cache":
            return 1;
        case "preset-repo":
            return 2;
        case "preset-draft":
            return 3;
    }
}
/** `Model.label`: the kind in a few words, naming the preset for its second entries. */
export function llamaModelLabel(kind) {
    switch (kind.type) {
        case "preset":
            return "preset";
        case "models-dir":
            return "models-dir";
        case "cache":
            return "hf cache";
        case "preset-repo":
            return `hf cache · same repo as ${kind.preset}`;
        case "preset-draft":
            return `hf cache · draft for ${kind.preset}`;
        case "unknown":
            return undefined;
    }
}
/** Order of `/model` and `/llama`: loaded models first, then by rank, then by ID. */
export function compareLlamaEntries(left, right) {
    return (Number(llamaModelIsLoaded(right.model)) - Number(llamaModelIsLoaded(left.model)) ||
        llamaModelRank(left.kind) - llamaModelRank(right.kind) ||
        left.model.id.localeCompare(right.model.id));
}
/** Loaded or sleeping (llama.cpp's idle state, which the next request wakes from). */
export function llamaModelIsLoaded(model) {
    return model.status.value === "loaded" || model.status.value === "sleeping";
}
//# sourceMappingURL=model-kind.js.map
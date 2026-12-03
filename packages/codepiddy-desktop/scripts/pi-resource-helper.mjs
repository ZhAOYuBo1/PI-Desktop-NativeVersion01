import { createRequire } from "node:module";
import path from "node:path";

const args = process.argv.slice(2);
console.log = (...values) => console.error(...values);
console.info = (...values) => console.error(...values);
console.debug = (...values) => console.error(...values);

function argument(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

const packageDir = argument("--package-dir");
const agentDir = argument("--agent-dir");
const projectRoot = argument("--project-root");
const refreshCatalog = argument("--refresh-catalog") === "true";
if (!packageDir || !agentDir) {
  console.error("pi-resource-helper requires --package-dir and --agent-dir");
  process.exit(2);
}

const packageRoot = path.isAbsolute(packageDir) ? packageDir : path.resolve(process.cwd(), packageDir);
const require = createRequire(import.meta.url);
const runtimeExports = require(path.join(packageRoot, "dist", "bundle", "index.js"));
const {
  DefaultPackageManager,
  SettingsManager,
  ProjectTrustStore,
  hasTrustRequiringProjectResources,
  loadSkills,
  ModelRuntime,
  resolveModelScopeWithDiagnostics,
} = runtimeExports;

function output(value) {
  process.stdout.write(JSON.stringify(value) + "\n");
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function stringValue(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function positiveNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function resourceMetadataForSkill(filePath, resources) {
  const resolvedFilePath = path.resolve(filePath);
  return resources
    .filter((resource) => {
      const resourcePath = path.resolve(resource.path);
      return resolvedFilePath === resourcePath || resolvedFilePath.startsWith(resourcePath + path.sep);
    })
    .sort((left, right) => path.resolve(right.path).length - path.resolve(left.path).length)[0]?.metadata;
}

function skillSource(skill, resources) {
  const info = skill.sourceInfo ?? {};
  const metadata = resourceMetadataForSkill(skill.filePath, resources);
  const source = metadata?.origin === "package" ? "package" : (metadata?.scope ?? info.scope ?? "user");
  const sourceLabel =
    metadata?.origin === "package" ? stringValue(metadata.source) || "package" : source;
  return { source, sourceLabel };
}

function modelOption(model) {
  const provider = stringValue(model.provider);
  const id = stringValue(model.id);
  if (!provider || !id) return null;
  return { provider, id, name: stringValue(model.name) || id, reasoning: model.reasoning === true };
}

function catalogEntry(type, model, registered, available) {
  const provider = stringValue(model.provider);
  const id = stringValue(model.id);
  if (!provider || !id) return null;
  const api = stringValue(model.api) || "unknown";
  const modelType = type === "chat" && api === "pi-virtual" ? "virtual" : type;
  const entry = {
    provider,
    id,
    name: stringValue(model.name) || id,
    type: modelType,
    api,
    source: modelType === "virtual" ? "virtual" : registered.has(provider) ? "extension" : "configured",
    available: available === null ? null : available.has(provider + "\u0000" + id),
  };
  const contextWindow = positiveNumber(model.contextWindow);
  const maxTokens = positiveNumber(model.maxTokens);
  if (contextWindow !== undefined) entry.contextWindow = contextWindow;
  if (maxTokens !== undefined) entry.maxTokens = maxTokens;
  return entry;
}

function emptyCatalog(errors) {
  return { version: 1, updatedAt: new Date().toISOString(), models: [], errors };
}

async function main() {
  const cwd = projectRoot || agentDir;
  const errors = [];
  const trustStore = new ProjectTrustStore(agentDir);
  const projectTrusted = !hasTrustRequiringProjectResources(cwd) || trustStore.getEntry(cwd)?.decision === true;
  const settingsManager = SettingsManager.create(cwd, agentDir, { projectTrusted });
  const packageManager = new DefaultPackageManager({ cwd, agentDir, settingsManager });
  let resolvedSkillResources = [];
  try {
    const resolved = await packageManager.resolve(async () => "skip");
    resolvedSkillResources = resolved.skills.filter((resource) => resource.enabled);
  } catch (error) {
    errors.push("packages: " + errorMessage(error));
  }
  const skillsResult = loadSkills({
    cwd,
    agentDir,
    skillPaths: resolvedSkillResources.map((resource) => resource.path),
    includeDefaults: false,
  });
  const skills = skillsResult.skills.map((skill) => {
    const info = skillSource(skill, resolvedSkillResources);
    return {
      id: skill.filePath,
      name: skill.name,
      description: skill.description,
      filePath: skill.filePath,
      source: info.source,
      sourceLabel: info.sourceLabel,
    };
  });
  for (const diagnostic of skillsResult.diagnostics) {
    errors.push("skills: " + (diagnostic.message ?? "resource diagnostic"));
  }

  const runtime = await ModelRuntime.create({
    authPath: path.join(agentDir, "auth.json"),
    modelsPath: path.join(agentDir, "models.json"),
    allowModelNetwork: refreshCatalog,
    refreshOnCreate: false,
  });
  await runtime.refresh({ allowNetwork: refreshCatalog, force: refreshCatalog });
  const modelsJsonError = runtime.getError();
  if (modelsJsonError) errors.push("models.json error: " + modelsJsonError);
  const models = runtime.getModelsOfType("chat").map(modelOption).filter(Boolean);
  const enabled = settingsManager.getSettings().enabledModels;
  const enabledModelPatterns =
    Array.isArray(enabled) && enabled.every((value) => typeof value === "string") ? [...enabled] : null;
  const enabledModelIds = enabledModelPatterns
    ? [
        ...new Set(
          (await resolveModelScopeWithDiagnostics(enabledModelPatterns, runtime)).scopedModels.map(
            ({ model }) => `${model.provider}/${model.id}`,
          ),
        ),
      ]
    : null;
  const registered = new Set(runtime.getRegisteredProviderIds());
  const catalogEntries = new Map();
  for (const type of ["chat", "classifier", "image"]) {
    let available = null;
    try {
      available = new Set((await runtime.getAvailableOfType(type)).map((model) => model.provider + "\u0000" + model.id));
    } catch (error) {
      errors.push(type + " availability: " + errorMessage(error));
    }
    try {
      for (const model of runtime.getModelsOfType(type)) {
        const entry = catalogEntry(type, model, registered, available);
        if (entry) catalogEntries.set(type + "\u0000" + entry.provider + "\u0000" + entry.id, entry);
      }
    } catch (error) {
      errors.push(type + " catalog: " + errorMessage(error));
    }
  }
  const typeOrder = ["chat", "virtual", "classifier", "image"];
  const catalog = {
    ...emptyCatalog(errors),
    models: [...catalogEntries.values()].sort((left, right) =>
      typeOrder.indexOf(left.type) - typeOrder.indexOf(right.type) ||
      left.provider.localeCompare(right.provider) ||
      left.name.localeCompare(right.name) ||
      left.id.localeCompare(right.id),
    ),
  };
  output({
    type: "resources",
    snapshot: {
      updatedAt: new Date().toISOString(),
      skills,
      models,
      enabledModelIds,
      enabledModelPatterns,
      catalog,
      errors,
    },
  });
}

main().catch((error) => {
  output({ type: "error", error: errorMessage(error) });
  process.exit(1);
});

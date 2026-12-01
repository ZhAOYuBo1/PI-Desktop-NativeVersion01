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
if (!packageDir || !agentDir) {
  console.error("pi-resource-helper requires --package-dir and --agent-dir");
  process.exit(2);
}

const packageRoot = path.isAbsolute(packageDir) ? packageDir : path.resolve(process.cwd(), packageDir);
const require = createRequire(import.meta.url);
const runtimeExports = require(path.join(packageRoot, "dist", "bundle", "index.js"));
const { SettingsManager, loadSkills, ModelRuntime } = runtimeExports;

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

function skillSource(skill) {
  const info = skill.sourceInfo ?? {};
  const source = info.origin === "package" ? "package" : info.scope ?? "user";
  const sourceLabel = info.origin === "package" ? stringValue(info.source) || "package" : source;
  return { source, sourceLabel };
}

function modelOption(model) {
  const provider = stringValue(model.provider);
  const id = stringValue(model.id);
  if (!provider || !id) return null;
  return { provider, id, name: stringValue(model.name) || id, reasoning: model.reasoning === true };
}

function catalogEntry(type, model, registered) {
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
    available: null,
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
  const settingsManager = SettingsManager.create(cwd, agentDir);
  const errors = [];
  const skillsResult = loadSkills({
    cwd,
    agentDir,
    skillPaths: settingsManager.getSkillPaths(),
    includeDefaults: true,
  });
  const skills = skillsResult.skills.map((skill) => {
    const info = skillSource(skill);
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
    allowModelNetwork: false,
    refreshOnCreate: false,
  });
  await runtime.refresh({ allowNetwork: false });
  const models = runtime.getModelsOfType("chat").map(modelOption).filter(Boolean);
  const enabled = settingsManager.getSettings().enabledModels;
  const enabledModelIds = Array.isArray(enabled) && enabled.every((value) => typeof value === "string") ? [...enabled] : null;
  const registered = new Set(runtime.getRegisteredProviderIds());
  const catalogEntries = new Map();
  for (const type of ["chat", "classifier", "image"]) {
    try {
      for (const model of runtime.getModelsOfType(type)) {
        const entry = catalogEntry(type, model, registered);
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
      catalog,
      errors,
    },
  });
}

main().catch((error) => {
  output({ type: "error", error: errorMessage(error) });
  process.exit(1);
});

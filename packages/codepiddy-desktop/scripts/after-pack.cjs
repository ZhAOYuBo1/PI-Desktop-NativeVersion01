const { rename, rm } = require("node:fs/promises");
const { existsSync } = require("node:fs");
const path = require("node:path");

module.exports = async function afterPack(context) {
  const runtimeDirectory = path.join(context.appOutDir, "resources", "runtime");
  const source = path.join(runtimeDirectory, "dependencies");
  const target = path.join(runtimeDirectory, "node_modules");
  // Canonical runtimes carry dependencies inside coding-agent-package/node_modules.
  // Keep the legacy rename path for older bundle-only runtime layouts.
  if (!existsSync(source)) return;
  await rm(target, { force: true, recursive: true });
  await rename(source, target);
};

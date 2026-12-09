import { constants, existsSync } from "node:fs";
import { copyFile, mkdir, rm, stat, writeFile } from "node:fs/promises";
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

function argumentsFor(name) {
  return args.flatMap((value, index) => (value === name && args[index + 1] ? [args[index + 1]] : []));
}

const packageDir = argument("--package-dir");
const agentDir = argument("--agent-dir");
const projectRoot = argument("--project-root");
const action = argument("--action");
const sessionPath = argument("--session-path");
const name = argument("--name");
if (!packageDir || !agentDir || !projectRoot || !action) {
  console.error("pi-session-helper requires --package-dir, --agent-dir, --project-root and --action");
  process.exit(2);
}

const packageRoot = path.isAbsolute(packageDir) ? packageDir : path.resolve(process.cwd(), packageDir);
const require = createRequire(import.meta.url);
const { CURRENT_SESSION_VERSION, SessionManager } = require(path.join(packageRoot, "dist", "bundle", "index.js"));

function output(value) {
  process.stdout.write(JSON.stringify(value) + "\n");
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function pathKey(value) {
  const resolved = path.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function isMissingPathError(error) {
  return typeof error === "object" && error !== null && error.code === "ENOENT";
}

function summary(info) {
  const cwd = info.cwd || projectRoot;
  return {
    sessionId: info.id,
    name: typeof info.name === "string" && info.name.trim() ? info.name.trim() : null,
    path: info.path,
    cwd,
    cwdExists: existsSync(cwd),
    preview: info.firstMessage || "",
    messageCount: info.messageCount,
    createdAt: info.created instanceof Date ? info.created.toISOString() : new Date(info.created).toISOString(),
    updatedAt: info.modified instanceof Date ? info.modified.toISOString() : new Date(info.modified).toISOString(),
  };
}

async function listSessions() {
  const infos = await SessionManager.list(projectRoot);
  return infos.map(summary).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

async function migrateLegacySessions(sourceDirectories) {
  const manager = SessionManager.create(projectRoot);
  const targetDirectory = manager.getSessionDir();
  await mkdir(targetDirectory, { recursive: true });
  const existing = new Set((await SessionManager.list(projectRoot)).map((info) => info.id));
  for (const sourceDirectory of sourceDirectories) {
    if (path.resolve(sourceDirectory) === path.resolve(targetDirectory)) continue;
    const sessions = await SessionManager.list(projectRoot, sourceDirectory);
    for (const info of sessions) {
      if (existing.has(info.id)) continue;
      const timestamp = (info.created instanceof Date ? info.created : new Date(info.created))
        .toISOString()
        .replace(/[:.]/g, "-");
      const destination = path.join(targetDirectory, `${timestamp}_${info.id}.jsonl`);
      await copyFile(info.path, destination, constants.COPYFILE_EXCL);
      existing.add(info.id);
    }
  }
}

async function main() {
  if (action === "migrate") {
    await migrateLegacySessions(argumentsFor("--source-dir"));
    output({ type: "migrated" });
    return;
  }
  if (action === "list") {
    output({ type: "sessions", sessions: await listSessions() });
    return;
  }
  if (action === "create") {
    const manager = SessionManager.create(projectRoot);
    const filePath = manager.getSessionFile();
    if (!filePath) throw new Error("Pi SessionManager did not return a session file");
    const createdAt = new Date().toISOString();
    await mkdir(manager.getSessionDir(), { recursive: true });
    await writeFile(
      filePath,
      JSON.stringify({
        type: "session",
        version: CURRENT_SESSION_VERSION,
        id: manager.getSessionId(),
        timestamp: createdAt,
        cwd: manager.getCwd(),
      }) + "\n",
      { flag: "wx" },
    );
    const fileInfo = await stat(filePath);
    output({
      type: "created",
      session: {
        sessionId: manager.getSessionId(),
        name: null,
        path: filePath,
        cwd: manager.getCwd(),
        cwdExists: existsSync(manager.getCwd()),
        preview: "",
        messageCount: 0,
        createdAt,
        updatedAt: new Date(fileInfo.mtimeMs).toISOString(),
      },
    });
    return;
  }
  if (action === "rename") {
    if (!sessionPath || !name) throw new Error("rename requires --session-path and --name");
    const manager = SessionManager.open(sessionPath);
    manager.appendSessionInfo(name.trim());
    output({ type: "renamed", sessions: await listSessions() });
    return;
  }
  if (action === "fork") {
    if (!sessionPath) throw new Error("fork requires --session-path");
    const manager = SessionManager.forkFrom(sessionPath, projectRoot);
    const filePath = manager.getSessionFile();
    if (!filePath) throw new Error("Pi SessionManager did not return a forked session file");
    const fileInfo = await stat(filePath);
    output({
      type: "forked",
      session: {
        sessionId: manager.getSessionId(),
        name: null,
        path: filePath,
        cwd: manager.getCwd(),
        cwdExists: existsSync(manager.getCwd()),
        preview: "",
        messageCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date(fileInfo.mtimeMs).toISOString(),
      },
    });
    return;
  }
  if (action === "delete") {
    if (!sessionPath) throw new Error("delete requires --session-path");
    const resolvedSessionPath = path.resolve(sessionPath);
    const infos = await SessionManager.list(projectRoot);
    const target = infos.find((info) => pathKey(info.path) === pathKey(resolvedSessionPath));
    if (!target) throw new Error("Session path is not a Pi session for this project");
    await rm(resolvedSessionPath, { force: false });
    for (const sourceDirectory of argumentsFor("--source-dir")) {
      try {
        const duplicates = await SessionManager.list(projectRoot, sourceDirectory);
        for (const duplicate of duplicates) {
          if (duplicate.id !== target.id || pathKey(duplicate.path) === pathKey(resolvedSessionPath)) continue;
          await rm(duplicate.path, { force: false });
        }
      } catch (error) {
        if (!isMissingPathError(error)) throw error;
      }
    }
    output({ type: "deleted", sessions: await listSessions() });
    return;
  }
  throw new Error("Unknown action: " + action);
}

main().catch((error) => {
  output({ type: "error", error: errorMessage(error) });
  process.exit(1);
});

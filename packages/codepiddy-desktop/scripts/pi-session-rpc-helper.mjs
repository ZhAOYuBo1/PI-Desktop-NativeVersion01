import { createRequire } from "node:module";
import path from "node:path";

const args = process.argv.slice(2);

function argument(name) {
	const index = args.indexOf(name);
	return index >= 0 ? args[index + 1] : undefined;
}

function argumentsFor(name) {
	return args.flatMap((value, index) => (value === name && args[index + 1] ? [args[index + 1]] : []));
}

const packageDir = argument("--package-dir");
const agentDir = argument("--agent-dir");
const cwd = argument("--cwd");
const sessionPath = argument("--session-path");
const appendSystemPrompt = argument("--append-system-prompt");
const extensionPaths = argumentsFor("--extension");

if (!packageDir || !agentDir || !cwd || !sessionPath) {
	console.error(
		"pi-session-rpc-helper requires --package-dir, --agent-dir, --cwd and --session-path",
	);
	process.exit(2);
}

const packageRoot = path.isAbsolute(packageDir) ? packageDir : path.resolve(process.cwd(), packageDir);
process.env.PI_PACKAGE_DIR ??= packageRoot;

const require = createRequire(import.meta.url);
const {
	ProjectTrustStore,
	SessionManager,
	SettingsManager,
	createAgentSessionFromServices,
	createAgentSessionRuntime,
	createAgentSessionServices,
	hasTrustRequiringProjectResources,
	runRpcMode,
} = require(path.join(packageRoot, "dist", "bundle", "index.js"));

const sessionManager = SessionManager.open(sessionPath, undefined, cwd);
const trustStore = new ProjectTrustStore(agentDir);
const projectTrusted =
	!hasTrustRequiringProjectResources(cwd) || trustStore.getEntry(cwd)?.decision === true;
const settingsManager = SettingsManager.create(cwd, agentDir, { projectTrusted });

const createRuntime = async ({ cwd: runtimeCwd, sessionManager: runtimeSessionManager, sessionStartEvent }) => {
	const services = await createAgentSessionServices({
		cwd: runtimeCwd,
		agentDir,
		settingsManager,
		resourceLoaderOptions: {
			additionalExtensionPaths: extensionPaths,
			...(appendSystemPrompt ? { appendSystemPrompt: [appendSystemPrompt] } : {}),
		},
	});
	return {
		...(await createAgentSessionFromServices({
			services,
			sessionManager: runtimeSessionManager,
			sessionStartEvent,
		})),
		services,
		diagnostics: services.diagnostics,
	};
};

const runtime = await createAgentSessionRuntime(createRuntime, {
	cwd,
	agentDir,
	sessionManager,
});

await runRpcMode(runtime);

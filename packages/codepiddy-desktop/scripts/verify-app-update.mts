import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Real-app update verification: launches the packaged Electron app
 * (win-unpacked) with a temporary profile and drives the real preload IPC
 * over CDP. This is the integration counterpart to the demo-mode browser
 * script; it needs `npm run package:installer` to have produced
 * win-unpacked (including resources/app-update.yml) first.
 */
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(scriptDirectory, "..");
const repositoryRoot = path.resolve(desktopRoot, "..", "..");
const portableMode = process.argv.includes("--portable");
const exePath = portableMode
	? path.join(repositoryRoot, ".artifacts", "release", "CodePIddy-0.3.5-portable-x64.exe")
	: path.join(repositoryRoot, ".artifacts", "release", "win-unpacked", "CodePIddy.exe");
const appUpdateYml = path.join(repositoryRoot, ".artifacts", "release", "win-unpacked", "resources", "app-update.yml");
const DEBUG_PORT = 9347;

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

async function waitForPageTarget(): Promise<string> {
	const deadline = Date.now() + (portableMode ? 240_000 : 30_000);
	while (Date.now() < deadline) {
		try {
			const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
			if (response.ok) {
				const targets = (await response.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
				const page = targets.find((target) => target.type === "page" && target.webSocketDebuggerUrl);
				if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
			}
		} catch {}
		await new Promise((resolve) => setTimeout(resolve, 400));
	}
	throw new Error("Packaged app did not expose a CDP page target in time");
}

async function evaluate(ws: WebSocket, expression: string): Promise<unknown> {
	const id = Math.floor(Math.random() * 1_000_000_000);
	const result = new Promise<unknown>((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error(`CDP evaluate timed out: ${expression}`)), 90_000);
		const onMessage = (event: MessageEvent) => {
			const message = JSON.parse(String(event.data)) as { id?: number; result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string } } };
			if (message.id !== id) return;
			ws.removeEventListener("message", onMessage);
			clearTimeout(timer);
			if (message.result?.exceptionDetails) {
				reject(new Error(message.result.exceptionDetails.text ?? "CDP evaluation failed"));
				return;
			}
			resolve(message.result?.result?.value);
		};
		ws.addEventListener("message", onMessage);
	});
	ws.send(
		JSON.stringify({
			id,
			method: "Runtime.evaluate",
			params: { expression, awaitPromise: true, returnByValue: true },
		}),
	);
	return result;
}

async function main(): Promise<void> {
	assert(existsSync(exePath), `Packaged app not found at ${exePath}; run "npm run package:installer" first`);
	if (!portableMode) {
		assert(existsSync(appUpdateYml), `app-update.yml missing at ${appUpdateYml}; publish config is not generating update metadata`);
	}
	const pkg = JSON.parse(await readFile(path.join(desktopRoot, "package.json"), "utf8")) as { version: string };
	const profileDir = await mkdtemp(path.join(tmpdir(), "codepiddy-update-verify-"));
	const child = spawn(exePath, [`--user-data-dir=${profileDir}`, `--remote-debugging-port=${DEBUG_PORT}`], {
		stdio: "ignore",
	});
	let ws: WebSocket | null = null;
	try {
		const target = await waitForPageTarget();
		ws = new WebSocket(target);
		await new Promise<void>((resolve, reject) => {
			ws?.addEventListener("open", () => resolve(), { once: true });
			ws?.addEventListener("error", () => reject(new Error("CDP websocket failed to open")), { once: true });
		});
		// Wait for the preload bridge to appear in the page.
		let bridgeReady = false;
		for (let attempt = 0; attempt < 40 && !bridgeReady; attempt += 1) {
			await new Promise((resolve) => setTimeout(resolve, 500));
			bridgeReady = (await evaluate(ws, `Boolean(window.codepiddy && window.codepiddy.checkForAppUpdates)`)) === true;
		}
		assert(bridgeReady, "window.codepiddy bridge did not appear in the packaged app");
		const initial = (await evaluate(ws, `window.codepiddy.getAppUpdateState()`)) as {
			status: string;
			currentVersion: string;
			portable: boolean;
			canInstall: boolean;
		};
		assert(initial.currentVersion === pkg.version, `expected currentVersion ${pkg.version}, got ${initial.currentVersion}`);
		assert(initial.portable === portableMode, `expected portable=${portableMode}, got ${initial.portable}`);
		assert(initial.canInstall === !portableMode, `expected canInstall=${!portableMode}, got ${initial.canInstall}`);
		const afterCheck = (await evaluate(ws, `window.codepiddy.checkForAppUpdates()`)) as { status: string; message?: string };
		assert(
			afterCheck.status === "not-available",
			`expected not-available (packaged ${pkg.version} equals the latest GitHub release), got ${afterCheck.status}: ${afterCheck.message ?? ""}`,
		);
		console.log(`app update verification passed: packaged ${pkg.version} checks GitHub and reports not-available`);
	} finally {
		try {
			ws?.close();
		} catch {}
		if (process.platform === "win32" && child.pid) {
			await new Promise<void>((resolve) => {
				const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
				killer.once("exit", () => resolve());
				killer.once("error", () => resolve());
			});
		} else {
			child.kill("SIGKILL");
		}
		await rm(profileDir, { recursive: true, force: true }).catch(() => undefined);
	}
}

void main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});

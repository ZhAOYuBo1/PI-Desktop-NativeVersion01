import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
	CreatePiSessionInput,
	DeletePiSessionInput,
	ListPiSessionsInput,
	PiSessionSummary,
	RenamePiSessionInput,
	SwitchPiSessionInput,
} from "@codepiddy/shared";

const execFileAsync = promisify(execFile);

interface PiSessionManagerOptions {
	helperPath: string;
	nodeExecutable: string;
	packageDir: string;
	agentDir: string;
	legacySessionDirectories: (projectRoot: string) => Promise<string[]>;
	switchCurrentSession(input: SwitchPiSessionInput, cwdOverride?: string): Promise<void>;
	decorateSessions: (projectRoot: string, sessions: PiSessionSummary[]) => Promise<PiSessionSummary[]>;
	beforeDeleteSession: (projectRoot: string, sessionPath: string) => Promise<void>;
}

interface HelperResult {
	type: string;
	sessions?: PiSessionSummary[];
	session?: PiSessionSummary | null;
	error?: string;
}

export class PiSessionManager {
	private readonly options: PiSessionManagerOptions;

	constructor(options: PiSessionManagerOptions) {
		this.options = options;
	}

	async listSessions(input: ListPiSessionsInput): Promise<PiSessionSummary[]> {
		await this.migrateLegacySessions(input.projectRoot);
		const result = await this.run(input.projectRoot, "list");
		return this.options.decorateSessions(input.projectRoot, result.sessions ?? []);
	}

	async createSession(input: CreatePiSessionInput): Promise<PiSessionSummary | null> {
		await this.migrateLegacySessions(input.projectRoot);
		const result = await this.run(input.projectRoot, "create");
		return result.session ?? null;
	}

	async renameSession(input: RenamePiSessionInput): Promise<PiSessionSummary[]> {
		const result = await this.run(input.projectRoot, "rename", input.sessionPath, input.name);
		return this.options.decorateSessions(input.projectRoot, result.sessions ?? []);
	}

	async deleteSession(input: DeletePiSessionInput): Promise<PiSessionSummary[]> {
		await this.options.beforeDeleteSession(input.projectRoot, input.sessionPath);
		const sourceDirectories = await this.options.legacySessionDirectories(input.projectRoot);
		const result = await this.run(input.projectRoot, "delete", input.sessionPath, undefined, sourceDirectories);
		return this.options.decorateSessions(input.projectRoot, result.sessions ?? []);
	}

	async switchSession(input: SwitchPiSessionInput): Promise<PiSessionSummary[]> {
		const sessions = await this.listSessions({ projectRoot: input.projectRoot });
		const target = sessions.find((session) => session.path === input.sessionPath);
		if (!target) throw new Error("找不到指定的 Pi Session");

		let sessionPath = target.path;
		let cwdOverride: string | undefined;
		if (!target.cwdExists) {
			if (input.missingCwdAction === "fork") {
				const result = await this.run(input.projectRoot, "fork", target.path);
				if (!result.session?.path) throw new Error("Pi Session fork 没有返回新会话文件");
				sessionPath = result.session.path;
			} else if (input.missingCwdAction === "continue") {
				cwdOverride = input.projectRoot;
			} else {
				throw new Error("Session 原工作目录不存在，需要选择继续、Fork 或取消");
			}
		}

		await this.options.switchCurrentSession({ ...input, sessionPath }, cwdOverride);
		return this.listSessions({ projectRoot: input.projectRoot });
	}

	private async migrateLegacySessions(projectRoot: string): Promise<void> {
		const sourceDirectories = await this.options.legacySessionDirectories(projectRoot);
		if (sourceDirectories.length === 0) return;
		await this.run(projectRoot, "migrate", undefined, undefined, sourceDirectories);
	}

	private async run(
		projectRoot: string,
		action: string,
		sessionPath?: string,
		name?: string,
		sourceDirectories: string[] = [],
	): Promise<HelperResult> {
		const args = [
			this.options.helperPath,
			"--package-dir",
			this.options.packageDir,
			"--agent-dir",
			this.options.agentDir,
			"--project-root",
			projectRoot,
			"--action",
			action,
			...(sessionPath ? ["--session-path", sessionPath] : []),
			...(name ? ["--name", name] : []),
			...sourceDirectories.flatMap((directory) => ["--source-dir", directory]),
		];
		let stdout: string;
		let stderr: string;
		let executionFailure: string;
		try {
			const result = await execFileAsync(this.options.nodeExecutable, args, {
				env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
				maxBuffer: 16 * 1024 * 1024,
				windowsHide: true,
				timeout: 30_000,
			});
			stdout = result.stdout;
			stderr = result.stderr;
			executionFailure = "";
		} catch (error) {
			const failure = error as { stdout?: string; stderr?: string; message?: string; code?: string | number };
			stdout = failure.stdout ?? "";
			stderr = failure.stderr ?? "";
			executionFailure = [failure.message, failure.code === undefined ? undefined : `exit code: ${failure.code}`]
				.filter(Boolean)
				.join("\n");
		}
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
			.find((entry) =>
				["sessions", "created", "forked", "renamed", "deleted", "migrated", "error"].includes(entry.type),
			);
		if (!result) {
			const diagnostic = [stderr.trim(), executionFailure, stdout.trim()].filter(Boolean).join("\n");
			throw new Error(`Pi Session helper returned no JSON${diagnostic ? `:\n${diagnostic}` : ""}`);
		}
		if (result.type === "error") throw new Error(result.error ?? "Pi Session helper failed");
		return result;
	}
}

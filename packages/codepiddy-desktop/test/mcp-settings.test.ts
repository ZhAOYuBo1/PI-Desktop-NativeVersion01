import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
	safeStorage: {
		isEncryptionAvailable: () => false,
		decryptString: () => "",
		encryptString: () => Buffer.from(""),
	},
}));

import { parseMcpServerInput } from "../src/main/ipc-validation.ts";
import { AppSettingsStore } from "../src/main/settings-store.ts";

describe("MCP settings", () => {
	let agentDirectory: string;
	let userDataDirectory: string;
	let mcpPath: string;

	beforeEach(async () => {
		agentDirectory = await mkdtemp(path.join(tmpdir(), "codepiddy-mcp-agent-"));
		userDataDirectory = await mkdtemp(path.join(tmpdir(), "codepiddy-mcp-userdata-"));
		mcpPath = path.join(agentDirectory, "mcp.json");
		process.env.PI_CODING_AGENT_DIR = agentDirectory;
	});

	afterEach(async () => {
		delete process.env.PI_CODING_AGENT_DIR;
		await rm(agentDirectory, { recursive: true, force: true });
		await rm(userDataDirectory, { recursive: true, force: true });
	});

	async function writeMcpConfig(value: unknown): Promise<void> {
		await writeFile(mcpPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
	}

	async function readMcpConfig(): Promise<Record<string, unknown>> {
		return JSON.parse(await readFile(mcpPath, "utf8")) as Record<string, unknown>;
	}

	it("patches protocol without dropping unknown config fields", async () => {
		await writeMcpConfig({
			customTopLevel: { kept: true },
			mcpServers: {
				filesystem: { command: "npx", customServerField: { kept: true } },
			},
		});
		const store = new AppSettingsStore(userDataDirectory);
		await store.saveMcpServer(
			parseMcpServerInput({
				name: "filesystem",
				transport: "stdio",
				command: "npx",
				protocol: "2026-07-28",
			}),
		);
		const written = await readMcpConfig();
		const server = (written.mcpServers as Record<string, Record<string, unknown>>).filesystem;
		expect(written.customTopLevel).toEqual({ kept: true });
		expect(server).toMatchObject({ protocol: "2026-07-28", customServerField: { kept: true } });
	});

	it("normalizes unknown protocols to auto", async () => {
		await writeMcpConfig({
			mcpServers: {
				legacy: { command: "legacy-mcp", protocol: "future" },
			},
		});
		const store = new AppSettingsStore(userDataDirectory);
		const listed = await store.listMcpServers();
		expect(listed[0]?.protocol).toBe("auto");
	});

	it("removes the protocol field when set back to auto", async () => {
		await writeMcpConfig({
			mcpServers: { remote: { command: "remote-mcp", protocol: "2026-07-28" } },
		});
		const store = new AppSettingsStore(userDataDirectory);
		await store.saveMcpServer(
			parseMcpServerInput({ name: "remote", transport: "stdio", command: "remote-mcp", protocol: "auto" }),
		);
		const written = await readMcpConfig();
		const server = (written.mcpServers as Record<string, Record<string, unknown>>).remote;
		expect(server.protocol).toBeUndefined();
	});

	it("rejects unsupported MCP protocol values", () => {
		expect(() =>
			parseMcpServerInput({ name: "filesystem", transport: "stdio", command: "npx", protocol: "future" }),
		).toThrow("MCP protocol");
	});
});

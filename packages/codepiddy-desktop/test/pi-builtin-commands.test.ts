import { type AgentCommandOption, isCompactionCancellationError } from "@codepiddy/shared";
import { describe, expect, it } from "vitest";
import { compactSessionCommand, mergePiCommands } from "../src/main/pi-builtin-commands.ts";

function command(name: string, source: AgentCommandOption["source"]): AgentCommandOption {
	return { name, command: `/${name}`, description: name, source };
}

describe("desktop slash commands", () => {
	it("drops TUI and GUI-duplicate builtins", () => {
		const remote = [command("quit", "builtin"), command("model", "builtin"), command("review", "skill")];
		const builtins = [command("copy", "builtin"), command("compact", "builtin")];
		const names = mergePiCommands(remote, builtins).map((item) => item.name);
		expect(names).toContain("copy");
		expect(names).toContain("review");
		expect(names).not.toContain("quit");
		expect(names).not.toContain("model");
	});

	it("recognizes compaction cancellation as an expected terminal result", () => {
		expect(isCompactionCancellationError(new Error("Compaction cancelled"))).toBe(true);
		expect(
			isCompactionCancellationError(
				"Error invoking remote method 'codepiddy:agent:command:invoke': Error: Compaction cancelled",
			),
		).toBe(true);
		expect(isCompactionCancellationError(new Error("Compaction failed: network error"))).toBe(false);
	});

	it("turns a cancelled compaction into a normal command result", async () => {
		await expect(
			compactSessionCommand(async () => {
				throw new Error("Compaction cancelled");
			}),
		).resolves.toEqual({ message: "上下文压缩已取消。" });
		await expect(
			compactSessionCommand(async () => {
				throw new Error("Compaction failed: network error");
			}),
		).rejects.toThrow("Compaction failed: network error");
	});
});

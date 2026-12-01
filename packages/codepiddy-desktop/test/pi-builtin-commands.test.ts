import type { AgentCommandOption } from "@codepiddy/shared";
import { describe, expect, it } from "vitest";
import { mergePiCommands } from "../src/main/pi-builtin-commands.ts";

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
});

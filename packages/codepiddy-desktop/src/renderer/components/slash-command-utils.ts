import type { AgentCommandOption } from "@codepiddy/shared";

export function isExecutableSlashInvocation(query: string, commands: AgentCommandOption[]): boolean {
	const trimmed = query.trim();
	const match = /^\/([^\s]+)(?:\s+([\s\S]*))?$/.exec(trimmed);
	if (!match) return false;
	const name = match[1] ?? "";
	return commands.some((command) => command.name === name);
}

export function shouldExecuteCommandOnSelect(command: AgentCommandOption): boolean {
	return command.source !== "skill" && command.source !== "prompt";
}

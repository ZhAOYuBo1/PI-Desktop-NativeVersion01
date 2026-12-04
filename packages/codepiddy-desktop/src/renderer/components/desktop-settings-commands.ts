export type DesktopSettingsCommandTarget = "diagnostics" | "llama" | "mcp";

/** Desktop-owned slash commands must not be sent to Pi as chat prompts. */
export function resolveDesktopSettingsCommand(name: string): DesktopSettingsCommandTarget | null {
	if (name === "debug") return "diagnostics";
	if (name === "llama") return "llama";
	if (name === "mcp") return "mcp";
	return null;
}

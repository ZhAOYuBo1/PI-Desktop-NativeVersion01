export type AssistantMessageStatus = "streaming" | "complete" | "aborted" | "error";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function assistantMessageStatus(value: unknown): Exclude<AssistantMessageStatus, "streaming"> {
	if (!isRecord(value)) return "complete";
	if (value.stopReason === "aborted") return "aborted";
	if (value.stopReason === "error") return "error";
	return "complete";
}

export function assistantTextOrTerminalFallback(
	text: string,
	status: Exclude<AssistantMessageStatus, "streaming">,
	errorMessage?: string,
): string {
	if (text) return text;
	if (status === "aborted") return "本轮已中断。";
	if (status === "error") return errorMessage || "本轮回复失败。";
	return "";
}

export function shouldKeepHistoryMessage(input: {
	role: string;
	text: string;
	thinking: string;
	hasUserImages: boolean;
	hasToolImages: boolean;
	status: Exclude<AssistantMessageStatus, "streaming">;
}): boolean {
	if (input.text || input.thinking) return true;
	if (input.role === "user" && input.hasUserImages) return true;
	if (input.role === "toolResult" && input.hasToolImages) return true;
	return input.role === "assistant" && (input.status === "aborted" || input.status === "error");
}

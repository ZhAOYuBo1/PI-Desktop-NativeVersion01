import type { AgentImageAttachment } from "@codepiddy/shared";
import type { AssistantMessageStatus } from "./assistant-message-status.ts";
import type { FinalStreamStats, MessageUsageSummary } from "./stream-stats.ts";
import type { ToolResultImage } from "./tool-result-images.ts";

export type TranscriptItem =
	| {
			id: string;
			type: "user";
			/** Pi SessionEntry id，历史事件行按它去重。 */
			entryId?: string;
			parentId?: string | null;
			text: string;
			images?: AgentImageAttachment[];
			delivery?: "steer" | "followUp";
			/** 实时气泡标记：Pi 核心会展开提示词模板 / 执行扩展命令，历史条目形态不同，先折行显示 */
			invocationKind?: "prompt" | "extension";
			invocationName?: string;
			createdAt?: string;
	  }
	| {
			id: string;
			type: "assistant";
			entryId?: string;
			parentId?: string | null;
			text: string;
			thinking?: string;
			parts?: AssistantTranscriptPart[];
			status: AssistantMessageStatus;
			createdAt?: string;
			completedAt?: number;
			streamStartedAt?: number;
			streamStats?: FinalStreamStats;
			/** Pi 原生 message.usage 的完整值；缺失时回退到字符估算。 */
			usage?: MessageUsageSummary;
			/** 生成这条回复时实际使用的 thinking level（Pi 原生字段）。 */
			thinkingLevel?: string;
			/** 生成这条回复时实际使用的模型，用于逐条显示模型名。 */
			modelProvider?: string;
			modelId?: string;
			/** Provider 报告的实际响应模型；没有该字段时不推断路由。 */
			responseModel?: string;
	  }
	| {
			id: string;
			type: "system";
			entryId?: string;
			parentId?: string | null;
			text: string;
			tone?: "info" | "warning" | "error";
			createdAt?: string;
	  }
	| {
			id: string;
			type: "tool";
			entryId?: string;
			parentId?: string | null;
			name: string;
			args: string;
			text: string;
			details?: unknown;
			images?: ToolResultImage[];
			usage?: MessageUsageSummary;
			status: "running" | "completed";
			isError: boolean;
			startedAt?: number;
			completedAt?: number;
			durationMs?: number;
	  }
	| {
			id: string;
			type: "compaction";
			entryId?: string;
			parentId?: string | null;
			text: string;
			summary: string;
			tokensBefore: number;
			createdAt?: string;
	  }
	| {
			id: string;
			type: "context_edit";
			entryId?: string;
			parentId?: string | null;
			text: string;
			targetId: string;
			replacement: string;
			createdAt?: string;
	  }
	| {
			id: string;
			type: "model_change";
			entryId?: string;
			parentId?: string | null;
			text: string;
			modelProvider?: string;
			modelId: string;
			createdAt?: string;
	  }
	| {
			id: string;
			type: "thinking_level_change";
			entryId?: string;
			parentId?: string | null;
			text: string;
			thinkingLevel: string;
			createdAt?: string;
	  };

export type AssistantTranscriptPart =
	| { type: "thinking"; key: string; text: string }
	| { type: "text"; key: string; text: string }
	| { type: "toolCall"; key: string; id: string; name: string; args: string };

import { describe, expect, it } from "vitest";
import {
	buildInlineTranscriptBlocks,
	buildTranscriptTurnRows,
	findActiveTranscriptProcessBlockId,
	findFinalAssistantIds,
	findTranscriptTurnFooterIndex,
	groupTranscriptIntoTurns,
	hideLeadingSessionConfigurationEvents,
	processGroupElapsedMs,
	resolveProcessDisclosure,
	shouldShowTurnUsageFooter,
} from "../src/renderer/components/turn-group.ts";

type TestItem = {
	id: string;
	entryId?: string;
	type: string;
	createdAt?: string;
};

const blockOptions = {
	isProcessEntry: (item: TestItem) => item.type === "tool" || item.id === "thinking",
	isBoundaryItem: (item: TestItem) => item.type === "user" || item.type === "system" || item.id === "answer",
	isProcessError: (item: TestItem) => item.id === "bad-tool",
	timing: (item: TestItem) => (item.type === "tool" ? { startedAt: 100, endedAt: 200 } : {}),
};

describe("in-place transcript blocks", () => {
	it("hides model and thinking initialization before the first conversation entry", () => {
		const items = hideLeadingSessionConfigurationEvents([
			{ id: "model", type: "model_change" },
			{ id: "thinking", type: "thinking_level_change" },
			{ id: "model-2", type: "model_change" },
		]);
		expect(items).toEqual([]);
	});

	it("keeps model and thinking changes after the conversation starts", () => {
		const items = hideLeadingSessionConfigurationEvents([
			{ id: "model", type: "model_change" },
			{ id: "user", type: "user" },
			{ id: "model-2", type: "model_change" },
		]);
		expect(items.map((item) => item.id)).toEqual(["user", "model-2"]);
	});

	it("groups consecutive process rows at their original position", () => {
		const blocks = buildInlineTranscriptBlocks(
			[
				{ id: "user", type: "user" },
				{ id: "thinking", type: "assistant" },
				{ id: "tool", type: "tool" },
				{ id: "answer", type: "assistant" },
				{ id: "system", type: "system" },
				{ id: "tool-2", type: "tool" },
			],
			blockOptions,
		);

		expect(blocks.map((block) => block.kind)).toEqual(["entry", "process", "entry", "entry", "process"]);
		const firstProcess = blocks[1];
		expect(firstProcess?.kind === "process" ? firstProcess.entries.map((entry) => entry.item.id) : []).toEqual([
			"thinking",
			"tool",
		]);
		expect(firstProcess?.kind === "process" ? firstProcess.startedAt : undefined).toBe(100);
		expect(firstProcess?.kind === "process" ? firstProcess.endedAt : undefined).toBe(200);
		const lastProcess = blocks[4];
		expect(lastProcess?.kind === "process" ? lastProcess.entries.map((entry) => entry.item.id) : []).toEqual([
			"tool-2",
		]);
	});

	it("resolves process disclosure without letting completed auto-open state leak", () => {
		const resolve = (overrides: Partial<Parameters<typeof resolveProcessDisclosure>[0]> = {}) =>
			resolveProcessDisclosure({
				active: false,
				errorCount: 0,
				detailHoldOpen: false,
				expandedDetails: new Map(),
				...overrides,
			});

		expect(resolve({ active: true })).toEqual({ collapsed: false, detailHoldAction: "none" });
		expect(resolve({ errorCount: 1 })).toEqual({ collapsed: true, detailHoldAction: "none" });
		expect(resolve()).toEqual({ collapsed: true, detailHoldAction: "none" });
		expect(resolve({ expandedDetails: new Map([["tool:auto", false]]) })).toEqual({
			collapsed: false,
			detailHoldAction: "none",
		});
		expect(resolve({ expandedDetails: new Map([["tool:manual", true]]) })).toEqual({
			collapsed: false,
			detailHoldAction: "open",
		});
		expect(resolve({ manualCollapsed: false })).toEqual({ collapsed: false, detailHoldAction: "none" });
		expect(
			resolve({
				manualCollapsed: true,
				detailHoldOpen: true,
				expandedDetails: new Map([["tool:manual", true]]),
			}),
		).toEqual({ collapsed: true, detailHoldAction: "none" });
	});

	it("restores a child-held parent and closes it after the child is closed", () => {
		const restored = resolveProcessDisclosure({
			active: false,
			errorCount: 0,
			detailHoldOpen: true,
			expandedDetails: new Map([["tool:manual", true]]),
		});
		expect(restored).toEqual({ collapsed: false, detailHoldAction: "open" });

		const afterChildClose = resolveProcessDisclosure({
			active: false,
			errorCount: 0,
			detailHoldOpen: true,
			expandedDetails: new Map(),
		});
		expect(afterChildClose).toEqual({ collapsed: true, detailHoldAction: "closed" });
	});

	it("auto-collapses a failed process group once the turn finishes", () => {
		const blocks = buildInlineTranscriptBlocks(
			[
				{ id: "user", type: "user" },
				{ id: "bad-tool", type: "tool" },
				{ id: "answer", type: "assistant" },
			],
			blockOptions,
		);
		const process = blocks.find((block) => block.kind === "process");
		expect(process?.kind === "process" ? process.errorCount : 0).toBe(1);
		expect(
			resolveProcessDisclosure({
				active: false,
				errorCount: 1,
				detailHoldOpen: false,
				expandedDetails: new Map(),
			}),
		).toEqual({ collapsed: true, detailHoldAction: "none" });
	});

	it("keeps process disclosure ids stable when earlier rows change", () => {
		const before = buildInlineTranscriptBlocks(
			[
				{ id: "tool-local", entryId: "entry-tool", type: "tool" },
				{ id: "answer", type: "assistant" },
			],
			blockOptions,
		);
		const after = buildInlineTranscriptBlocks(
			[
				{ id: "model-event", type: "model_change" },
				{ id: "tool-local", entryId: "entry-tool", type: "tool" },
				{ id: "answer", type: "assistant" },
			],
			blockOptions,
		);
		const beforeProcess = before.find((block) => block.kind === "process");
		const afterProcess = after.find((block) => block.kind === "process");
		expect(beforeProcess?.id).toBe("process-entry-tool");
		expect(afterProcess?.id).toBe(beforeProcess?.id);
	});

	it("groups by user prompt but never reorders source rows", () => {
		const items: TestItem[] = [
			{ id: "user", type: "user" },
			{ id: "thinking", type: "assistant" },
			{ id: "tool", type: "tool" },
			{ id: "answer", type: "assistant" },
			{ id: "user-2", type: "user" },
			{ id: "answer-2", type: "assistant" },
		];
		const rows = buildTranscriptTurnRows(items);
		expect(rows.map((row) => row.endIndex)).toEqual([3, 5]);
		expect(rows[0]?.turn.entries.map((entry) => entry.item.id)).toEqual(["user", "thinking", "tool", "answer"]);
		expect(rows[1]?.turn.entries.map((entry) => entry.item.id)).toEqual(["user-2", "answer-2"]);
	});

	it("starts a new turn at each user message", () => {
		const turns = groupTranscriptIntoTurns([
			{ id: "assistant-0", type: "assistant" },
			{ id: "user-1", type: "user" },
			{ id: "assistant-1", type: "assistant" },
			{ id: "user-2", type: "user" },
			{ id: "assistant-2", type: "assistant" },
		]);
		expect(turns.map((turn) => turn.entries.map((entry) => entry.item.id))).toEqual([
			["assistant-0"],
			["user-1", "assistant-1"],
			["user-2", "assistant-2"],
		]);
	});

	it("marks only the final textual assistant in each turn", () => {
		const finalIds = findFinalAssistantIds([
			{ id: "thinking", type: "assistant", text: "" },
			{ id: "commentary", type: "assistant", text: "先检查代码。" },
			{ id: "tool", type: "tool" },
			{ id: "answer", type: "assistant", text: "修改已完成。" },
			{ id: "user-2", type: "user" },
			{ id: "answer-2", type: "assistant", text: "第二轮完成。" },
		]);
		expect([...finalIds]).toEqual(["answer", "answer-2"]);
	});

	it("does not mark text that contains a tool call as the final answer", () => {
		const finalIds = findFinalAssistantIds([
			{
				id: "commentary",
				type: "assistant",
				text: "我先读取文件。",
				parts: [{ type: "text" }, { type: "toolCall" }],
			},
			{ id: "tool", type: "tool" },
			{ id: "answer", type: "assistant", text: "修改完成。" },
		]);
		expect([...finalIds]).toEqual(["answer"]);
	});

	it("keeps the latest process group active while its turn is still running", () => {
		const blocks = buildInlineTranscriptBlocks(
			[
				{ id: "user", type: "user" },
				{ id: "tool", type: "tool" },
				{ id: "answer", type: "assistant" },
			],
			blockOptions,
		);
		expect(findActiveTranscriptProcessBlockId(blocks, 0, true)).toBe("process-tool");
		expect(findActiveTranscriptProcessBlockId(blocks, 0, false)).toBeNull();
		expect(findActiveTranscriptProcessBlockId(blocks, 2, true)).toBeNull();
	});

	it("keeps advancing active process time even when an older end timestamp exists", () => {
		expect(processGroupElapsedMs(true, 5000, 1000, 2000)).toBe(4000);
		expect(processGroupElapsedMs(false, 5000, 1000, 2000)).toBe(1000);
		expect(processGroupElapsedMs(false, 5000, 1000, undefined)).toBe(0);
		expect(processGroupElapsedMs(true, 5000, undefined, undefined)).toBeNull();
	});

	it("hides latest-turn usage until the response finishes", () => {
		expect(shouldShowTurnUsageFooter(true, true)).toBe(false);
		expect(shouldShowTurnUsageFooter(false, true)).toBe(true);
		expect(shouldShowTurnUsageFooter(true, false)).toBe(true);
	});

	it("anchors usage to the final answer before later session events", () => {
		const items = [
			{ id: "user", type: "user" },
			{ id: "answer", type: "assistant" },
			{ id: "context", type: "context_edit" },
		];
		const turn = groupTranscriptIntoTurns(items)[0];
		expect(turn).toBeDefined();
		if (!turn) return;
		expect(findTranscriptTurnFooterIndex(turn, new Set(["answer"]))).toBe(1);
	});
});

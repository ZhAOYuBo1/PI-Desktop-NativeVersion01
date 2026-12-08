// 参考项目 projectTranscriptTurn / ProcessActivityGroup：连续过程行就地折叠，其余行保持原始顺序。
export interface TurnEntry<T> {
	item: T;
	/** 在整条转录流中的全局下标。 */
	index: number;
}

export interface TranscriptTurn<T> {
	id: string;
	entries: TurnEntry<T>[];
	startedAt?: string;
	endedAt?: string;
}

export interface TranscriptEntryTiming {
	startedAt?: number;
	endedAt?: number;
}

export interface TranscriptBlockEntry<T> {
	kind: "entry";
	id: string;
	entry: TurnEntry<T>;
}

export interface TranscriptBlockProcess<T> {
	kind: "process";
	id: string;
	entries: TurnEntry<T>[];
	startedAt?: number;
	endedAt?: number;
	errorCount: number;
}

export type TranscriptBlock<T> = TranscriptBlockEntry<T> | TranscriptBlockProcess<T>;

export interface TranscriptBlockOptions<T> {
	/** 工具、纯思考片段等可折叠过程行。 */
	isProcessEntry(item: T): boolean;
	/** 用户、系统、session event、正文、错误行必须留在过程外。 */
	isBoundaryItem(item: T): boolean;
	isProcessError?(item: T): boolean;
	timing?(item: T): TranscriptEntryTiming;
}

export interface TranscriptTurnRow<T> {
	turn: TranscriptTurn<T>;
	/** 这一轮最后一条记录在整条转录流中的下标，用来挂载整轮用量页脚。 */
	endIndex: number;
}

/**
 * The first prompt owns its initial model and thinking configuration. Pi writes those
 * entries while initializing a session, but they should not become visible timeline rows
 * before the first user turn or assistant response.
 */
export function hideLeadingSessionConfigurationEvents<T extends { type: string }>(items: T[]): T[] {
	const firstConversationIndex = items.findIndex((item) => item.type === "user" || item.type === "assistant");
	return items.filter(
		(item, index) =>
			(firstConversationIndex >= 0 && index >= firstConversationIndex) ||
			(item.type !== "model_change" && item.type !== "thinking_level_change"),
	);
}

/** 一轮 = 一条 user 消息及其之后、下一条 user 消息之前的所有记录。 */
export function groupTranscriptIntoTurns<T extends { id: string; type: string; createdAt?: string }>(
	items: T[],
): TranscriptTurn<T>[] {
	const turns: TranscriptTurn<T>[] = [];
	let current: TranscriptTurn<T> | null = null;
	items.forEach((item, index) => {
		if (item.type === "user" || !current) {
			current = { id: `turn-${index}`, entries: [] };
			turns.push(current);
		}
		(current as TranscriptTurn<T>).entries.push({ item, index });
	});
	for (const turn of turns) {
		const times = turn.entries
			.map((entry) => entry.item.createdAt)
			.filter((value): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value)));
		if (times.length > 0) {
			turn.startedAt = times[0];
			turn.endedAt = times[times.length - 1];
		}
	}
	return turns;
}

/** 按原始 items 渲染；这里只额外给出每轮结束位置，供页脚汇总 usage。 */
export function buildTranscriptTurnRows<T extends { id: string; type: string; createdAt?: string }>(
	items: T[],
): TranscriptTurnRow<T>[] {
	return groupTranscriptIntoTurns(items).map((turn) => ({
		turn,
		endIndex: turn.entries.at(-1)?.index ?? 0,
	}));
}

/** 用量属于本轮最终回答，不跟随回答之后才发生的 session 事件。 */
export function findTranscriptTurnFooterIndex<T extends { id: string; type: string }>(
	turn: TranscriptTurn<T>,
	finalAssistantIds: ReadonlySet<string>,
): number {
	for (let index = turn.entries.length - 1; index >= 0; index -= 1) {
		const entry = turn.entries[index];
		if (entry?.item.type === "assistant" && finalAssistantIds.has(entry.item.id)) return entry.index;
	}
	return turn.entries.at(-1)?.index ?? 0;
}

/**
 * 最后一轮回答只给每轮最后一条有正文的 assistant 展开操作。中间的说明、思考和
 * 工具调用属于过程，不能获得 Fork / 复制这类最终回答语义。
 */
export function findFinalAssistantIds<
	T extends { id: string; type: string; text?: string; parts?: readonly { type: string }[] },
>(items: T[]): Set<string> {
	const result = new Set<string>();
	for (const turn of groupTranscriptIntoTurns(items)) {
		let lastProcessIndex = -1;
		for (const entry of turn.entries) {
			const item = entry.item;
			const hasToolCall = item.parts?.some((part) => part.type === "toolCall") ?? false;
			if (item.type === "tool" || hasToolCall) lastProcessIndex = entry.index;
		}
		const finalTextAssistant = turn.entries
			.filter((entry) => entry.index > lastProcessIndex)
			.map((entry) => entry.item)
			.filter(
				(item) =>
					item.type === "assistant" &&
					item.text?.trim().length &&
					!(item.parts?.some((part) => part.type === "toolCall") ?? false),
			);
		const finalAssistant = finalTextAssistant.at(-1);
		if (finalAssistant) result.add(finalAssistant.id);
	}
	return result;
}

/**
 * 把连续过程行收进一个就地过程组，遇到正文/事件/用户行立即 flush。
 * 与参考项目的差别只是：过程组不统一搬到正文上方，而是留在它原本发生的位置。
 */
export function buildInlineTranscriptBlocks<T>(items: T[], options: TranscriptBlockOptions<T>): TranscriptBlock<T>[] {
	const blocks: TranscriptBlock<T>[] = [];
	let processEntries: TurnEntry<T>[] = [];

	const flushProcess = (): void => {
		if (processEntries.length === 0) return;
		const firstEntry = processEntries[0];
		const firstItem =
			firstEntry && typeof firstEntry.item === "object" && firstEntry.item !== null
				? (firstEntry.item as { id?: unknown; entryId?: unknown })
				: undefined;
		const firstItemId =
			typeof firstItem?.entryId === "string" && firstItem.entryId
				? firstItem.entryId
				: typeof firstItem?.id === "string" && firstItem.id
					? firstItem.id
					: undefined;
		const stableId = firstItemId ?? String(firstEntry?.index ?? 0);
		const timed = processEntries
			.map((entry) => options.timing?.(entry.item))
			.filter((timing): timing is TranscriptEntryTiming => timing !== undefined);
		const starts = timed
			.map((timing) => timing.startedAt)
			.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
		const ends = timed
			.map((timing) => timing.endedAt)
			.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
		const startedAt = starts.length > 0 ? Math.min(...starts) : ends.length > 0 ? Math.min(...ends) : undefined;
		const errorCount = processEntries.filter((entry) => options.isProcessError?.(entry.item) === true).length;
		blocks.push({
			kind: "process",
			id: `process-${stableId}`,
			entries: processEntries,
			...(startedAt !== undefined ? { startedAt } : {}),
			...(ends.length > 0 ? { endedAt: Math.max(...ends) } : {}),
			errorCount,
		});
		processEntries = [];
	};

	items.forEach((item, index) => {
		const entry = { item, index };
		if (options.isBoundaryItem(item) || !options.isProcessEntry(item)) {
			flushProcess();
			blocks.push({ kind: "entry", id: `entry-${index}`, entry });
			return;
		}
		processEntries.push(entry);
	});
	flushProcess();
	return blocks;
}

/** 最新一轮只要仍在运行，它最后一个过程组就继续计时，即使后面已开始输出正文。 */
export function findActiveTranscriptProcessBlockId<T>(
	blocks: readonly TranscriptBlock<T>[],
	latestTurnStartIndex: number,
	running: boolean,
): string | null {
	if (!running) return null;
	for (let index = blocks.length - 1; index >= 0; index -= 1) {
		const block = blocks[index];
		if (block?.kind === "process" && block.entries.some((entry) => entry.index >= latestTurnStartIndex)) {
			return block.id;
		}
	}
	return null;
}

export function processGroupElapsedMs(
	active: boolean,
	now: number,
	startedAt: number | undefined,
	recordedEnd: number | undefined,
): number | null {
	if (startedAt === undefined) return null;
	const endedAt = active ? now : (recordedEnd ?? startedAt);
	return Math.max(0, endedAt - startedAt);
}

export function shouldShowTurnUsageFooter(running: boolean, latestTurn: boolean): boolean {
	return !(running && latestTurn);
}

/** 中文口径：45秒 / 13分钟15秒 / 2小时3分钟。 */
export function formatTurnElapsed(ms: number): string {
	const totalSeconds = Math.max(0, Math.round(ms / 1000));
	if (totalSeconds < 60) return `${totalSeconds}秒`;
	const minutes = Math.floor(totalSeconds / 60);
	if (minutes < 60) {
		const seconds = totalSeconds % 60;
		return seconds === 0 ? `${minutes}分钟` : `${minutes}分钟${seconds}秒`;
	}
	const hours = Math.floor(minutes / 60);
	const restMinutes = minutes % 60;
	return restMinutes === 0 ? `${hours}小时` : `${hours}小时${restMinutes}分钟`;
}

export type ProcessDetailHoldAction = "none" | "open" | "closed";

export interface ProcessDisclosureState {
	manualCollapsed?: boolean;
	active: boolean;
	errorCount: number;
	detailHoldOpen: boolean;
	expandedDetails: ReadonlyMap<string, boolean>;
}

export interface ProcessDisclosureDecision {
	collapsed: boolean;
	detailHoldAction: ProcessDetailHoldAction;
}

/**
 * 父过程组展开状态优先级：
 * 1. 用户手动展开/收起；
 * 2. 运行中的过程自动展开；
 * 3. 已持久化的子卡查看状态继续托住父组；
 * 4. 当前任一子卡展开时托住父组；
 * 5. 其余完成态自动收起。
 */
export function resolveProcessDisclosure(state: ProcessDisclosureState): ProcessDisclosureDecision {
	const hasExpandedDetail = state.expandedDetails.size > 0;
	const hasPersistedDetail = [...state.expandedDetails.values()].some(Boolean);
	let detailHoldAction: ProcessDetailHoldAction = "none";
	if (state.manualCollapsed === undefined && !state.active) {
		if (hasPersistedDetail) detailHoldAction = "open";
		else if (state.detailHoldOpen && !hasExpandedDetail) detailHoldAction = "closed";
	}
	const effectiveDetailHold = state.detailHoldOpen && detailHoldAction !== "closed";
	// 失败数量只用于状态摘要。轮次结束后仍要自动折叠，避免一次失败让整组永久展开。
	const collapsed = state.manualCollapsed ?? !(state.active || effectiveDetailHold || hasExpandedDetail);
	return { collapsed, detailHoldAction };
}

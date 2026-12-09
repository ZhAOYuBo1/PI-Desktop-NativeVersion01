import { type CSSProperties, type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildTranscriptMarkers } from "./transcript-markers.ts";
import type { TranscriptItem } from "./transcript-types.ts";

const MINIMAP_MAGNIFY_RADIUS = 46;
const MINIMAP_MAGNIFY_BOOST = 1.35;
/** 定位条一次最多显示多少条；超出后用滚轮上下翻窗口。 */
const MINIMAP_VISIBLE_MAX = 20;
/** 新滚进来的刻度先亮黄色，这段时间后回归蓝色。 */
const MINIMAP_SCROLLED_IN_MS = 700;

export function TranscriptMinimap({
	items,
	onJump,
	scrollRef,
}: {
	items: TranscriptItem[];
	onJump(entryId: string): void;
	scrollRef: MutableRefObject<HTMLDivElement | null>;
}) {
	const markers = useMemo(() => buildTranscriptMarkers(items), [items]);
	const markerIdSet = useMemo(() => new Set(markers.map((marker) => marker.id)), [markers]);
	const [activeId, setActiveId] = useState<string | null>(null);
	const [overflows, setOverflows] = useState(false);
	const [windowStart, setWindowStart] = useState(0);
	/** 本次窗口变化里新滚进来的刻度，用黄色区分；下次窗口变化时重新计算。 */
	const [scrolledInIds, setScrolledInIds] = useState<Set<string>>(new Set());
	const scrollable = markers.length > MINIMAP_VISIBLE_MAX;
	const railRef = useRef<HTMLElement | null>(null);
	const tickRefs = useRef(new Map<string, HTMLButtonElement>());
	const cachedOffsetsRef = useRef<{ id: string; offset: number }[]>([]);
	const activeIdRef = useRef<string | null>(null);
	const overflowsRef = useRef(false);
	const frameRef = useRef(0);
	const previousWindowIdsRef = useRef<Set<string>>(new Set());
	const scrolledInTimerRef = useRef(0);
	const wheelAccumulatorRef = useRef(0);
	const resolveScrollElement = useCallback(
		() =>
			scrollRef.current ??
			document.querySelector<HTMLDivElement>('.transcript-pane[data-visible="true"] .transcript'),
		[scrollRef],
	);

	// 从 DOM 采样 marker 的绝对偏移；marker 锚定 user 消息节点，一定已渲染。
	const recomputeOffsets = useCallback(() => {
		const element = resolveScrollElement();
		if (!element) {
			cachedOffsetsRef.current = [];
			return;
		}
		const baseTop = element.getBoundingClientRect().top;
		const offsets: { id: string; offset: number }[] = [];
		element.querySelectorAll<HTMLElement>("[data-minimap-id]").forEach((node) => {
			const id = node.dataset.minimapId ?? "";
			if (!markerIdSet.has(id)) return;
			offsets.push({ id, offset: node.getBoundingClientRect().top - baseTop + element.scrollTop });
		});
		cachedOffsetsRef.current = offsets;
	}, [markerIdSet, resolveScrollElement]);

	// 缓存偏移 + 二分查找当前 marker，视口上方 30% 作为锚点（参考项目做法）。
	const updateActive = useCallback(() => {
		const element = resolveScrollElement();
		if (!element) return;
		const offsets = cachedOffsetsRef.current;
		if (offsets.length === 0) {
			if (activeIdRef.current !== null) {
				activeIdRef.current = null;
				setActiveId(null);
			}
			return;
		}
		const anchor = element.scrollTop + element.clientHeight * 0.3;
		let low = 0;
		let high = offsets.length - 1;
		while (low < high) {
			const mid = (low + high + 1) >>> 1;
			if (offsets[mid].offset <= anchor) low = mid;
			else high = mid - 1;
		}
		const id = offsets[low].id;
		if (id !== activeIdRef.current) {
			activeIdRef.current = id;
			setActiveId(id);
		}
	}, [resolveScrollElement]);

	const updateOverflow = useCallback(() => {
		const element = resolveScrollElement();
		if (!element) {
			if (overflowsRef.current) {
				overflowsRef.current = false;
				setOverflows(false);
			}
			return;
		}
		const next = element.scrollHeight - element.clientHeight > 1;
		if (next !== overflowsRef.current) {
			overflowsRef.current = next;
			setOverflows(next);
		}
	}, [resolveScrollElement]);

	useEffect(() => {
		recomputeOffsets();
		updateActive();
		updateOverflow();
	}, [recomputeOffsets, updateActive, updateOverflow]);

	// 滚动、内容高度与视口变化都会移动 marker 与 active，按帧合并。
	// Pane 换了可见性后 ref 可能晚一拍可用，因此首帧找不到时继续重试。
	useEffect(() => {
		let element: HTMLDivElement | null = null;
		let scrollFrame = 0;
		let resizeFrame = 0;
		let attachFrame = 0;
		let attachAttempts = 0;
		let observer: ResizeObserver | null = null;
		const scheduleScroll = (): void => {
			cancelAnimationFrame(scrollFrame);
			scrollFrame = requestAnimationFrame(() => {
				updateActive();
				updateOverflow();
			});
		};
		const scheduleResize = (): void => {
			cancelAnimationFrame(resizeFrame);
			resizeFrame = requestAnimationFrame(() => {
				recomputeOffsets();
				updateActive();
				updateOverflow();
			});
		};
		const attach = (): void => {
			element = resolveScrollElement();
			if (!element && attachAttempts < 60) {
				attachAttempts += 1;
				attachFrame = requestAnimationFrame(attach);
				return;
			}
			if (!element) return;
			recomputeOffsets();
			updateActive();
			updateOverflow();
			element.addEventListener("scroll", scheduleScroll, { passive: true });
			const content = element.firstElementChild;
			observer = content && typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleResize) : null;
			if (observer && content) observer.observe(content);
		};
		attach();
		window.addEventListener("resize", scheduleResize);
		return () => {
			element?.removeEventListener("scroll", scheduleScroll);
			observer?.disconnect();
			cancelAnimationFrame(attachFrame);
			cancelAnimationFrame(scrollFrame);
			cancelAnimationFrame(resizeFrame);
			window.removeEventListener("resize", scheduleResize);
		};
	}, [recomputeOffsets, resolveScrollElement, updateActive, updateOverflow]);

	// active 跑出窗口时把窗口移到它附近，保证高亮始终可见。
	useEffect(() => {
		if (markers.length <= MINIMAP_VISIBLE_MAX) return;
		const index = markers.findIndex((marker) => marker.id === activeId);
		if (index < 0) return;
		setWindowStart((current) => {
			if (index >= current && index < current + MINIMAP_VISIBLE_MAX) return current;
			const maxStart = markers.length - MINIMAP_VISIBLE_MAX;
			return Math.min(Math.max(index - Math.floor(MINIMAP_VISIBLE_MAX / 2), 0), maxStart);
		});
	}, [activeId, markers]);

	/*
	 * 和上一次窗口的 id 做差集，只给这次新滚进来的刻度亮黄色；700ms 后回归蓝色。
	 * 上次已经在窗口里的始终是蓝色，窗口本身也始终是 20 条。
	 */
	useEffect(() => {
		const start = Math.min(windowStart, Math.max(0, markers.length - MINIMAP_VISIBLE_MAX));
		const current = new Set(markers.slice(start, start + MINIMAP_VISIBLE_MAX).map((marker) => marker.id));
		const previous = previousWindowIdsRef.current;
		previousWindowIdsRef.current = current;
		if (previous.size === 0) return;
		const added = [...current].filter((id) => !previous.has(id));
		if (added.length === 0) return;
		window.clearTimeout(scrolledInTimerRef.current);
		setScrolledInIds(new Set(added));
		scrolledInTimerRef.current = window.setTimeout(() => setScrolledInIds(new Set()), MINIMAP_SCROLLED_IN_MS);
	}, [windowStart, markers]);

	// 滚轮上下翻定位条窗口。非 passive 监听，避免和转录区滚动争抢。
	useEffect(() => {
		// rail 只有 overflows 时才挂载，因此这个值必须参与依赖以重挂监听。
		void overflows;
		const rail = railRef.current;
		if (!rail || markers.length <= MINIMAP_VISIBLE_MAX) return;
		const maxStart = markers.length - MINIMAP_VISIBLE_MAX;
		const onWheel = (event: WheelEvent): void => {
			if (event.deltaY === 0) return;
			event.preventDefault();
			// 按像素量累积：鼠标一格滚轮约 100px、触控板是连续小增量，
			// 固定每事件 1 格的话要滚几十下才到最后一轮。约 28px 折算一格。
			const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
			wheelAccumulatorRef.current += event.deltaY * unit;
			let step = 0;
			while (wheelAccumulatorRef.current >= 28 && step < 10) {
				step += 1;
				wheelAccumulatorRef.current -= 28;
			}
			while (wheelAccumulatorRef.current <= -28 && step > -10) {
				step -= 1;
				wheelAccumulatorRef.current += 28;
			}
			if (step !== 0) {
				setWindowStart((current) => Math.min(Math.max(current + step, 0), maxStart));
			}
		};
		rail.addEventListener("wheel", onWheel, { passive: false });
		return () => rail.removeEventListener("wheel", onWheel);
	}, [markers.length, overflows]);

	function applyMagnify(clientY: number): void {
		const rail = railRef.current;
		if (!rail) return;
		const y = clientY - rail.getBoundingClientRect().top;
		cancelAnimationFrame(frameRef.current);
		frameRef.current = requestAnimationFrame(() => {
			for (const tick of tickRefs.current.values()) {
				const center = tick.offsetTop + tick.offsetHeight / 2;
				const distance = Math.abs(y - center);
				const falloff =
					distance >= MINIMAP_MAGNIFY_RADIUS ? 0 : Math.cos((distance / MINIMAP_MAGNIFY_RADIUS) * (Math.PI / 2));
				tick.style.setProperty("--minimap-magnify", String(1 + (MINIMAP_MAGNIFY_BOOST - 1) * falloff));
			}
		});
	}

	function resetMagnify(): void {
		cancelAnimationFrame(frameRef.current);
		for (const tick of tickRefs.current.values()) tick.style.setProperty("--minimap-magnify", "1");
	}

	useEffect(
		() => () => {
			cancelAnimationFrame(frameRef.current);
			window.clearTimeout(scrolledInTimerRef.current);
		},
		[],
	);

	if (markers.length < 2 || !overflows) return null;
	const maxStart = Math.max(0, markers.length - MINIMAP_VISIBLE_MAX);
	const visibleStart = Math.min(windowStart, maxStart);
	const visibleMarkers = markers.slice(visibleStart, visibleStart + MINIMAP_VISIBLE_MAX);
	return (
		<nav
			className="transcript-minimap"
			aria-label="对话快速定位"
			ref={railRef}
			style={{ "--transcript-marker-count": markers.length } as CSSProperties}
			data-scrollable={scrollable ? "true" : "false"}
			onMouseMove={(event) => applyMagnify(event.clientY)}
			onMouseLeave={resetMagnify}
		>
			{visibleMarkers.map((marker, visibleIndex) => {
				const offset = visibleIndex - (visibleMarkers.length - 1) / 2;
				const label = `第 ${marker.turn} 轮：${marker.preview}`;
				return (
					<button
						key={marker.id}
						type="button"
						ref={(element) => {
							if (element) tickRefs.current.set(marker.id, element);
							else tickRefs.current.delete(marker.id);
						}}
						className={`transcript-minimap-tick tick-user${
							scrolledInIds.has(marker.id) ? " tick-scrolled-in" : ""
						}${marker.id === activeId ? " active" : ""}`}
						style={{ top: `calc(50% + ${offset * 20}px)` }}
						onClick={() => onJump(marker.id)}
						aria-label={label}
					>
						<span className="transcript-minimap-preview" role="tooltip">
							<strong>第 {marker.turn} 轮 · 你的消息</strong>
							<span>{marker.preview}</span>
							<small>点击平滑滚动到这条消息</small>
						</span>
					</button>
				);
			})}
		</nav>
	);
}

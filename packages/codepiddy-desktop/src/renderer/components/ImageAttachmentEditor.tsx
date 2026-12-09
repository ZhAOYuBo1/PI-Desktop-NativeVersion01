import type { AgentImageAttachment } from "@codepiddy/shared";
import {
	Check,
	Crop,
	Eraser,
	Hand,
	Image as ImageIcon,
	Maximize2,
	MessageSquarePlus,
	Pencil,
	Redo2,
	RotateCcw,
	RotateCw,
	Trash2,
	Undo2,
	X,
	ZoomIn,
	ZoomOut,
} from "lucide-react";
import {
	type CSSProperties,
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { commentCanvasFontSize } from "./image-editor-text.ts";
import { ModalShell } from "./modal-shell.tsx";

type EditorTool = "select" | "draw" | "crop" | "erase" | "comment";
type RotationDirection = "left" | "right";

interface Point {
	x: number;
	y: number;
}

interface CropRect {
	x: number;
	y: number;
	width: number;
	height: number;
}

type ImageEdit =
	| { type: "crop"; rect: CropRect }
	| { type: "rotate"; direction: RotationDirection }
	| { type: "draw"; points: Point[]; color: string; width: number }
	| { type: "erase"; points: Point[]; width: number }
	| { type: "text"; point: Point; text: string; color: string; fontSize: number };

interface DisplaySelection {
	left: number;
	top: number;
	width: number;
	height: number;
}

const MAX_EDITOR_DIMENSION = 2400;
const MIN_ZOOM = 25;
const MAX_ZOOM = 400;
const ZOOM_STEP = 25;
const ERASER_WIDTH_DISPLAY = 18;
const ANNOTATION_COLORS = ["#dc2626", "#2563eb", "#15803d", "#17181a"] as const;

function imageSource(image: AgentImageAttachment): string {
	return `data:${image.mimeType};base64,${image.data}`;
}

function clamp(value: number, minimum: number, maximum: number): number {
	return Math.min(maximum, Math.max(minimum, value));
}

function drawImageAtNaturalSize(image: HTMLImageElement): HTMLCanvasElement {
	const scale = Math.min(1, MAX_EDITOR_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
	canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
	const context = canvas.getContext("2d");
	if (context) {
		context.imageSmoothingEnabled = true;
		context.imageSmoothingQuality = "high";
		context.drawImage(image, 0, 0, canvas.width, canvas.height);
	}
	return canvas;
}

function cropCanvas(source: HTMLCanvasElement, rect: CropRect): HTMLCanvasElement {
	const x = clamp(Math.round(rect.x), 0, Math.max(0, source.width - 1));
	const y = clamp(Math.round(rect.y), 0, Math.max(0, source.height - 1));
	const width = clamp(Math.round(rect.width), 1, source.width - x);
	const height = clamp(Math.round(rect.height), 1, source.height - y);
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	canvas.getContext("2d")?.drawImage(source, x, y, width, height, 0, 0, width, height);
	return canvas;
}

function rotateCanvas(source: HTMLCanvasElement, direction: RotationDirection): HTMLCanvasElement {
	const canvas = document.createElement("canvas");
	canvas.width = source.height;
	canvas.height = source.width;
	const context = canvas.getContext("2d");
	if (context) {
		context.translate(canvas.width / 2, canvas.height / 2);
		context.rotate(direction === "right" ? Math.PI / 2 : -Math.PI / 2);
		context.drawImage(source, -source.width / 2, -source.height / 2);
	}
	return canvas;
}

function renderEdits(original: HTMLImageElement, edits: readonly ImageEdit[]): HTMLCanvasElement {
	let base = drawImageAtNaturalSize(original);
	let annotations = document.createElement("canvas");
	annotations.width = base.width;
	annotations.height = base.height;
	for (const edit of edits) {
		if (edit.type === "crop") {
			base = cropCanvas(base, edit.rect);
			annotations = cropCanvas(annotations, edit.rect);
			continue;
		}
		if (edit.type === "rotate") {
			base = rotateCanvas(base, edit.direction);
			annotations = rotateCanvas(annotations, edit.direction);
			continue;
		}
		const context = annotations.getContext("2d");
		if (!context) continue;
		if (edit.type === "draw") {
			context.strokeStyle = edit.color;
			context.lineWidth = edit.width;
			context.lineCap = "round";
			context.lineJoin = "round";
			context.beginPath();
			for (const [index, point] of edit.points.entries()) {
				if (index === 0) context.moveTo(point.x, point.y);
				else context.lineTo(point.x, point.y);
			}
			context.stroke();
			continue;
		}
		if (edit.type === "erase") {
			context.save();
			context.globalCompositeOperation = "destination-out";
			context.strokeStyle = "#000";
			context.lineWidth = edit.width;
			context.lineCap = "round";
			context.lineJoin = "round";
			context.beginPath();
			for (const [index, point] of edit.points.entries()) {
				if (index === 0) context.moveTo(point.x, point.y);
				else context.lineTo(point.x, point.y);
			}
			context.stroke();
			context.restore();
			continue;
		}
		const fontSize = Math.max(1, edit.fontSize);
		context.save();
		context.font = `600 ${fontSize}px "Segoe UI", "Microsoft YaHei UI", sans-serif`;
		context.textBaseline = "top";
		context.lineJoin = "round";
		context.lineWidth = Math.max(2, fontSize * 0.18);
		context.strokeStyle = "rgba(255, 255, 255, 0.92)";
		context.strokeText(edit.text, edit.point.x, edit.point.y);
		context.fillStyle = edit.color;
		context.fillText(edit.text, edit.point.x, edit.point.y);
		context.restore();
	}
	base.getContext("2d")?.drawImage(annotations, 0, 0);
	return base;
}

export function ImageAttachmentEditor({
	image,
	onClose,
	onSave,
}: {
	image: AgentImageAttachment;
	onClose(): void;
	onSave(image: AgentImageAttachment): void;
}) {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const stageRef = useRef<HTMLDivElement | null>(null);
	const imageRef = useRef<HTMLImageElement | null>(null);
	const drawingRef = useRef<Point[] | null>(null);
	const drawingLastRef = useRef<Point | null>(null);
	const cropStartRef = useRef<Point | null>(null);
	const erasePointsRef = useRef<Point[] | null>(null);
	const commentDraftRef = useRef<{
		x: number;
		y: number;
		left: number;
		top: number;
		text: string;
	} | null>(null);
	const panRef = useRef<{
		pointerId: number;
		startX: number;
		startY: number;
		viewX: number;
		viewY: number;
	} | null>(null);
	const zoomRef = useRef(100);
	const viewOffsetRef = useRef<Point | null>(null);
	const requestZoomRef = useRef<(nextZoom: number, clientX: number, clientY: number) => void>(() => {});
	const [panning, setPanning] = useState(false);
	const [ready, setReady] = useState(false);
	const [edits, setEdits] = useState<ImageEdit[]>([]);
	const [redoEdits, setRedoEdits] = useState<ImageEdit[]>([]);
	const [tool, setTool] = useState<EditorTool>("select");
	const [color, setColor] = useState<(typeof ANNOTATION_COLORS)[number]>(ANNOTATION_COLORS[0]);
	const [brushWidth, setBrushWidth] = useState(3);
	const [selection, setSelection] = useState<DisplaySelection | null>(null);
	const [eraseCursor, setEraseCursor] = useState<Point | null>(null);
	const [commentDraft, setCommentDraft] = useState<{
		x: number;
		y: number;
		left: number;
		top: number;
		text: string;
	} | null>(null);
	const [zoom, setZoom] = useState(100);
	const [viewOffset, setViewOffset] = useState<Point | null>(null);
	const updateViewOffset = useCallback((next: Point): void => {
		viewOffsetRef.current = next;
		setViewOffset(next);
	}, []);
	const [renderedSize, setRenderedSize] = useState({ width: 1, height: 1 });
	const [stageSize, setStageSize] = useState({ width: 720, height: 480 });
	const focusCommentInput = useCallback((element: HTMLInputElement | null): void => {
		if (element) window.requestAnimationFrame(() => element.focus());
	}, []);

	useEffect(() => {
		const source = new Image();
		source.onload = () => {
			imageRef.current = source;
			setReady(true);
		};
		source.onerror = () => setReady(false);
		source.src = imageSource(image);
		return () => {
			source.onload = null;
			source.onerror = null;
		};
	}, [image]);

	useEffect(() => {
		const original = imageRef.current;
		const canvas = canvasRef.current;
		if (!ready || !original || !canvas) return;
		const rendered = renderEdits(original, edits);
		canvas.width = rendered.width;
		canvas.height = rendered.height;
		canvas.getContext("2d")?.drawImage(rendered, 0, 0);
		setRenderedSize({ width: rendered.width, height: rendered.height });
	}, [edits, ready]);

	useEffect(() => {
		const stage = stageRef.current;
		if (!stage) return;
		const updateSize = (): void => {
			setStageSize({ width: stage.clientWidth, height: stage.clientHeight });
		};
		updateSize();
		const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateSize);
		observer?.observe(stage);
		return () => observer?.disconnect();
	}, []);

	const fitScale = Math.min(
		1,
		Math.max(1, stageSize.width - 32) / Math.max(1, renderedSize.width),
		Math.max(1, stageSize.height - 32) / Math.max(1, renderedSize.height),
	);
	const displayScale = fitScale * (zoom / 100);
	const displayWidth = Math.max(1, renderedSize.width * displayScale);
	const displayHeight = Math.max(1, renderedSize.height * displayScale);

	// Center the fitted image initially and on stage resize while at fit zoom.
	useLayoutEffect(() => {
		if (!ready || !stageRef.current) return;
		const stage = stageRef.current;
		if (viewOffsetRef.current === null || zoomRef.current === 100) {
			updateViewOffset({
				x: (stage.clientWidth - displayWidth) / 2,
				y: (stage.clientHeight - displayHeight) / 2,
			});
		}
	}, [ready, displayHeight, displayWidth, updateViewOffset]);

	const requestZoom = (nextZoom: number, clientX?: number, clientY?: number): void => {
		const clamped = clamp(Math.round(nextZoom), MIN_ZOOM, MAX_ZOOM);
		if (clamped === zoomRef.current) return;
		const stage = stageRef.current;
		if (stage) {
			const stageRect = stage.getBoundingClientRect();
			const viewportX = clientX !== undefined ? clientX - stageRect.left : stage.clientWidth / 2;
			const viewportY = clientY !== undefined ? clientY - stageRect.top : stage.clientHeight / 2;
			const view = viewOffsetRef.current ?? {
				x: (stage.clientWidth - displayWidth) / 2,
				y: (stage.clientHeight - displayHeight) / 2,
			};
			const ratioX = clamp((viewportX - view.x) / Math.max(1, displayWidth), 0, 1);
			const ratioY = clamp((viewportY - view.y) / Math.max(1, displayHeight), 0, 1);
			const nextScale = fitScale * (clamped / 100);
			const nextWidth = Math.max(1, renderedSize.width * nextScale);
			const nextHeight = Math.max(1, renderedSize.height * nextScale);
			// Keep the image point under the cursor fixed in the viewport.
			updateViewOffset({ x: viewportX - ratioX * nextWidth, y: viewportY - ratioY * nextHeight });
		}
		zoomRef.current = clamped;
		setZoom(clamped);
	};
	requestZoomRef.current = requestZoom;

	// Ctrl+滚轮以指针为中心缩放；保留原滚动位置，指针下的内容不跳动。
	useEffect(() => {
		const stage = stageRef.current;
		if (!stage) return;
		const handleWheel = (event: WheelEvent): void => {
			if (!event.ctrlKey || event.deltaY === 0) return;
			event.preventDefault();
			const factor = Math.exp(-event.deltaY * 0.002);
			requestZoomRef.current(zoomRef.current * factor, event.clientX, event.clientY);
		};
		stage.addEventListener("wheel", handleWheel, { passive: false });
		return () => stage.removeEventListener("wheel", handleWheel);
	}, []);

	const beginPan = (event: ReactPointerEvent<HTMLDivElement>): void => {
		const stage = stageRef.current;
		if (!stage) return;
		const selectDrag = event.button === 0 && tool === "select";
		const middleDrag = event.button === 1;
		if (!selectDrag && !middleDrag) return;
		event.preventDefault();
		stage.setPointerCapture(event.pointerId);
		const view = viewOffsetRef.current ?? { x: 0, y: 0 };
		panRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			viewX: view.x,
			viewY: view.y,
		};
		setPanning(true);
	};

	const movePan = (event: ReactPointerEvent<HTMLDivElement>): void => {
		const pan = panRef.current;
		if (!pan || pan.pointerId !== event.pointerId) return;
		updateViewOffset({
			x: pan.viewX + (event.clientX - pan.startX),
			y: pan.viewY + (event.clientY - pan.startY),
		});
	};

	const endPan = (event: ReactPointerEvent<HTMLDivElement>): void => {
		const stage = stageRef.current;
		const pan = panRef.current;
		if (!stage || !pan || pan.pointerId !== event.pointerId) return;
		if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
		panRef.current = null;
		setPanning(false);
	};

	const canvasPoint = (event: ReactPointerEvent<HTMLDivElement>): Point | null => {
		const canvas = canvasRef.current;
		if (!canvas) return null;
		const rect = canvas.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return null;
		return {
			x: clamp((event.clientX - rect.left) * (canvas.width / rect.width), 0, canvas.width),
			y: clamp((event.clientY - rect.top) * (canvas.height / rect.height), 0, canvas.height),
		};
	};

	const displayPoint = (event: ReactPointerEvent<HTMLDivElement>): Point | null => {
		const canvas = canvasRef.current;
		if (!canvas) return null;
		const rect = canvas.getBoundingClientRect();
		return {
			x: clamp(event.clientX - rect.left, 0, rect.width),
			y: clamp(event.clientY - rect.top, 0, rect.height),
		};
	};

	const commitComment = (): void => {
		const draft = commentDraftRef.current;
		commentDraftRef.current = null;
		setCommentDraft(null);
		if (!draft?.text.trim()) return;
		const canvas = canvasRef.current;
		if (!canvas) return;
		const fontSize = commentCanvasFontSize(displayScale);
		setEdits((current) => [
			...current,
			{ type: "text", point: { x: draft.x, y: draft.y }, text: draft.text.trim(), color, fontSize },
		]);
		setRedoEdits([]);
	};

	const chooseTool = (next: EditorTool): void => {
		if (commentDraftRef.current) commitComment();
		if (next !== "erase") setEraseCursor(null);
		if (next !== "crop") {
			cropStartRef.current = null;
			setSelection(null);
		}
		setTool(next);
	};

	const applyCrop = (): void => {
		const canvas = canvasRef.current;
		if (!canvas || !selection || selection.width <= 8 || selection.height <= 8) return;
		const rect = canvas.getBoundingClientRect();
		const scaleX = canvas.width / Math.max(1, rect.width);
		const scaleY = canvas.height / Math.max(1, rect.height);
		setEdits((current) => [
			...current,
			{
				type: "crop",
				rect: {
					x: selection.left * scaleX,
					y: selection.top * scaleY,
					width: selection.width * scaleX,
					height: selection.height * scaleY,
				},
			},
		]);
		setRedoEdits([]);
		setSelection(null);
		setTool("select");
	};

	const cancelCrop = (): void => {
		cropStartRef.current = null;
		setSelection(null);
		setTool("select");
	};

	const beginPointer = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (event.button !== 0 || tool === "select") return;
		if (tool === "comment") {
			const point = canvasPoint(event);
			const display = displayPoint(event);
			if (!point || !display) return;
			const draft = { x: point.x, y: point.y, left: display.x, top: display.y, text: "" };
			commentDraftRef.current = draft;
			setCommentDraft(draft);
			return;
		}
		event.currentTarget.setPointerCapture(event.pointerId);
		if (tool === "crop") {
			const point = displayPoint(event);
			if (!point) return;
			cropStartRef.current = point;
			setSelection({ left: point.x, top: point.y, width: 0, height: 0 });
			return;
		}
		if (tool === "erase") {
			const point = canvasPoint(event);
			const display = displayPoint(event);
			const canvas = canvasRef.current;
			if (!point || !canvas) return;
			const rect = canvas.getBoundingClientRect();
			const width = ERASER_WIDTH_DISPLAY * (canvas.width / Math.max(1, rect.width));
			erasePointsRef.current = [point];
			setEraseCursor(display);
			setEdits((current) => [...current, { type: "erase", points: [point], width }]);
			setRedoEdits([]);
			return;
		}
		const point = canvasPoint(event);
		const canvas = canvasRef.current;
		if (!point || !canvas) return;
		drawingRef.current = [point];
		drawingLastRef.current = point;
		const context = canvas.getContext("2d");
		if (!context) return;
		const rect = canvas.getBoundingClientRect();
		context.strokeStyle = color;
		context.lineWidth = Math.max(1, brushWidth * (canvas.width / Math.max(1, rect.width)));
		context.lineCap = "round";
		context.lineJoin = "round";
		context.beginPath();
		context.moveTo(point.x, point.y);
	};

	const movePointer = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (tool === "erase") {
			setEraseCursor(displayPoint(event));
			if (!erasePointsRef.current) return;
			const point = canvasPoint(event);
			if (point) {
				erasePointsRef.current.push(point);
				setEdits((current) => {
					const last = current.at(-1);
					if (last?.type !== "erase") return current;
					return [...current.slice(0, -1), { ...last, points: [...last.points, point] }];
				});
			}
			return;
		}
		if (tool === "crop" && cropStartRef.current) {
			const point = displayPoint(event);
			if (!point) return;
			const start = cropStartRef.current;
			setSelection({
				left: Math.min(start.x, point.x),
				top: Math.min(start.y, point.y),
				width: Math.abs(point.x - start.x),
				height: Math.abs(point.y - start.y),
			});
			return;
		}
		if (tool !== "draw" || !drawingRef.current) return;
		const point = canvasPoint(event);
		const canvas = canvasRef.current;
		const previous = drawingLastRef.current;
		if (!point || !canvas || !previous) return;
		const context = canvas.getContext("2d");
		if (!context) return;
		context.lineTo(point.x, point.y);
		context.stroke();
		drawingRef.current.push(point);
		drawingLastRef.current = point;
	};

	const endPointer = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}
		if (tool === "crop") {
			const start = cropStartRef.current;
			const point = displayPoint(event);
			if (start && point) {
				const nextSelection = {
					left: Math.min(start.x, point.x),
					top: Math.min(start.y, point.y),
					width: Math.abs(point.x - start.x),
					height: Math.abs(point.y - start.y),
				};
				setSelection(nextSelection.width > 8 && nextSelection.height > 8 ? nextSelection : null);
			}
			cropStartRef.current = null;
			return;
		}
		const points = drawingRef.current;
		drawingRef.current = null;
		drawingLastRef.current = null;
		if (tool === "draw" && points && points.length > 0) {
			const canvas = canvasRef.current;
			const rect = canvas?.getBoundingClientRect();
			const width = canvas && rect ? brushWidth * (canvas.width / Math.max(1, rect.width)) : brushWidth;
			setEdits((current) => [...current, { type: "draw", points, color, width }]);
			setRedoEdits([]);
		}
		erasePointsRef.current = null;
		setEraseCursor(null);
	};

	const undo = (): void => {
		const last = edits.at(-1);
		if (!last) return;
		setEdits(edits.slice(0, -1));
		setRedoEdits([...redoEdits, last]);
	};

	const redo = (): void => {
		const next = redoEdits.at(-1);
		if (!next) return;
		setRedoEdits(redoEdits.slice(0, -1));
		setEdits([...edits, next]);
	};

	const save = (): void => {
		const canvas = canvasRef.current;
		if (!ready || !canvas || !imageRef.current) return;
		if (edits.length === 0) {
			onSave(image);
			return;
		}
		const data = canvas.toDataURL("image/png").split(",", 2)[1] ?? "";
		onSave({
			...image,
			id: image.id,
			name: `${image.name.replace(/\.[^.]+$/, "")}-edited.png`,
			mimeType: "image/png",
			data,
		});
	};

	return (
		<ModalShell
			ariaLabel={`编辑 ${image.name}`}
			onClose={onClose}
			width="xl"
			className="image-editor-modal"
			showCloseButton={false}
			backdropDismiss={false}
		>
			<header className="image-editor-topbar">
				<div className="image-editor-identity">
					<span className="image-editor-identity-icon" aria-hidden="true">
						<ImageIcon size={16} />
					</span>
					<div className="image-editor-identity-copy">
						<strong title={image.name}>{image.name}</strong>
						<span>图片仅在本地处理</span>
					</div>
				</div>
				<div className="image-editor-top-actions">
					<div className="image-editor-zoom-controls">
						<button
							type="button"
							className="image-editor-top-button image-editor-icon-button"
							aria-label="缩小图片"
							title="缩小图片"
							disabled={zoom <= MIN_ZOOM}
							onClick={() => requestZoom(zoom - ZOOM_STEP)}
						>
							<ZoomOut size={15} />
						</button>
						<output aria-live="polite">{zoom}%</output>
						<button
							type="button"
							className="image-editor-top-button image-editor-icon-button"
							aria-label="放大图片"
							title="放大图片"
							disabled={zoom >= MAX_ZOOM}
							onClick={() => requestZoom(zoom + ZOOM_STEP)}
						>
							<ZoomIn size={15} />
						</button>
					</div>
					<button
						type="button"
						className="image-editor-top-button"
						aria-label="适应窗口"
						title="适应窗口"
						onClick={() => requestZoom(100)}
					>
						<Maximize2 size={14} /> 适应
					</button>
					<span className="image-editor-top-divider" aria-hidden="true" />
					<button type="button" className="image-editor-top-button" onClick={onClose}>
						<X size={15} /> 取消
					</button>
				</div>
			</header>
			<div className="image-editor-workspace">
				<section
					className="image-editor-stage"
					ref={stageRef}
					tabIndex={-1}
					data-autofocus
					data-panning={panning ? "true" : undefined}
					aria-label="图片编辑区"
					onPointerDown={beginPan}
					onPointerMove={movePan}
					onPointerUp={endPan}
					onPointerCancel={endPan}
				>
					<div
						className={`image-editor-canvas-wrap tool-${tool}`}
						style={{
							width: `${displayWidth}px`,
							height: `${displayHeight}px`,
							left: `${viewOffset?.x ?? 0}px`,
							top: `${viewOffset?.y ?? 0}px`,
						}}
						onPointerDown={beginPointer}
						onPointerMove={movePointer}
						onPointerUp={endPointer}
						onPointerCancel={endPointer}
						onPointerLeave={() => {
							if (!erasePointsRef.current) setEraseCursor(null);
						}}
					>
						<canvas ref={canvasRef} className="image-editor-canvas" />
						{eraseCursor ? (
							<span
								className="image-editor-eraser-cursor"
								style={{ left: eraseCursor.x, top: eraseCursor.y }}
								aria-hidden="true"
							/>
						) : null}
						{commentDraft ? (
							<input
								className="image-editor-comment-input"
								ref={focusCommentInput}
								value={commentDraft.text}
								placeholder="输入评论，Enter 添加"
								aria-label="添加图片评论"
								style={{ left: commentDraft.left, top: commentDraft.top, color }}
								onPointerDown={(event) => event.stopPropagation()}
								onChange={(event) => {
									const text = event.currentTarget.value;
									setCommentDraft((current) => {
										if (!current) return current;
										const next = { ...current, text };
										commentDraftRef.current = next;
										return next;
									});
								}}
								onKeyDown={(event) => {
									if (event.key === "Enter") {
										event.preventDefault();
										event.stopPropagation();
										commitComment();
									} else if (event.key === "Escape") {
										event.preventDefault();
										event.stopPropagation();
										commentDraftRef.current = null;
										setCommentDraft(null);
									}
								}}
							/>
						) : null}
						{selection ? (
							<span
								className="image-editor-crop-selection"
								style={{
									left: `${selection.left}px`,
									top: `${selection.top}px`,
									width: `${selection.width}px`,
									height: `${selection.height}px`,
								}}
								aria-hidden="true"
							/>
						) : null}
					</div>
				</section>
				{tool === "crop" && selection && selection.width > 8 && selection.height > 8 ? (
					<fieldset className="image-editor-crop-actions" aria-label="裁剪操作">
						<button type="button" onClick={cancelCrop}>
							取消裁剪
						</button>
						<button type="button" className="primary-button" onClick={applyCrop}>
							应用裁剪
						</button>
					</fieldset>
				) : null}
				<div className="image-editor-floating-toolbar" role="toolbar" aria-label="图片编辑工具">
					<div className="image-editor-tool-cluster">
						<button
							type="button"
							className={tool === "select" ? "is-active" : ""}
							aria-pressed={tool === "select"}
							onClick={() => chooseTool("select")}
						>
							<Hand size={15} /> 移动
						</button>
						<button
							type="button"
							className={tool === "draw" ? "is-active" : ""}
							aria-pressed={tool === "draw"}
							onClick={() => chooseTool(tool === "draw" ? "select" : "draw")}
						>
							<Pencil size={15} /> 标注
						</button>
						<button
							type="button"
							className={tool === "erase" ? "is-active" : ""}
							aria-pressed={tool === "erase"}
							onClick={() => chooseTool(tool === "erase" ? "select" : "erase")}
						>
							<Eraser size={15} /> 擦除
						</button>
						<button
							type="button"
							className={tool === "crop" ? "is-active" : ""}
							aria-pressed={tool === "crop"}
							onClick={() => chooseTool(tool === "crop" ? "select" : "crop")}
						>
							<Crop size={15} /> 裁剪
						</button>
						<button
							type="button"
							className={tool === "comment" ? "is-active" : ""}
							aria-pressed={tool === "comment"}
							onClick={() => chooseTool(tool === "comment" ? "select" : "comment")}
						>
							<MessageSquarePlus size={15} /> 添加评论
						</button>
						<button
							type="button"
							onClick={() => {
								setEdits((current) => [...current, { type: "rotate", direction: "left" }]);
								setRedoEdits([]);
							}}
						>
							<RotateCcw size={15} /> 左转
						</button>
						<button
							type="button"
							onClick={() => {
								setEdits((current) => [...current, { type: "rotate", direction: "right" }]);
								setRedoEdits([]);
							}}
						>
							<RotateCw size={15} /> 右转
						</button>
					</div>
					<span className="image-editor-toolbar-divider" aria-hidden="true" />
					<div className="image-editor-tool-cluster">
						<fieldset className="image-editor-colors" aria-label="标注颜色">
							{ANNOTATION_COLORS.map((value) => (
								<button
									key={value}
									type="button"
									className={color === value ? "is-selected" : ""}
									style={{ "--editor-color": value } as CSSProperties}
									aria-label={`标注颜色 ${value}`}
									aria-pressed={color === value}
									onClick={() => {
										setColor(value);
										chooseTool("draw");
									}}
								/>
							))}
						</fieldset>
						<label className="image-editor-brush">
							<span>笔宽</span>
							<input
								type="range"
								min="1"
								max="10"
								value={brushWidth}
								onChange={(event) => setBrushWidth(Number(event.currentTarget.value))}
							/>
						</label>
					</div>
					<span className="image-editor-toolbar-divider" aria-hidden="true" />
					<div className="image-editor-tool-cluster">
						<button type="button" disabled={edits.length === 0} onClick={undo}>
							<Undo2 size={15} /> 撤销
						</button>
						<button type="button" disabled={redoEdits.length === 0} onClick={redo}>
							<Redo2 size={15} /> 重做
						</button>
						<button
							type="button"
							disabled={edits.length === 0}
							onClick={() => {
								setEdits([]);
								setRedoEdits([]);
								chooseTool("select");
							}}
						>
							<Trash2 size={15} /> 重置
						</button>
					</div>
					<span className="image-editor-toolbar-divider" aria-hidden="true" />
					<button
						type="button"
						className="image-editor-floating-save"
						aria-label="保存图片"
						disabled={!ready}
						onClick={save}
					>
						<Check size={15} /> 保存
					</button>
				</div>
			</div>
		</ModalShell>
	);
}

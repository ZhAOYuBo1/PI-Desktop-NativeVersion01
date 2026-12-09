import { type ComponentProps, type RefObject, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { splitComposerLinkSegments } from "./composer-link-tokens.ts";

interface ComposerTextareaProps extends Omit<ComponentProps<"textarea">, "value" | "defaultValue" | "ref"> {
	inputRef: RefObject<HTMLTextAreaElement | null>;
	value: string;
}

function fitTextareaHeight(input: HTMLTextAreaElement, hasValue: boolean): void {
	if (!hasValue) {
		input.style.height = "";
		input.style.overflowY = "hidden";
		return;
	}
	const maxHeight = 240;
	input.style.height = "auto";
	const fullHeight = input.scrollHeight;
	input.style.height = `${Math.min(fullHeight, maxHeight)}px`;
	input.style.overflowY = fullHeight > maxHeight ? "auto" : "hidden";
}

/**
 * A textarea remains the source of truth for editing, IME and selection.
 * The echo is visual only; it makes supported URLs readable before send.
 */
export function ComposerTextarea({ inputRef, value, className, onScroll, ...props }: ComposerTextareaProps) {
	const echoRef = useRef<HTMLDivElement>(null);
	const segments = useMemo(() => splitComposerLinkSegments(value), [value]);

	const syncScroll = (): void => {
		const input = inputRef.current;
		const echo = echoRef.current;
		if (!input || !echo) return;
		echo.scrollTop = input.scrollTop;
		echo.scrollLeft = input.scrollLeft;
	};

	useLayoutEffect(() => {
		const input = inputRef.current;
		const echo = echoRef.current;
		if (!input || !echo) return;
		echo.scrollTop = value ? input.scrollTop : 0;
		echo.scrollLeft = value ? input.scrollLeft : 0;
	}, [inputRef, value]);

	// The textarea grows with its content. Measuring here (keyed on value) rather
	// than in the parent keeps the height correct when a draft is restored after
	// a session/agent switch: the parent effect only re-ran on agent/draft-map
	// changes and could measure while the restored value was not yet laid out.
	useLayoutEffect(() => {
		const input = inputRef.current;
		if (input) fitTextareaHeight(input, Boolean(value));
	}, [inputRef, value]);

	// Re-measure when the shell width changes (panel resize, becoming visible
	// after a switch) because wrapping - and therefore height - depends on it.
	useEffect(() => {
		const input = inputRef.current;
		const shell = input?.closest(".composer-textarea-shell");
		if (!input || !shell || typeof ResizeObserver === "undefined") return;
		const measure = (): void => fitTextareaHeight(input, Boolean(value));
		let lastWidth = -1;
		const observer = new ResizeObserver((entries) => {
			const width = entries[0]?.contentRect.width ?? -1;
			if (width === lastWidth) return;
			lastWidth = width;
			measure();
			window.requestAnimationFrame(measure);
		});
		observer.observe(shell);
		return () => observer.disconnect();
	}, [inputRef, value]);

	return (
		<div className="composer-textarea-shell">
			<div ref={echoRef} className="composer-textarea-echo" aria-hidden="true">
				{segments.map((segment, index) =>
					segment.link ? (
						<span className="composer-detected-link" key={`${index}-${segment.text}`}>
							{segment.text}
						</span>
					) : (
						<span key={`${index}-${segment.text}`}>{segment.text}</span>
					),
				)}
			</div>
			<textarea
				{...props}
				ref={inputRef}
				className={className ? `composer-textarea ${className}` : "composer-textarea"}
				value={value}
				onScroll={(event) => {
					syncScroll();
					onScroll?.(event);
				}}
			/>
		</div>
	);
}

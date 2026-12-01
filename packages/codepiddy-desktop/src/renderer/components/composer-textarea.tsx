import { type ComponentProps, type RefObject, useLayoutEffect, useMemo, useRef } from "react";
import { splitComposerLinkSegments } from "./composer-link-tokens.ts";

interface ComposerTextareaProps extends Omit<ComponentProps<"textarea">, "value" | "defaultValue" | "ref"> {
	inputRef: RefObject<HTMLTextAreaElement | null>;
	value: string;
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

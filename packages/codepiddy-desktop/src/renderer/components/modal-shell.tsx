import { type ReactNode, useEffect, useRef } from "react";
import { AppIcon } from "./app-icon.tsx";

const FOCUSABLE_SELECTOR = [
	"button:not([disabled])",
	"input:not([disabled])",
	"select:not([disabled])",
	"textarea:not([disabled])",
	"a[href]",
	'[tabindex]:not([tabindex="-1"])',
].join(",");
const openModalStack: symbol[] = [];

export function ModalCloseButton({
	onClose,
	disabled = false,
	label = "关闭",
}: {
	onClose(): void;
	disabled?: boolean;
	label?: string;
}) {
	return (
		<button
			className="modal-close-button work-panel-icon-button"
			type="button"
			aria-label={label}
			title={label}
			disabled={disabled}
			onClick={onClose}
		>
			<AppIcon name="close" size={14} />
		</button>
	);
}

export function ModalShell({
	title,
	description,
	children,
	footer,
	onClose,
	className = "",
	width = "md",
	ariaLabel,
	closeDisabled = false,
	backdropDismiss = true,
	showCloseButton = true,
}: {
	title?: ReactNode;
	description?: ReactNode;
	children?: ReactNode;
	footer?: ReactNode;
	onClose(): void;
	className?: string;
	width?: "sm" | "md" | "lg" | "xl";
	ariaLabel?: string;
	closeDisabled?: boolean;
	backdropDismiss?: boolean;
	showCloseButton?: boolean;
}) {
	const modalId = useRef(Symbol("modal"));
	const dialogRef = useRef<HTMLElement | null>(null);
	const closeRef = useRef(onClose);
	const closeDisabledRef = useRef(closeDisabled);
	closeRef.current = onClose;
	closeDisabledRef.current = closeDisabled;

	useEffect(() => {
		const id = modalId.current;
		const dialog = dialogRef.current;
		const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		openModalStack.push(id);
		const frame = window.requestAnimationFrame(() => {
			if (openModalStack.at(-1) !== id || !dialog) return;
			const preferred =
				dialog.querySelector<HTMLElement>("[data-autofocus]") ??
				dialog.querySelector<HTMLElement>("input, select, textarea");
			const first = preferred ?? dialog.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
			(first ?? dialog).focus();
		});

		const handleKeyDown = (event: KeyboardEvent): void => {
			if (openModalStack.at(-1) !== id || !dialog) return;
			if (event.key === "Escape") {
				if (closeDisabledRef.current) return;
				event.preventDefault();
				event.stopImmediatePropagation();
				closeRef.current();
				return;
			}
			if (event.key !== "Tab") return;
			const focusable = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
				(element) => element.getClientRects().length > 0,
			);
			if (focusable.length === 0) {
				event.preventDefault();
				dialog.focus();
				return;
			}
			const first = focusable[0];
			const last = focusable.at(-1);
			if (!first || !last) return;
			if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		};

		document.addEventListener("keydown", handleKeyDown, true);
		return () => {
			window.cancelAnimationFrame(frame);
			document.removeEventListener("keydown", handleKeyDown, true);
			const index = openModalStack.lastIndexOf(id);
			if (index >= 0) openModalStack.splice(index, 1);
			if (previousFocus?.isConnected) previousFocus.focus();
		};
	}, []);

	return (
		<div className="modal-backdrop" role="presentation">
			{backdropDismiss ? (
				<button
					className="modal-backdrop-dismiss"
					type="button"
					aria-label="关闭浮层"
					disabled={closeDisabled}
					onClick={() => {
						if (!closeDisabled) onClose();
					}}
				/>
			) : null}
			<section
				ref={dialogRef}
				className={`modal modal-shell modal-shell-${width} ${className}`.trim()}
				role="dialog"
				aria-modal="true"
				aria-label={ariaLabel ?? (typeof title === "string" ? title : "对话框")}
				tabIndex={-1}
			>
				{title || description || showCloseButton ? (
					<header className="modal-shell-heading">
						<div>
							{title ? <h2>{title}</h2> : null}
							{description ? <p>{description}</p> : null}
						</div>
						{showCloseButton ? (
							<ModalCloseButton label="关闭" disabled={closeDisabled} onClose={onClose} />
						) : null}
					</header>
				) : null}
				<div className="modal-shell-body">{children}</div>
				{footer ? <footer className="modal-shell-footer modal-actions">{footer}</footer> : null}
			</section>
		</div>
	);
}

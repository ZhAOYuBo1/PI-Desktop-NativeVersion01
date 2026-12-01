import type { AgentCommandOption } from "@codepiddy/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isExecutableSlashInvocation, shouldExecuteCommandOnSelect } from "./slash-command-utils.ts";

interface MenuItem {
	value: string;
	label: string;
	description: string;
	source: string;
	executeOnSelect: boolean;
}

export function SlashCommandMenu({
	query,
	commands,
	loading = false,
	onSelect,
	onExecute,
}: {
	query: string;
	commands: AgentCommandOption[];
	loading?: boolean;
	onSelect(command: string): void;
	onExecute(command: string): void;
}) {
	const [selectedIndex, setSelectedIndex] = useState(0);
	const [dismissedQuery, setDismissedQuery] = useState<string | null>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const keyboardScrollRef = useRef(false);
	const items = useMemo<MenuItem[]>(() => {
		if (!query.startsWith("/")) return [];
		if (query.includes(" ")) return [];
		const normalized = query.slice(1).toLowerCase();
		return commands
			.filter((item) => `${item.name} ${item.description} ${item.source}`.toLowerCase().includes(normalized))
			.map((item) => ({
				value: `${item.command} `,
				label: `${item.command}${item.argumentHint ? ` ${item.argumentHint}` : ""}`,
				description: item.description || "Pi command",
				source: item.source,
				executeOnSelect: shouldExecuteCommandOnSelect(item),
			}));
	}, [commands, query]);
	const invocationIsExecutable = useMemo(() => isExecutableSlashInvocation(query, commands), [commands, query]);

	const visible = items.length > 0 && dismissedQuery !== query;

	useEffect(() => {
		setSelectedIndex(0);
		keyboardScrollRef.current = false;
		listRef.current?.scrollTo({ top: 0 });
		if (dismissedQuery !== query) setDismissedQuery(null);
	}, [query, dismissedQuery]);

	useEffect(() => {
		if (!visible || !keyboardScrollRef.current) return;
		listRef.current
			?.querySelector<HTMLElement>(`[data-command-index="${selectedIndex}"]`)
			?.scrollIntoView({ block: "nearest" });
	}, [selectedIndex, visible]);

	const selectItem = useCallback(
		(item: MenuItem): void => {
			setDismissedQuery(item.value);
			if (item.executeOnSelect) onExecute(item.value.trim());
			else onSelect(item.value);
		},
		[onExecute, onSelect],
	);

	useEffect(() => {
		if (!visible) return;
		const handleKeyDown = (event: KeyboardEvent): void => {
			if (event.key === "ArrowDown") {
				event.preventDefault();
				keyboardScrollRef.current = true;
				setSelectedIndex((current) => (current + 1) % items.length);
			} else if (event.key === "ArrowUp") {
				event.preventDefault();
				keyboardScrollRef.current = true;
				setSelectedIndex((current) => (current - 1 + items.length) % items.length);
			} else if (event.key === "Enter") {
				if (invocationIsExecutable) return;
				event.preventDefault();
				const selected = items[selectedIndex];
				if (selected) selectItem(selected);
			} else if (event.key === "Escape") {
				event.preventDefault();
				setDismissedQuery(query);
			}
		};
		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [invocationIsExecutable, items, query, selectItem, selectedIndex, visible]);

	if (!visible) {
		if (query.trim() === "/" && commands.length === 0 && loading) {
			return (
				<output className="slash-menu slash-menu-loading" aria-live="polite">
					正在从 Pi 加载命令…
				</output>
			);
		}
		return null;
	}
	return (
		<div
			className="slash-menu"
			ref={listRef}
			role="listbox"
			aria-label="Pi 斜杠命令"
			onWheel={() => {
				keyboardScrollRef.current = false;
			}}
		>
			{items.map((item, index) => (
				<button
					type="button"
					className={index === selectedIndex ? "selected" : ""}
					key={`${item.value}:${index}`}
					onMouseEnter={() => {
						keyboardScrollRef.current = false;
						setSelectedIndex(index);
					}}
					data-command-index={index}
					onClick={() => selectItem(item)}
					role="option"
					aria-selected={index === selectedIndex}
				>
					<strong>{item.label}</strong>
					<span className="slash-command-description">
						<span>{item.description}</span>
						<em>{item.source}</em>
					</span>
				</button>
			))}
		</div>
	);
}

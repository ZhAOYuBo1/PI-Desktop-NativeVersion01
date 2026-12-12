import {
	type ComponentProps,
	createContext,
	isValidElement,
	memo,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import ReactMarkdown, { type Components, type Options } from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { highlightCode } from "../file-syntax.ts";
import { normalizeBareLinksForMarkdown } from "./composer-link-tokens.ts";
import { looksLikeFilePath } from "./file-path.ts";
import { normalizeMessageLatex } from "./latex-normalization.ts";
import { MermaidBlock } from "./mermaid-block.tsx";
import { readTranscriptDisclosure, writeTranscriptDisclosure } from "./transcript-view-state.ts";

// 消息正文的 markdown 渲染。参考项目用 react-markdown 这一套（GFM + 数学 +
// 原始 HTML 经 sanitize 后渲染），这里沿用它的插件组合，但代码块外观保留我们
// 自己的「换行 / 复制 / 折叠 / 展开全部」工具条，高亮继续用仓库已有的 highlight.js。

const COLLAPSE_LINE_THRESHOLD = 24;
const COLLAPSE_LENGTH_THRESHOLD = 3000;

// 消息正文里的文件 chip 需要打开右侧工作区文件视图。回调由 App 注入，缺省时
// 行内代码保持普通样式（文件预览里的 markdown 就不带这个行为）。
interface MessageFileActions {
	onOpenFile(path: string): void;
	onResolveFile?(path: string): Promise<boolean>;
}

const MessageFileOpenContext = createContext<MessageFileActions | null>(null);

interface MessageViewState {
	sessionId: string;
	disclosureScope: string;
}

const MessageViewStateContext = createContext<MessageViewState | null>(null);

function codeBlockDisclosureKey(scope: string, value: string, language: string | undefined): string {
	let hash = 2166136261;
	const source = `${language ?? ""}\u0000${value}`;
	for (let index = 0; index < source.length; index += 1) {
		hash ^= source.charCodeAt(index);
		hash = Math.imul(hash, 16777619);
	}
	return `${scope}:code:${(hash >>> 0).toString(36)}`;
}

function openExternalLink(url: string): void {
	// 浏览器（?demo=1 的验证环境）里没有 preload 桥，退回 window.open。
	if (!window.codepiddy) {
		window.open(url, "_blank", "noopener,noreferrer");
		return;
	}
	void window.codepiddy.openExternalUrl(url).catch(() => {});
}

function MessageCodeBlock({ value, language }: { value: string; language?: string }) {
	const viewState = useContext(MessageViewStateContext);
	const disclosureKey = viewState ? codeBlockDisclosureKey(viewState.disclosureScope, value, language) : null;
	const defaultCollapsed =
		value.length > COLLAPSE_LENGTH_THRESHOLD || value.split("\n").length > COLLAPSE_LINE_THRESHOLD;
	const [copied, setCopied] = useState(false);
	const [collapsed, setCollapsed] = useState(() => {
		const stored =
			viewState && disclosureKey
				? readTranscriptDisclosure(viewState.sessionId, `${disclosureKey}:collapsed`)
				: null;
		return stored ?? defaultCollapsed;
	});
	const [wrapped, setWrapped] = useState(() => {
		const stored =
			viewState && disclosureKey ? readTranscriptDisclosure(viewState.sessionId, `${disclosureKey}:wrapped`) : null;
		return stored ?? true;
	});
	useEffect(() => {
		if (!viewState || !disclosureKey) return;
		setCollapsed(readTranscriptDisclosure(viewState.sessionId, `${disclosureKey}:collapsed`) ?? defaultCollapsed);
		setWrapped(readTranscriptDisclosure(viewState.sessionId, `${disclosureKey}:wrapped`) ?? true);
	}, [defaultCollapsed, disclosureKey, viewState]);
	const code = value.replace(/\n$/, "");
	const highlighted = useMemo(() => highlightCode(code, language), [code, language]);
	const codeClassName = language ? `language-${language}` : undefined;
	async function copyCode(): Promise<void> {
		try {
			await navigator.clipboard.writeText(code);
			setCopied(true);
			setTimeout(() => setCopied(false), 1400);
		} catch {}
	}
	return (
		<div className={`message-code-block ${collapsed ? "collapsed" : ""} ${wrapped ? "wrapped" : ""}`}>
			<div className="message-code-toolbar">
				<span className="message-code-lang">{language || "code"}</span>
				<div className="message-code-actions">
					<button
						type="button"
						className={wrapped ? "is-active" : ""}
						aria-pressed={wrapped}
						onClick={() => {
							const next = !wrapped;
							if (viewState && disclosureKey) {
								writeTranscriptDisclosure(viewState.sessionId, `${disclosureKey}:wrapped`, next);
							}
							setWrapped(next);
						}}
					>
						换行
					</button>
					<button type="button" className={copied ? "is-active" : ""} onClick={() => void copyCode()}>
						{copied ? "已复制" : "复制"}
					</button>
					<button
						type="button"
						aria-expanded={!collapsed}
						onClick={() => {
							const next = !collapsed;
							if (viewState && disclosureKey) {
								writeTranscriptDisclosure(viewState.sessionId, `${disclosureKey}:collapsed`, next);
							}
							setCollapsed(next);
						}}
					>
						{collapsed ? "展开" : "折叠"}
					</button>
				</div>
			</div>
			<pre>
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: highlight.js escapes source text before emitting token markup */}
				<code className={codeClassName} dangerouslySetInnerHTML={{ __html: highlighted }} />
			</pre>
			{collapsed ? (
				<button
					type="button"
					className="message-code-expand"
					onClick={() => {
						if (viewState && disclosureKey) {
							writeTranscriptDisclosure(viewState.sessionId, `${disclosureKey}:collapsed`, false);
						}
						setCollapsed(false);
					}}
				>
					展开全部代码
				</button>
			) : null}
		</div>
	);
}

// react-markdown 把围栏代码渲染成 <pre><code class="language-x">…</code></pre>，
// 这里从 <pre> 的子元素把源码和语言取回来交给自定义代码块。
function extractFencedCode(children: ReactNode): { code: string; lang: string } | null {
	const element = Array.isArray(children) ? children.find((child) => isValidElement(child)) : children;
	if (!isValidElement(element)) return null;
	const props = element.props as { className?: unknown; children?: unknown };
	const className = typeof props.className === "string" ? props.className : "";
	const lang = /language-(\S+)/.exec(className)?.[1] ?? "";
	const raw = props.children;
	const code =
		typeof raw === "string"
			? raw
			: Array.isArray(raw) && raw.every((part) => typeof part === "string")
				? raw.join("")
				: null;
	if (code === null) return null;
	return { code: code.replace(/\n$/, ""), lang };
}

function PreBlock({ node: _node, children, ...rest }: ComponentProps<"pre"> & { node?: unknown }) {
	const info = extractFencedCode(children);
	if (!info) return <pre {...rest}>{children}</pre>;
	if (info.lang.toLowerCase() === "mermaid") return <MermaidBlock code={info.code} />;
	return <MessageCodeBlock value={info.code} language={info.lang || undefined} />;
}

// 行内代码（围栏代码被 PreBlock 截走）。类名在 sanitize 之后由组件补上，不会被清洗。
function InlineCode({ node: _node, className, children, ...rest }: ComponentProps<"code"> & { node?: unknown }) {
	const fileActions = useContext(MessageFileOpenContext);
	const text = typeof children === "string" ? children : null;
	const pathLike = Boolean(!className && fileActions && text && looksLikeFilePath(text));
	const candidate = pathLike;
	const [openable, setOpenable] = useState<boolean | null>(null);
	useEffect(() => {
		if (!candidate || !text || !fileActions) {
			setOpenable(null);
			return;
		}
		if (!fileActions.onResolveFile) {
			setOpenable(true);
			return;
		}
		let cancelled = false;
		setOpenable(null);
		void fileActions
			.onResolveFile(text)
			.then((exists) => {
				if (!cancelled) setOpenable(exists);
			})
			.catch(() => {
				if (!cancelled) setOpenable(false);
			});
		return () => {
			cancelled = true;
		};
	}, [candidate, fileActions, text]);
	if (candidate && text && fileActions && openable === true) {
		return (
			<button
				type="button"
				className="message-file-chip"
				title={`打开 ${text}`}
				onClick={() => fileActions.onOpenFile(text)}
			>
				<code className="inline-code inline-path-code">{text}</code>
			</button>
		);
	}
	return (
		<code
			className={["inline-code", pathLike ? "inline-path-code" : "", className ? className : ""]
				.filter(Boolean)
				.join(" ")}
			{...rest}
		>
			{children}
		</code>
	);
}

function fileUrlToPath(value: string): string {
	try {
		const parsed = new URL(value);
		const pathname = decodeURIComponent(parsed.pathname);
		return /^\/[A-Za-z]:\//.test(pathname) ? pathname.slice(1) : pathname;
	} catch {
		return value.replace(/^file:\/\//i, "");
	}
}

/**
 * 消息里的链接一律拦截默认跳转，避免整个渲染进程被导航走。
 * 工作区相对/绝对文件路径当文件打开（和行内代码 chip 一样进右侧文件视图）：
 * 以前相对路径直接挂在 <a href> 上会相对 app.asar 里的 index.html 解析，
 * 点了要么没反应要么打开不存在的路径。其余 http(s)/mailto 交给系统浏览器。
 */
function Anchor({ node: _node, href, children, ...rest }: ComponentProps<"a"> & { node?: unknown }) {
	const fileActions = useContext(MessageFileOpenContext);
	const url = typeof href === "string" ? href : "";
	let decoded = url;
	try {
		decoded = decodeURIComponent(url);
	} catch {}
	const isFileUrl = /^file:/i.test(decoded);
	const rawPath = (isFileUrl ? fileUrlToPath(decoded) : (decoded.split("#")[0] ?? "")).replace(/^\.\//, "");
	const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(rawPath) && !/^[A-Za-z]:[\\/]/.test(rawPath);
	const isWorkspaceFile = Boolean(
		fileActions && rawPath && !rawPath.includes("?") && !hasScheme && (isFileUrl || looksLikeFilePath(rawPath)),
	);
	return (
		<a
			{...rest}
			href={isWorkspaceFile ? "#" : url}
			target="_blank"
			rel="noopener noreferrer"
			title={isWorkspaceFile ? rawPath.replaceAll("\\", "/") : undefined}
			onClick={(event) => {
				event.preventDefault();
				if (isWorkspaceFile && fileActions) {
					fileActions.onOpenFile(rawPath);
				} else if (/^(https?:|mailto:)/i.test(url)) {
					openExternalLink(url);
				}
			}}
		>
			{children}
		</a>
	);
}

// GFM 表格：保留 .message-table-scroll / .message-table 外观，对齐交给 react-markdown
// 写入的行内 text-align。
function Table({ node: _node, children, ...rest }: ComponentProps<"table"> & { node?: unknown }) {
	return (
		<div className="message-table-scroll">
			<table className="message-table" {...rest}>
				{children}
			</table>
		</div>
	);
}

const markdownComponents: Components = {
	pre: PreBlock,
	code: InlineCode,
	a: Anchor,
	table: Table,
};

const remarkPlugins = [remarkGfm, remarkMath] as Options["remarkPlugins"];

// 默认 schema 会丢掉 remark-math 的 math-inline / math-display 类名，导致
// rehype-katex 无法把公式升级成展示级排版；这里补上这两个类。
const sanitizeSchema = {
	...defaultSchema,
	attributes: {
		...defaultSchema.attributes,
		code: [["className", /^language-./, "math-inline", "math-display"]],
	},
};

const rehypePlugins = [rehypeRaw, [rehypeSanitize, sanitizeSchema], rehypeKatex] as Options["rehypePlugins"];

export const MessageContent = memo(function MessageContent({
	text,
	onOpenFile,
	onResolveFile,
	sessionId,
	disclosureScope,
}: {
	text: string;
	onOpenFile?: (path: string) => void;
	onResolveFile?: (path: string) => Promise<boolean>;
	sessionId?: string;
	disclosureScope?: string;
}) {
	const normalizedText = useMemo(() => normalizeBareLinksForMarkdown(normalizeMessageLatex(text)), [text]);
	const fileActions = useMemo(
		() => (onOpenFile ? { onOpenFile, ...(onResolveFile ? { onResolveFile } : {}) } : null),
		[onOpenFile, onResolveFile],
	);
	const viewState = useMemo(
		() => (sessionId && disclosureScope ? { sessionId, disclosureScope } : null),
		[disclosureScope, sessionId],
	);
	return (
		<MessageViewStateContext.Provider value={viewState}>
			<MessageFileOpenContext.Provider value={fileActions}>
				<div className="message-rich-text">
					<ReactMarkdown
						remarkPlugins={remarkPlugins}
						rehypePlugins={rehypePlugins}
						components={markdownComponents}
					>
						{normalizedText}
					</ReactMarkdown>
				</div>
			</MessageFileOpenContext.Provider>
		</MessageViewStateContext.Provider>
	);
});

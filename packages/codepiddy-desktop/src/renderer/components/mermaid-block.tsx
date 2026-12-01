import DOMPurify from "dompurify";
import { Check, Code2, Copy, Workflow } from "lucide-react";
import mermaid from "mermaid";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { StateBlock } from "./state-block.tsx";

const MAX_MERMAID_SOURCE_LENGTH = 20_000;
const MAX_MERMAID_EDGES = 500;
const RENDER_DEBOUNCE_MS = 140;

let renderQueue: Promise<void> = Promise.resolve();

function enqueueRender<T>(render: () => Promise<T>): Promise<T> {
	const result = renderQueue.then(render, render);
	renderQueue = result.then(
		() => undefined,
		() => undefined,
	);
	return result;
}

async function renderMermaidSvg(id: string, source: string): Promise<string> {
	if (source.length > MAX_MERMAID_SOURCE_LENGTH) throw new Error("Mermaid 源码过长");
	return enqueueRender(async () => {
		mermaid.initialize({
			startOnLoad: false,
			securityLevel: "strict",
			secure: [
				"secure",
				"securityLevel",
				"startOnLoad",
				"maxTextSize",
				"maxEdges",
				"htmlLabels",
				"theme",
				"themeVariables",
				"themeCSS",
				"fontFamily",
				"suppressErrorRendering",
			],
			suppressErrorRendering: true,
			maxTextSize: MAX_MERMAID_SOURCE_LENGTH,
			maxEdges: MAX_MERMAID_EDGES,
			htmlLabels: false,
			theme: "neutral",
			fontFamily: "inherit",
			deterministicIds: true,
			deterministicIDSeed: id,
			logLevel: "fatal",
		});
		const { svg } = await mermaid.render(id, source);
		const sanitized = DOMPurify.sanitize(svg, {
			USE_PROFILES: { svg: true, svgFilters: true },
			FORBID_TAGS: ["a", "audio", "embed", "foreignObject", "iframe", "image", "object", "script", "video"],
			FORBID_ATTR: ["href", "target", "xlink:href"],
			ALLOW_DATA_ATTR: false,
		});
		const output = String(sanitized).trim();
		if (!/^<svg(?:\s|>)/i.test(output)) throw new Error("Mermaid 未生成有效 SVG");
		return output;
	});
}

export function MermaidBlock({ code }: { code: string }) {
	const reactId = useId();
	const renderId = useMemo(() => `mermaid-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [reactId]);
	const rootRef = useRef<HTMLDivElement>(null);
	const [nearViewport, setNearViewport] = useState(false);
	const [svg, setSvg] = useState("");
	const [loading, setLoading] = useState(false);
	const [failed, setFailed] = useState(false);
	const [sourceRequest, setSourceRequest] = useState<{ code: string; visible: boolean }>({ code, visible: false });
	const [copied, setCopied] = useState(false);
	const showSource = sourceRequest.code === code && sourceRequest.visible;

	useEffect(() => {
		if (nearViewport) return;
		const element = rootRef.current;
		if (!element || typeof IntersectionObserver === "undefined") {
			setNearViewport(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				setNearViewport(true);
				observer.disconnect();
			},
			{ rootMargin: "240px 0px" },
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, [nearViewport]);

	useEffect(() => {
		if (!nearViewport) return;
		let active = true;
		const timer = window.setTimeout(() => {
			setLoading(true);
			setFailed(false);
			void renderMermaidSvg(renderId, code)
				.then((nextSvg) => {
					if (!active) return;
					setSvg(nextSvg);
				})
				.catch(() => {
					if (!active) return;
					setSvg("");
					setFailed(true);
				})
				.finally(() => {
					if (active) setLoading(false);
				});
		}, RENDER_DEBOUNCE_MS);
		return () => {
			active = false;
			window.clearTimeout(timer);
		};
	}, [code, nearViewport, renderId]);

	async function copySource(): Promise<void> {
		try {
			await navigator.clipboard.writeText(code);
			setCopied(true);
			setTimeout(() => setCopied(false), 1400);
		} catch {}
	}

	const sourceVisible = showSource || failed;
	return (
		<div ref={rootRef} className={`message-mermaid-block${failed ? " error" : ""}`} aria-busy={loading}>
			<div className="message-mermaid-header">
				<span className="message-mermaid-title">
					<Workflow size={13} strokeWidth={2} aria-hidden="true" />
					<span>mermaid</span>
				</span>
				<div className="message-mermaid-actions">
					{svg && !failed ? (
						<button
							type="button"
							className={showSource ? "is-active" : ""}
							aria-label={showSource ? "显示图表" : "显示图表源码"}
							title={showSource ? "显示图表" : "显示图表源码"}
							aria-pressed={showSource}
							onClick={() => setSourceRequest({ code, visible: !showSource })}
						>
							<Code2 size={13} aria-hidden="true" />
						</button>
					) : null}
					<button
						type="button"
						className={copied ? "is-active" : ""}
						aria-label={copied ? "已复制" : "复制图表源码"}
						title={copied ? "已复制" : "复制图表源码"}
						onClick={() => void copySource()}
					>
						{copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
					</button>
				</div>
			</div>
			<div className="message-mermaid-body">
				{failed ? (
					<StateBlock compact tone="error" title="Mermaid 图表渲染失败">
						已保留源码，可展开查看并修正语法。
					</StateBlock>
				) : null}
				{sourceVisible ? (
					<pre className="message-mermaid-source">
						<code>{code}</code>
					</pre>
				) : svg ? (
					<div
						className={`message-mermaid-svg${loading ? " is-refreshing" : ""}`}
						role="img"
						aria-label="Mermaid 图表"
						// biome-ignore lint/security/noDangerouslySetInnerHtml: Mermaid renders with strict security and the SVG is sanitized by DOMPurify above.
						dangerouslySetInnerHTML={{ __html: svg }}
					/>
				) : (
					<output className="message-mermaid-loading" aria-label="正在渲染 Mermaid 图表">
						<span aria-hidden="true" />
						<span aria-hidden="true" />
						<span aria-hidden="true" />
					</output>
				)}
			</div>
		</div>
	);
}

import { codemodeSourceFromArgs, parseCodemodeDetails } from "./codemode-details.ts";
import { isToolPlaceholderText } from "./tool-display.ts";
import { ToolIcon } from "./tool-icons.tsx";
import type { ToolResultImage } from "./tool-result-images.ts";

const CALL_STATUS_LABELS: Record<string, string> = {
	running: "运行中",
	ok: "完成",
	error: "失败",
	cancelled: "已取消",
	unknown: "未知",
};

function formatDuration(durationMs: number | null): string | null {
	if (durationMs === null) return null;
	if (durationMs < 1000) return `${Math.round(durationMs)}ms`;
	return `${(durationMs / 1000).toFixed(durationMs < 10_000 ? 1 : 0)}s`;
}

function imageFileName(path: string): string {
	return path.replace(/\\/g, "/").split("/").pop() || path;
}

export function CodemodeDetailsView({
	args,
	details,
	images = [],
}: {
	args: string;
	details: unknown;
	images?: ToolResultImage[];
}) {
	const source = codemodeSourceFromArgs(args);
	const parsed = parseCodemodeDetails(details);
	return (
		<div className="codemode-details-view">
			{source ? (
				<section className="codemode-section">
					<div className="codemode-section-heading">
						<span>脚本</span>
						<small>JavaScript · QuickJS</small>
					</div>
					<pre className="codemode-script">{source}</pre>
				</section>
			) : null}
			{parsed.calls.length > 0 ? (
				<section className="codemode-section">
					<div className="codemode-section-heading">
						<span>工具调用</span>
						<small>{parsed.calls.length} 次</small>
					</div>
					<div className="codemode-calls">
						{parsed.calls.map((call, index) => {
							const duration = formatDuration(call.durationMs);
							return (
								<div className={`codemode-call is-${call.status}`} key={call.id || `${call.name}-${index}`}>
									<div className="codemode-call-heading">
										<ToolIcon name="braces" size={13} />
										<strong>{call.name}</strong>
										<span className="codemode-call-status">
											{CALL_STATUS_LABELS[call.status] ?? call.status}
										</span>
										{duration ? <small>{duration}</small> : null}
									</div>
									{call.args && !isToolPlaceholderText(call.args) ? (
										<code className="codemode-call-args">{call.args}</code>
									) : null}
									{call.error && !isToolPlaceholderText(call.error) ? (
										<pre className="codemode-call-error">{call.error}</pre>
									) : null}
								</div>
							);
						})}
					</div>
				</section>
			) : null}
			{images.length > 0 ? (
				<section className="codemode-section codemode-result-images">
					<div className="codemode-section-heading">
						<span>生成图片</span>
						<small>{images.length} 张</small>
					</div>
					<div className="codemode-image-grid">
						{images.map((image) => (
							<figure className="codemode-result-image" key={image.id}>
								<img src={`data:${image.mimeType};base64,${image.data}`} alt={image.name} loading="lazy" />
								<figcaption>
									<span title={image.name}>{image.name}</span>
									{image.path ? <code title={image.path}>{imageFileName(image.path)}</code> : null}
								</figcaption>
							</figure>
						))}
					</div>
				</section>
			) : null}
			{parsed.fullOutputPath ? (
				<section className="codemode-section codemode-output-path">
					<div className="codemode-section-heading">
						<span>完整输出</span>
					</div>
					<code>{parsed.fullOutputPath}</code>
				</section>
			) : null}
		</div>
	);
}

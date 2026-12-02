import { sanitizeLatexContent } from "remark-math-sanitizer";

const EXISTING_MATH_SPAN = /\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$(?!\$)[^$\n]+?\$(?!\$)/g;
const PROTECTED_BEGIN = "@@CODEPIDDY_LATEX_BEGIN@@";

export function normalizeMessageLatex(content: string): string {
	const protectedContent = content.replace(EXISTING_MATH_SPAN, (span) =>
		span.replaceAll("\\begin{", `${PROTECTED_BEGIN}{`),
	);
	return sanitizeLatexContent(protectedContent).replaceAll(`${PROTECTED_BEGIN}{`, "\\begin{");
}

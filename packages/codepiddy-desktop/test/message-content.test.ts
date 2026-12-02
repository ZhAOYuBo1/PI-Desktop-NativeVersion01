import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { sanitizeLatexContent } from "remark-math-sanitizer";
import { describe, expect, it } from "vitest";
import { normalizeMessageLatex } from "../src/renderer/components/latex-normalization.ts";

describe("message markdown normalization", () => {
	it("wraps a bare cases environment without corrupting row spacing", () => {
		const source = String.raw`\begin{cases} D \neq 0 & \text{唯一解} \\[4pt] D = 0,\ D_{x} = D_{y} = 0 & \text{无穷多解} \\[4pt] D = 0,\ D_{x} \neq 0 \text{ 或 } D_{y} \neq 0 & \text{无解} \end{cases}`;
		const sanitized = sanitizeLatexContent(source);
		expect(sanitized).toContain(String.raw`\\[4pt]`);
		expect(sanitized.startsWith("$$\n")).toBe(true);

		const html = renderToStaticMarkup(
			createElement(
				ReactMarkdown,
				{ remarkPlugins: [remarkMath], rehypePlugins: [rehypeKatex] },
				sanitizeLatexContent(source),
			),
		);
		expect(html).toContain("katex-display");
		expect(html).toContain("mtable");
	});

	it("keeps dollar and TeX-style delimiters renderable together", () => {
		const source = "行内 $x^2$、\\(y^2\\)。\n\n\\[\na^2+b^2=c^2\n\\]";
		const html = renderToStaticMarkup(
			createElement(
				ReactMarkdown,
				{ remarkPlugins: [remarkMath], rehypePlugins: [rehypeKatex] },
				sanitizeLatexContent(source),
			),
		);
		expect(html).toContain("katex");
		expect(html).toContain("katex-display");
	});

	it("does not wrap environments that are already inside display math", () => {
		const source = String.raw`$$
D = \begin{vmatrix} a_{1} & b_{1} \\ a_{2} & b_{2} \end{vmatrix} = a_{1}b_{2} - a_{2}b_{1}
$$`;
		const normalized = normalizeMessageLatex(source);
		expect(normalized.match(/\$\$/g)).toHaveLength(2);

		const html = renderToStaticMarkup(
			createElement(ReactMarkdown, { remarkPlugins: [remarkMath], rehypePlugins: [rehypeKatex] }, normalized),
		);
		expect(html).toContain("katex-display");
		expect(html).not.toContain("katex-error");
	});
});

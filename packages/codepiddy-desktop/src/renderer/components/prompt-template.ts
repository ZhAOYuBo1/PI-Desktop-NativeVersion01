/**
 * 提示词模板展开与历史反向识别。
 *
 * Pi 发送 /<name> 时只把展开后的正文本写入会话文件（见 Pi prompt-templates.js
 * 的 expandPromptTemplate），历史条目里没有命令名。GUI 实时气泡靠发送时的命令表
 * 标记折行；重启后同一条消息只剩展开正文，必须靠模板正文反向匹配才能保持一致：
 * 静态模板要求全文相等，带参数占位符的模板把占位符当任意文本做全量匹配。
 * 匹配是尽力而为的识别：模板被改过或已删除时认不出来，就按普通用户消息显示。
 */

export interface PromptTemplateLike {
	name: string;
	content?: string;
}

const PLACEHOLDER_SOURCE = String.raw`\$\{(\d+|ARGUMENTS|@):-([^}]*)\}|\$\{@:(\d+)(?::(\d+))?\}|\$(ARGUMENTS|@|\d+)`;

function escapeRegExpLiteral(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 与 Pi parseCommandArgs 同规则：bash 风格引号解析 */
export function parseCommandArgs(argsString: string): string[] {
	const args: string[] = [];
	let current = "";
	let hasToken = false;
	let inQuote: string | null = null;
	let quoteStart = 0;
	for (let i = 0; i < argsString.length; i++) {
		const char = argsString[i]!;
		if (inQuote) {
			if (char === "\\" && argsString[i + 1] === inQuote) {
				current += inQuote;
				i++;
			} else if (char === inQuote) {
				inQuote = null;
			} else {
				current += char;
			}
		} else if ((char === '"' || char === "'") && !hasToken) {
			inQuote = char;
			hasToken = true;
			quoteStart = i;
		} else if (/\s/u.test(char)) {
			if (hasToken) {
				args.push(current);
				current = "";
				hasToken = false;
			}
		} else {
			current += char;
			hasToken = true;
		}
		if (inQuote && i === argsString.length - 1) {
			inQuote = null;
			current = argsString[quoteStart]!;
			i = quoteStart;
		}
	}
	if (hasToken) args.push(current);
	return args;
}

/** 与 Pi substituteArgs 同规则：$1/$@/$ARGUMENTS/${N:-default}/${@:N[:L]} */
export function substitutePromptArgs(content: string, args: string[]): string {
	const allArgs = args.join(" ");
	return content.replace(
		new RegExp(PLACEHOLDER_SOURCE, "g"),
		(
			_match,
			defaultTarget: string | undefined,
			defaultValue: string | undefined,
			sliceStart: string | undefined,
			sliceLength: string | undefined,
			simple: string | undefined,
		) => {
			if (defaultTarget) {
				const value =
					defaultTarget === "@" || defaultTarget === "ARGUMENTS"
						? allArgs
						: args[Number.parseInt(defaultTarget, 10) - 1];
				return value ? value : (defaultValue ?? "");
			}
			if (sliceStart) {
				let start = Number.parseInt(sliceStart, 10) - 1;
				if (start < 0) start = 0;
				if (sliceLength) {
					const length = Number.parseInt(sliceLength, 10);
					return args.slice(start, start + length).join(" ");
				}
				return args.slice(start).join(" ");
			}
			if (simple === "ARGUMENTS" || simple === "@") return allArgs;
			const index = Number.parseInt(simple ?? "0", 10) - 1;
			return args[index] ?? "";
		},
	);
}

/** 实时气泡用：把 /<name> 原始文本按模板正文展开（命令名不在模板表时原样返回） */
export function expandPromptTemplateText(text: string, templates: readonly PromptTemplateLike[]): string {
	if (!text.startsWith("/")) return text;
	const match = text.match(/^\/([^\s]+)(?:\s+([\s\S]*))?$/u);
	if (!match) return text;
	const template = templates.find((candidate) => candidate.name === match[1]);
	if (!template || template.content === undefined) return text;
	return substitutePromptArgs(template.content, parseCommandArgs(match[2] ?? ""));
}

/**
 * 历史条目用：展开后的正文全量匹配某个模板。
 * 静态字面量太短的模板不参与（纯占位符模板会匹配任意消息）。
 */
export function matchPromptTemplateText(
	text: string,
	templates: readonly PromptTemplateLike[],
): PromptTemplateLike | null {
	const candidate = text.trim();
	if (!candidate) return null;
	let best: PromptTemplateLike | null = null;
	let bestLiteralLength = -1;
	for (const template of templates) {
		const content = template.content?.trim();
		if (!content) continue;
		const placeholderPattern = new RegExp(PLACEHOLDER_SOURCE, "g");
		let pattern = "^";
		let literalLength = 0;
		let cursor = 0;
		let placeholder = placeholderPattern.exec(content);
		while (placeholder !== null) {
			const literal = content.slice(cursor, placeholder.index);
			literalLength += literal.length;
			pattern += escapeRegExpLiteral(literal);
			pattern += "[\\s\\S]*?";
			cursor = placeholder.index + placeholder[0].length;
			placeholder = placeholderPattern.exec(content);
		}
		const tail = content.slice(cursor);
		literalLength += tail.length;
		pattern += escapeRegExpLiteral(tail);
		pattern += "$";
		if (literalLength < 2) continue;
		if (!new RegExp(pattern).test(candidate)) continue;
		if (literalLength > bestLiteralLength) {
			best = template;
			bestLiteralLength = literalLength;
		}
	}
	return best;
}

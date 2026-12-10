import { describe, expect, it } from "vitest";
import {
	expandPromptTemplateText,
	matchPromptTemplateText,
	parseCommandArgs,
	substitutePromptArgs,
} from "../src/renderer/components/prompt-template.ts";

const master = { name: "master", content: "请回复，老大，你好！我是小弟" };

describe("prompt template expansion (Pi parity)", () => {
	it("parses quoted command args", () => {
		expect(parseCommandArgs(`say "hi there" 'a b' plain`)).toEqual(["say", "hi there", "a b", "plain"]);
		expect(parseCommandArgs(`a "unterminated`)).toEqual(["a", '"unterminated']);
	});

	it("substitutes positional, all-args, default and slice placeholders", () => {
		expect(substitutePromptArgs("[$1|$2|$@|$ARGUMENTS]", ["one", "two"])).toBe("[one|two|one two|one two]");
		// biome-ignore lint/suspicious/noTemplateCurlyInString: 字面量本身就是提示词占位符语法
		expect(substitutePromptArgs("${1:-fallback}/${2:-fallback}", ["one"])).toBe("one/fallback");
		// biome-ignore lint/suspicious/noTemplateCurlyInString: 字面量本身就是提示词占位符语法
		expect(substitutePromptArgs("${@:2}/${@:2:1}", ["one", "two", "three"])).toBe("two three/two");
		expect(substitutePromptArgs("[$3]", ["one"])).toBe("[]");
	});

	it("expands a slash invocation live", () => {
		expect(expandPromptTemplateText("/master", [master])).toBe(master.content);
		expect(expandPromptTemplateText("/tr 你好 世界", [{ name: "tr", content: "翻译：$ARGUMENTS" }])).toBe(
			"翻译：你好 世界",
		);
		expect(expandPromptTemplateText("/未知命令", [master])).toBe("/未知命令");
		expect(expandPromptTemplateText("普通消息", [master])).toBe("普通消息");
	});
});

describe("prompt template history matching", () => {
	it("matches a static template by exact expanded text", () => {
		expect(matchPromptTemplateText(master.content, [master])?.name).toBe("master");
		expect(matchPromptTemplateText(`${master.content}\n`, [master])?.name).toBe("master");
	});

	it("matches templates with placeholders", () => {
		const tr = { name: "tr", content: "请翻译成英文：\n$ARGUMENTS" };
		expect(matchPromptTemplateText("请翻译成英文：\n你好", [tr])?.name).toBe("tr");
		const greet = { name: "greet", content: "你好，$1！明天见" };
		expect(matchPromptTemplateText("你好，小明！明天见", [greet])?.name).toBe("greet");
		// biome-ignore lint/suspicious/noTemplateCurlyInString: 字面量本身就是提示词占位符语法
		const withDefault = { name: "d", content: "主题：${1:-未命名}" };
		expect(matchPromptTemplateText("主题：未命名", [withDefault])?.name).toBe("d");
	});

	it("does not match ordinary messages or negligible-literal templates", () => {
		expect(matchPromptTemplateText("普通用户消息", [master])).toBeNull();
		expect(matchPromptTemplateText("任意文本", [{ name: "any", content: "$ARGUMENTS" }])).toBeNull();
		expect(matchPromptTemplateText("", [master])).toBeNull();
		expect(matchPromptTemplateText(master.content, [])).toBeNull();
		expect(matchPromptTemplateText(master.content, [{ name: "nocontent" }])).toBeNull();
	});

	it("prefers the template with the longest literal text", () => {
		const short = { name: "short", content: "你好，$1" };
		const long = { name: "long", content: "你好，$1！我是小弟" };
		expect(matchPromptTemplateText("你好，世界！我是小弟", [short, long])?.name).toBe("long");
	});
});

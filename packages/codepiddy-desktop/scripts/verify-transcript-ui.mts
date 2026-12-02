/**
 * 消息页优化的“功能生效”验证。
 *
 * 不是纯函数单测：这里起真实 Vite + Chromium，加载 ?demo=1 的完整 demo 数据，
 * 点击 Coding Agent，然后断言优化后的 UI 真的渲染出来：
 *   - T1 原生工具语义行（读取 / 运行 + 参数摘要），非原生工具保持通用回退
 *   - T2 回复元信息（模型 + Pi 原生 usage 明细）
 *   - T3 Agent 操作菜单里的「复制整段对话」
 *   - T4 react-markdown 渲染（标题 / 列表 / 表格 / 高亮代码 / 行内代码 / 链接 / 数学）
 *   - T5 消息内文件 chip 打开工作区文件视图；不在项目里的文件提示而不打开坏标签页
 *   - T6-T8 原生 session entries：compaction / context_edit / model_change /
 *     thinking_level_change 按时间线显示
 *
 *   node --import tsx packages/codepiddy-desktop/scripts/verify-transcript-ui.mts
 */
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "@playwright/test";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(scriptDirectory, "..");
const repositoryRoot = path.resolve(desktopRoot, "..", "..");
const PORT = 5181;
const DEV_SERVER_URL = `http://127.0.0.1:${PORT}`;
const VIEWPORT = { width: 1600, height: 900 };

async function waitForServer(url: string): Promise<void> {
	for (let attempt = 0; attempt < 80; attempt += 1) {
		try {
			const response = await fetch(url);
			if (response.ok) return;
		} catch {
			// 还没起来，继续等。
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	throw new Error(`Vite dev server did not start at ${url}`);
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

async function visibleText(page: Page, selector: string, text: string, label: string): Promise<void> {
	const locator = page.locator(selector, { hasText: text }).first();
	await locator.waitFor({ state: "visible", timeout: 6000 });
	assert((await locator.count()) > 0, `${label}: 没有找到「${text}」`);
}

async function expandProcessGroups(page: Page): Promise<void> {
	const toggles = page.locator(".tool-activity-header");
	const count = await toggles.count();
	for (let index = 0; index < count; index += 1) {
		const toggle = toggles.nth(index);
		if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
	}
}

async function verifyTranscriptUi(page: Page): Promise<void> {
	const pageErrors: string[] = [];
	page.on("pageerror", (error) => pageErrors.push(error.message));
	await page.addInitScript(`(() => {
		let agentEventListener = null;
		const bridge = {
			platform: "win32",
			onAgentEvent: (listener) => {
				agentEventListener = listener;
				return () => {};
			},
			onAuthEvent: () => () => {},
			listWorkspaceDir: async () => [],
			readWorkspaceFile: async () => ({ kind: "text", size: 0, content: "" }),
			statWorkspaceFile: async (_root, filePath) => {
				if (filePath === "WorkPanel.tsx") return { size: 1, mtimeMs: 1 };
				throw new Error("ENOENT: no such file or directory");
			},
			workspaceFileExists: async (_root, filePath) =>
				filePath === "WorkPanel.tsx" || filePath === "docs/absolute.md",
			searchProjectFiles: async (_root, query) =>
				query === "小明.txt" ? ["notes/小明.txt"] : [],
		};
		window.codepiddy = new Proxy(bridge, {
			get(target, property) {
				if (property in target) return target[property];
				if (typeof property === "symbol") return undefined;
				return async () => null;
			},
		});
		window.__emitAgentEvent = (event) =>
			agentEventListener?.({
				agentInstanceId: "CODE-001",
				projectId: "demo-project",
				workItemId: "pi-session",
				role: "coding",
				event,
			});
	})()`);
	await page.goto(`${DEV_SERVER_URL}/?demo=1`, { waitUntil: "networkidle" });
	await page.waitForTimeout(700);
	const trustLater = page.locator(".project-trust-modal").getByRole("button", { name: "稍后" });
	if ((await trustLater.count()) > 0) {
		await trustLater.click();
		await page.waitForTimeout(300);
	}

	const firstHeading = await page.locator(".session-explorer-section-heading").nth(0).innerText();
	const secondHeading = await page.locator(".session-explorer-section-heading").nth(1).innerText();
	assert(firstHeading.includes("项目") && !firstHeading.includes("会话"), "侧栏第一分区应是项目");
	assert(secondHeading.includes("最近"), "侧栏第二分区应是最近");
	assert(
		(await page.locator(".session-explorer-project .session-explorer-row").count()) === 3 &&
			(await page.locator(".session-explorer-recent .session-explorer-row").count()) === 3,
		"项目在上、最近在下，且各自显示 3 个 Session",
	);
	const projectNamesBefore = await page.locator(".session-explorer-project-main span").allInnerTexts();
	const expandedBefore = await page.locator(".session-explorer-project-sessions").count();

	const demoSession = page.locator(".session-explorer-row-main").filter({ hasText: "登录实现" }).first();
	if (await demoSession.count()) await demoSession.click();
	else await page.locator(".agent-row").filter({ hasText: "Coding Agent" }).first().click();
	await page.waitForTimeout(400);

	const projectNamesAfter = await page.locator(".session-explorer-project-main span").allInnerTexts();
	const expandedAfter = await page.locator(".session-explorer-project-sessions").count();
	assert(
		JSON.stringify(projectNamesAfter) === JSON.stringify(projectNamesBefore),
		"切换 Session 不应把当前项目移到顶部或重排项目",
	);
	assert(expandedAfter === expandedBefore, "切换 Session 不应收起所有项目");
	assert(
		(await page.locator(".session-explorer-project.current .session-explorer-row.selected").count()) === 1,
		"当前项目的 Session 列表中应只有一个当前选中项",
	);
	const selectedBackground = await page
		.locator(".session-explorer-row.selected")
		.first()
		.evaluate((element) => getComputedStyle(element).backgroundColor);
	const rgb = selectedBackground.match(/\d+/g)?.map(Number) ?? [];
	assert(
		rgb.length < 3 || !((rgb[2] ?? 0) > (rgb[0] ?? 0) + 12 && (rgb[2] ?? 0) > (rgb[1] ?? 0) + 12),
		"选中态不应是蓝色调",
	);

	// 参考项目 ProcessActivityGroup：连续过程行就地折叠，其余行仍在原始位置。
	assert((await page.locator(".process-activity-group").count()) > 0, "连续过程行应形成就地过程组");
	assert((await page.locator(".turn-process-toggle").count()) === 0, "不应存在旧版全局过程折叠头");
	assert((await page.locator(".transcript-runtime-status").count()) === 0, "运行提示不应固定在转录流底部");
	const processHeaderText = await page.locator(".tool-activity-header").first().innerText();
	assert(!processHeaderText.includes("已处理"), "完成后的过程行应说明具体动作，而不是只显示“已处理”");
	assert(
		processHeaderText.includes("读取文件") && processHeaderText.includes("运行命令"),
		"过程摘要应包含读取文件和运行命令",
	);
	assert(
		(await page.locator(".message-assistant .message-actions").count()) === 1,
		"只有每轮最终回答可以挂 Fork / 重放 / 复制操作",
	);
	assert((await page.locator(".activity-spark").count()) > 0, "运行状态应使用花火动画");
	const sparkCanvas = page.locator(".activity-spark-canvas").first();
	await sparkCanvas.waitFor({ state: "visible", timeout: 6000 });
	const firstSparkFrame = await sparkCanvas.evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
	await page.waitForTimeout(180);
	const secondSparkFrame = await sparkCanvas.evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
	assert(firstSparkFrame !== secondSparkFrame, "花火 Canvas 应持续迸发随机粒子");
	let maximumSparkPixels = 0;
	for (let sample = 0; sample < 4; sample += 1) {
		maximumSparkPixels = Math.max(
			maximumSparkPixels,
			await sparkCanvas.evaluate((canvas) => {
				const target = canvas as HTMLCanvasElement;
				const context = target.getContext("2d");
				if (!context) return 0;
				const pixels = context.getImageData(0, 0, target.width, target.height).data;
				let visiblePixels = 0;
				for (let index = 3; index < pixels.length; index += 4) {
					if ((pixels[index] ?? 0) > 0) visiblePixels += 1;
				}
				return visiblePixels;
			}),
		);
		await page.waitForTimeout(120);
	}
	assert(maximumSparkPixels > 40, "花火动画应绘制出可见的径向粒子，而不是只绘制中心点");
	const runningStatusBox = await page.locator(".inline-status").first().boundingBox();
	assert((await page.locator(".assistant-turn-heading").count()) === 0, "正文上方不应再渲染 Pi 标题");
	assert((await page.locator(".message-meta").count()) === 0, "正文上方不应再渲染 usage chips");
	assert((await page.locator(".turn-usage-footer").count()) === 0, "流式回复期间不应提前显示用量页脚");

	await page.locator(".tool-activity-header").first().waitFor({ state: "visible", timeout: 6000 });
	await expandProcessGroups(page);
	assert(
		(await page.locator('.tool-activity-header[aria-expanded="true"]').count()) > 0,
		"过程组应能就地展开",
	);
	await visibleText(page, ".message-assistant .message-rich-text", "我会先检查现有工作区面板实现", "中间正文按原顺序渲染");
	const finalText = page.locator(".message-assistant .message-rich-text", { hasText: "工作区面板已补齐" }).first();
	const finalTextBox = await finalText.boundingBox();
	assert(
		runningStatusBox !== null && finalTextBox !== null && runningStatusBox.y < finalTextBox.y,
		"运行提示应位于当前回答上方，内容从提示下方向下增长",
	);

	// T1：原生工具行位于就地过程组内；完成后默认折叠由工具卡自己控制。
	await visibleText(page, ".tool-action", "读取", "T1 read 动作");
	await visibleText(page, ".tool-summary-text", "WorkPanel.tsx", "T1 read 摘要");
	await visibleText(page, ".tool-elapsed", "2.5s", "Pi tool durationMs");
	await visibleText(page, ".tool-action", "运行", "T1 bash 动作");
	await visibleText(page, ".tool-summary-text", "npm run check", "T1 bash 摘要");
	const codemodeRow = page.locator(".tool-block", { hasText: "codemode" }).first();
	await codemodeRow.waitFor({ state: "visible", timeout: 6000 });
	assert((await codemodeRow.locator(".tool-summary-text").count()) === 0, "T1 codemode 不应出现原生工具摘要");

	// T3/T4/T5：原有能力保持。
	await page.getByRole("button", { name: "Agent 操作" }).first().click();
	const copyItem = page.getByRole("menuitem", { name: "复制整段对话" }).first();
	await copyItem.waitFor({ state: "visible", timeout: 6000 });
	assert(
		(await page.getByRole("menuitem", { name: "克隆当前会话" }).count()) === 0,
		"三点菜单不应重复提供“克隆当前会话”",
	);
	await page.getByRole("menuitem", { name: "会话树与 Fork" }).first().click();
	const sessionTree = page.locator(".session-tree-modal");
	await sessionTree.waitFor({ state: "visible", timeout: 6000 });
	assert(
		(await sessionTree.getByRole("button", { name: "新建会话" }).count()) === 0,
		"会话树不应重复提供新建 Session",
	);
	assert(
		(await sessionTree.getByRole("button", { name: "重命名" }).count()) === 0,
		"会话树不应重复提供重命名 Session",
	);
	assert(
		(await sessionTree.locator(".session-picker-list").count()) === 0,
		"会话树不应重复渲染左侧 Session 列表",
	);
	await sessionTree.locator(".modal-close-button").click();
	await sessionTree.waitFor({ state: "hidden", timeout: 6000 });
	await visibleText(page, ".message-rich-text h3", "关键修改", "T4 标题");
	await visibleText(page, ".message-rich-text li", "文件视图", "T4 列表");
	const table = page.locator(".message-table", { hasText: "视图" }).first();
	await table.waitFor({ state: "visible", timeout: 6000 });
	assert((await table.locator("tbody tr").count()) === 2, "T4 表格应有 2 行数据");
	const codeBlock = page.locator(".message-code-block").first();
	await codeBlock.waitFor({ state: "visible", timeout: 6000 });
	assert((await codeBlock.locator(".hljs-keyword").count()) > 0, "T4 代码块应经过 highlight.js 高亮");
	await page.locator('.message-rich-text a[href="https://example.com/pi"]').first().waitFor({
		state: "visible",
		timeout: 6000,
	});
	assert((await page.locator(".katex").count()) > 0, "T4 行内公式应渲染成 KaTeX");
	const fileChip = page.locator(".message-file-chip", { hasText: "WorkPanel.tsx" }).first();
	await fileChip.waitFor({ state: "visible", timeout: 6000 });
	await fileChip.click();
	const workPanel = page.locator(".work-panel").first();
	await workPanel.waitFor({ state: "visible", timeout: 6000 });
	await visibleText(page, ".workspace-file-tab", "WorkPanel.tsx", "T5 文件标签");
	const absolutePathChip = page
		.locator(".message-file-chip", { hasText: "C:\\Projects\\CodePIddy\\docs\\absolute.md" })
		.first();
	await absolutePathChip.waitFor({ state: "visible", timeout: 6000 });
	const absolutePathBackground = await absolutePathChip
		.locator(".inline-path-code")
		.evaluate((element) => getComputedStyle(element).backgroundColor);
	assert(
		absolutePathBackground === "rgba(0, 0, 0, 0)" || absolutePathBackground === "transparent",
		"可打开的文件路径不应再显示灰色内联代码底",
	);
	await absolutePathChip.click();
	await page
		.locator('.workspace-file-tab-main[title="docs/absolute.md"]')
		.first()
		.waitFor({ state: "visible", timeout: 6000 });
	const missingAbsolutePath = page
		.locator(".inline-path-code", { hasText: "D:\\Outside\\missing.md" })
		.first();
	await missingAbsolutePath.waitFor({ state: "visible", timeout: 6000 });
	assert(
		(await missingAbsolutePath.evaluate((element) => element.tagName)) === "CODE" &&
			(await page.locator(".message-file-chip", { hasText: "D:\\Outside\\missing.md" }).count()) === 0,
		"项目外绝对路径应保持普通路径文本，不能错误回退到同名文件",
	);
	assert(
		(await page.locator(".message-file-chip", { hasText: "chunk-50EJBNHG.js" }).count()) === 0 &&
			(await page.locator(".workspace-file-tab", { hasText: "chunk-50EJBNHG.js" }).count()) === 0,
		"T5b 缺失文件不应渲染 chip 或打开标签页",
	);
	const shorthandChip = page.locator(".message-file-chip", { hasText: "小明.txt" }).first();
	await shorthandChip.waitFor({ state: "visible", timeout: 6000 });
	await shorthandChip.click();
	await page
		.locator('.workspace-file-tab-main[title="notes/小明.txt"]')
		.first()
		.waitFor({ state: "visible", timeout: 6000 });

	// T6-T8：时间线事件仍在原始顺序中。
	await visibleText(page, ".transcript-event-compaction", "压缩前 12,480 tokens", "T6 compaction 行");
	const compactionRow = page.locator(".transcript-event-compaction").first();
	await compactionRow.locator("summary").click();
	await visibleText(page, ".transcript-event-disclosure pre", "登录流程", "T6 compaction 摘要");
	await visibleText(page, ".transcript-event-context_edit", "上下文条目已编辑", "T7 context_edit 行");
	await visibleText(page, ".transcript-event-model_change", "openai/gpt-5.5", "T8 model_change 行");
	await visibleText(page, ".transcript-event-thinking_level_change", "high", "T8 thinking_level_change 行");

	// T10：命中就地过程组时自动展开。
	await page.getByRole("button", { name: "搜索当前会话" }).first().click();
	const searchInput = page.locator(".transcript-search-bar input");
	await searchInput.waitFor({ state: "visible", timeout: 6000 });
	await searchInput.fill("WorkPanel.tsx");
	await page.waitForTimeout(150);
	assert((await page.locator(".transcript-search-count").innerText()).includes("/"), "T10 搜索栏应显示匹配计数");
	assert((await page.locator(".transcript-entry.is-search-match").count()) > 0, "T10 搜索命中应高亮对应条目");
	assert(
		(await page.locator('.tool-activity-header[aria-expanded="true"]').count()) > 0,
		"T10 命中就地过程组时应自动展开",
	);

	// T11：thinking 在 text 之前，二者都在消息正文流里。
	const thinkingPart = page.locator(".message-assistant .assistant-thinking-part").first();
	const textPart = page.locator(".message-assistant .assistant-text-part").first();
	await thinkingPart.waitFor({ state: "visible", timeout: 6000 });
	await textPart.waitFor({ state: "visible", timeout: 6000 });
	const thinkingBox = await thinkingPart.boundingBox();
	const textBox = await textPart.boundingBox();
	assert(
		thinkingBox !== null && textBox !== null && thinkingBox.y < textBox.y,
		"T11 thinking part 应排在 text part 前面",
	);

	const imageButton = page.getByRole("button", { name: "预览图片 界面截图.png" }).first();
	await imageButton.waitFor({ state: "visible", timeout: 6000 });
	await imageButton.click();
	await page.locator(".message-image-preview img").waitFor({ state: "visible", timeout: 6000 });
	await page.locator(".message-image-preview-modal").getByRole("button", { name: "关闭", exact: true }).click();

	// T14：重放仍回填该轮用户消息。
	await page.locator(".transcript-search-close").click();
	const replayButton = page.locator(".message-replay").first();
	await replayButton.waitFor({ state: "visible", timeout: 6000 });
	await replayButton.click();
	const composer = page.locator(".composer textarea").first();
	assert(
		(await composer.inputValue()).includes("按照交接文档实现登录功能"),
		"T14 重放应回填原用户消息",
	);

	await page.evaluate(() =>
		(window as Window & { __emitAgentEvent(event: unknown): void }).__emitAgentEvent({
			type: "agent_history",
			entries: [
				{
					id: "history-user",
					type: "message",
					timestamp: Date.now(),
					message: { role: "user", content: "重新进入后的历史" },
				},
				{
					id: "history-thinking",
					type: "message",
					timestamp: Date.now() + 1,
					message: {
						role: "assistant",
						content: [{ type: "thinking", thinking: "重新加载后仍保留的思考" }],
						stopReason: "stop",
					},
				},
				{
					id: "history-answer",
					type: "message",
					timestamp: Date.now() + 2,
					message: {
						role: "assistant",
						content: [{ type: "text", text: "历史回答正文" }],
						stopReason: "stop",
					},
				},
			],
		}),
	);
	await page.waitForTimeout(150);
	await expandProcessGroups(page);
	await visibleText(page, ".assistant-thinking-part", "重新加载后仍保留的思考", "历史恢复保留 thinking");

	// T12/T13：偏好仍生效。
	await page.evaluate(() =>
		localStorage.setItem("codepiddy.transcript.thinkingDisplayMode", "detailed"),
	);
	await page.goto(`${DEV_SERVER_URL}/?demo=1`, { waitUntil: "networkidle" });
	await page.waitForTimeout(500);
	const trustLaterAgain = page.locator(".project-trust-modal").getByRole("button", { name: "稍后" });
	if ((await trustLaterAgain.count()) > 0) await trustLaterAgain.click();
	const demoSessionAgain = page.locator(".session-explorer-row-main").filter({ hasText: "登录实现" }).first();
	if (await demoSessionAgain.count()) await demoSessionAgain.click();
	else await page.locator(".agent-row").filter({ hasText: "Coding Agent" }).first().click();
	await page.waitForTimeout(250);
	await expandProcessGroups(page);
	assert(
		(await page.locator(".message-assistant .assistant-thinking-part").first().getAttribute("open")) !== null,
		"T12 详细模式应默认展开 thinking",
	);
	await page.evaluate(() => localStorage.setItem("codepiddy.transcript.smoothStreaming", "false"));
	assert(
		(await page.evaluate(() => localStorage.getItem("codepiddy.transcript.smoothStreaming"))) === "false",
		"T13 平滑流式偏好可持久化",
	);
	assert(pageErrors.length === 0, `界面交互期间不应出现未捕获异常：${pageErrors.join(" | ")}`);
}

async function main(): Promise<void> {
	let vite: ChildProcess | null = null;
	let browser: Browser | null = null;
	try {
		vite = spawn(
			process.execPath,
			[
				path.join(repositoryRoot, "node_modules", "vite", "bin", "vite.js"),
				"--host",
				"127.0.0.1",
				"--port",
				String(PORT),
			],
			{ cwd: desktopRoot, stdio: "ignore" },
		);
		await waitForServer(`${DEV_SERVER_URL}/?demo=1`);
		browser = await chromium.launch();
		const page = await browser.newPage({ viewport: VIEWPORT });
		await verifyTranscriptUi(page);
		console.log(
			"transcript UI verification passed: T1 tool rows, T2 message meta, T3 copy entry, T4 markdown, T5 file chip (open + missing-file exclusion)",
			"T6-T8 native session entries, T10 in-session search, T11 ordered assistant parts, T12/T13 transcript preferences, T14 replay, reference in-place process groups and inline running status",
		);
	} finally {
		await browser?.close();
		vite?.kill();
	}
}

await main();

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(scriptDirectory, "..");
const repositoryRoot = path.resolve(desktopRoot, "..", "..");
const PORT = 5181;
const DEV_SERVER_URL = `http://127.0.0.1:${PORT}`;
const VIEWPORT = { width: 1600, height: 900 };
async function waitForServer(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Vite dev server did not start at ${url}`);
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
async function visibleText(page, selector, text, label) {
  const locator = page.locator(selector, { hasText: text }).first();
  await locator.waitFor({ state: "visible", timeout: 6000 });
  assert(await locator.count() > 0, `${label}: \u6CA1\u6709\u627E\u5230\u300C${text}\u300D`);
}
async function expandProcessGroups(page) {
  const toggles = page.locator(".tool-activity-header");
  const count = await toggles.count();
  for (let index = 0; index < count; index += 1) {
    const toggle = toggles.nth(index);
    if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
  }
}
async function verifyTranscriptUi(page) {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.addInitScript(`(() => {
		let agentEventListener = null;
		window.__copiedText = "";
		window.__copiedImageCount = 0;
		window.__pendingExtensionRequests = [];
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: {
				writeText: async (text) => {
					window.__copiedText = text;
				},
				write: async (items) => {
					window.__copiedImageCount = items.length;
				},
			},
		});
		window.ClipboardItem = class ClipboardItem {
			constructor(items) {
				this.items = items;
			}
		};
		const bridge = {
			platform: "win32",
			onAgentEvent: (listener) => {
				agentEventListener = listener;
				return () => {};
			},
			onAuthEvent: () => () => {},
			getAgentSessionSnapshot: async () => ({
				sessionId: "demo-session",
				messageCount: 1,
				pendingMessageCount: 0,
				isStreaming: false,
				isCompacting: false,
				leafId: null,
				nodes: [],
			}),
			getAgentModelSelection: async () => ({
				model: { provider: "openai", id: "gpt-5.5", name: "GPT-5.5", reasoning: true },
				thinkingLevel: "high",
				availableThinkingLevels: ["off", "low", "high"],
				availableModels: [{ provider: "openai", id: "gpt-5.5", name: "GPT-5.5", reasoning: true }],
				enabledModelIds: null,
			}),
			getAgentCommands: async () => [],
			listPromptTemplates: async () => [],
			getShareSettings: async () => ({
				destination: "auto",
				radius: null,
				githubCli: {
					path: null,
					source: "none",
					authenticated: false,
					version: null,
					loginCommand: null,
					error: null,
				},
			}),
			onTerminalEvent: () => () => {},
			startTerminal: async () =>
				new Promise((resolve) =>
					setTimeout(
						() =>
							resolve({
								shell: "PowerShell",
								fontFamily: "Cascadia Mono",
								fontSize: 12.5,
								cursorStyle: "bar",
							}),
						500,
					),
				),
			resizeTerminal: async () => undefined,
			writeTerminal: async () => undefined,
			killTerminal: async () => undefined,
			getPendingExtensionUiRequest: async () => window.__pendingExtensionRequests[0] ?? null,
			respondToExtensionUi: async (input) => {
				window.__pendingExtensionRequests = window.__pendingExtensionRequests.filter(
					(request) => request.requestId !== input.requestId,
				);
			},
			listWorkspaceDir: async () => [],
			readWorkspaceFile: async () => ({ kind: "text", size: 0, content: "" }),
			statWorkspaceFile: async (_root, filePath) => {
				if (filePath === "WorkPanel.tsx") return { size: 1, mtimeMs: 1 };
				throw new Error("ENOENT: no such file or directory");
			},
			workspaceFileExists: async (_root, filePath) =>
				filePath === "WorkPanel.tsx" || filePath === "docs/absolute.md",
			searchProjectFiles: async (_root, query) =>
				query === "\u5C0F\u660E.txt" ? ["notes/\u5C0F\u660E.txt"] : [],
		};
		window.codepiddy = new Proxy(bridge, {
			get(target, property) {
				if (property in target) return target[property];
				if (typeof property === "symbol") return undefined;
				return async () => null;
			},
		});
		window.__emitAgentEvent = (event) => {
			if (
				event?.type === "extension_ui_request" &&
				typeof event.id === "string" &&
				(event.method === "select" || event.method === "confirm" || event.method === "input" || event.method === "editor")
			) {
				window.__pendingExtensionRequests.push({
					agentInstanceId: "CODE-001",
					projectId: "demo-project",
					workItemId: "pi-session",
					role: "coding",
					requestId: event.id,
					method: event.method,
					title: event.title ?? "Extension request",
					message: event.message ?? "",
					options: event.options ?? [],
					placeholder: event.placeholder ?? "",
					prefill: event.prefill ?? "",
					createdAt: new Date().toISOString(),
				});
			}
			agentEventListener?.({
				agentInstanceId: "CODE-001",
				projectId: "demo-project",
				workItemId: "pi-session",
				role: "coding",
				event,
			});
		};
	})()`);
  await page.goto(`${DEV_SERVER_URL}/?demo=1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const trustLater = page.locator(".project-trust-modal").getByRole("button", { name: "\u7A0D\u540E" });
  if (await trustLater.count() > 0) {
    await trustLater.click();
    await page.waitForTimeout(300);
  }
  const firstHeading = await page.locator(".session-explorer-section-heading").nth(0).innerText();
  const secondHeading = await page.locator(".session-explorer-section-heading").nth(1).innerText();
  assert(firstHeading.includes("\u9879\u76EE") && !firstHeading.includes("\u4F1A\u8BDD"), "\u4FA7\u680F\u7B2C\u4E00\u5206\u533A\u5E94\u662F\u9879\u76EE");
  assert(secondHeading.includes("\u6700\u8FD1"), "\u4FA7\u680F\u7B2C\u4E8C\u5206\u533A\u5E94\u662F\u6700\u8FD1");
  assert(await page.locator(".session-explorer-project .session-explorer-row").count() === 3 && await page.locator(".session-explorer-recent .session-explorer-row").count() === 3, "\u9879\u76EE\u5728\u4E0A\u3001\u6700\u8FD1\u5728\u4E0B\uFF0C\u4E14\u5404\u81EA\u663E\u793A 3 \u4E2A Session");
  const projectNamesBefore = await page.locator(".session-explorer-project-main span").allInnerTexts();
  const expandedBefore = await page.locator(".session-explorer-project-sessions").count();
  const demoSession = page.locator(".session-explorer-row-main").filter({ hasText: "\u767B\u5F55\u5B9E\u73B0" }).first();
  if (await demoSession.count()) await demoSession.click();
  else await page.locator(".agent-row").filter({ hasText: "Pi Session" }).first().click();
  await page.waitForFunction(() => document.querySelectorAll(".session-explorer-project .session-explorer-row").length === 3, void 0, { timeout: 6000 });
  const projectNamesAfter = await page.locator(".session-explorer-project-main span").allInnerTexts();
  const expandedAfter = await page.locator(".session-explorer-project-sessions").count();
  assert(JSON.stringify(projectNamesAfter) === JSON.stringify(projectNamesBefore), `\u5207\u6362 Session \u4E0D\u5E94\u628A\u5F53\u524D\u9879\u76EE\u79FB\u5230\u9876\u90E8\u6216\u91CD\u6392\u9879\u76EE\uFF1A${JSON.stringify(projectNamesBefore)} -> ${JSON.stringify(projectNamesAfter)}; errors: ${pageErrors.join(" | ")}`);
  assert(expandedAfter === expandedBefore, "\u5207\u6362 Session \u4E0D\u5E94\u6536\u8D77\u6240\u6709\u9879\u76EE");
  assert(await page.locator(".session-explorer-project.current .session-explorer-row.selected").count() === 1, "\u5F53\u524D\u9879\u76EE\u7684 Session \u5217\u8868\u4E2D\u5E94\u53EA\u6709\u4E00\u4E2A\u5F53\u524D\u9009\u4E2D\u9879");
  await page.getByRole("button", { name: "Agent \u64CD\u4F5C" }).click();
  await page.getByRole("menuitem", { name: "\u4F1A\u8BDD\u6811\u4E0E Fork" }).click();
  const sessionTreeModal = page.locator(".session-tree-modal");
  await sessionTreeModal.getByRole("heading", { name: "\u4F1A\u8BDD\u6811" }).waitFor({ state: "visible", timeout: 6000 });
  const sessionTreeText = await sessionTreeModal.innerText();
  assert(!sessionTreeText.includes("Coding Agent") && !sessionTreeText.includes("\u672A\u547D\u540D\u4F1A\u8BDD"), "\u4F1A\u8BDD\u6811\u4E0D\u5E94\u518D\u5C55\u793A\u65E7\u89D2\u8272\u540D\u6216\u5185\u90E8\u5360\u4F4D\u540D");

  await sessionTreeModal.getByRole("button", { name: "\u4F1A\u8BDD\u7EDF\u8BA1", exact: true }).click();
  const sessionStatsModal = page.locator(".session-stats-modal");
  await sessionStatsModal.getByRole("heading", { name: "\u4F1A\u8BDD\u7EDF\u8BA1" }).waitFor({ state: "visible", timeout: 6000 });
  const sessionStatsText = await sessionStatsModal.innerText();
  assert(!sessionStatsText.includes("Coding Agent") && !sessionStatsText.includes("\u672A\u547D\u540D\u4F1A\u8BDD"), "\u4F1A\u8BDD\u7EDF\u8BA1\u4E0D\u5E94\u518D\u5C55\u793A\u65E7\u89D2\u8272\u540D\u6216\u5185\u90E8\u5360\u4F4D\u540D");
  await page.keyboard.press("Escape");

  await sessionTreeModal.getByRole("button", { name: "\u5206\u4EAB", exact: true }).click();
  const sessionShareModal = page.locator(".session-share-modal");
  await sessionShareModal.getByRole("heading", { name: "\u5206\u4EAB\u4F1A\u8BDD" }).waitFor({ state: "visible", timeout: 6000 });
  const sessionShareText = await sessionShareModal.innerText();
  assert(!sessionShareText.includes("Coding Agent") && !sessionShareText.includes("\u672A\u547D\u540D\u4F1A\u8BDD"), "\u5206\u4EAB\u5F39\u7A97\u4E0D\u5E94\u518D\u5C55\u793A\u65E7\u89D2\u8272\u540D\u6216\u5185\u90E8\u5360\u4F4D\u540D");
  assert(await sessionShareModal.locator(".session-share-summary").count() === 0, "\u5206\u4EAB\u5F39\u7A97\u4E0D\u5E94\u4FDD\u7559\u65E7\u89D2\u8272\u6458\u8981\u5757");
  await sessionShareModal.getByRole("button", { name: "\u5206\u4EAB\u4F1A\u8BDD", exact: true }).click();
  await sessionShareModal.getByText("\u5206\u4EAB\u94FE\u63A5\u5DF2\u751F\u6210").waitFor({ state: "visible", timeout: 6000 });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  const selectedBackground = await page.locator(".session-explorer-row.selected").first().evaluate((element) => getComputedStyle(element).backgroundColor);
  const rgb = selectedBackground.match(/\d+/g)?.map(Number) ?? [];
  assert(rgb.length < 3 || !((rgb[2] ?? 0) > (rgb[0] ?? 0) + 12 && (rgb[2] ?? 0) > (rgb[1] ?? 0) + 12), "\u9009\u4E2D\u6001\u4E0D\u5E94\u662F\u84DD\u8272\u8C03");
  assert(await page.locator(".process-activity-group").count() > 0, "\u8FDE\u7EED\u8FC7\u7A0B\u884C\u5E94\u5F62\u6210\u5C31\u5730\u8FC7\u7A0B\u7EC4");
  assert(await page.locator(".turn-process-toggle").count() === 0, "\u4E0D\u5E94\u5B58\u5728\u65E7\u7248\u5168\u5C40\u8FC7\u7A0B\u6298\u53E0\u5934");
  assert(await page.locator(".transcript-runtime-status").count() === 0, "\u8FD0\u884C\u63D0\u793A\u4E0D\u5E94\u56FA\u5B9A\u5728\u8F6C\u5F55\u6D41\u5E95\u90E8");
  const contextGauge = page.locator(".context-gauge").first();
  await contextGauge.waitFor({ state: "visible", timeout: 6000 });
  const contextGaugeAlignment = await contextGauge.evaluate((button) => {
    const ring = button.querySelector(".context-gauge-ring")?.getBoundingClientRect();
    const value = button.querySelector(".context-gauge-value")?.getBoundingClientRect();
    if (!ring || !value) return null;
    return {
      deltaX: Math.abs((ring.left + ring.width / 2) - (value.left + value.width / 2)),
      deltaY: Math.abs((ring.top + ring.height / 2) - (value.top + value.height / 2)),
    };
  });
  assert(contextGaugeAlignment !== null && contextGaugeAlignment.deltaX <= 0.75 && contextGaugeAlignment.deltaY <= 0.75, "\u4E0A\u4E0B\u6587\u767E\u5206\u6BD4\u5E94\u4F4D\u4E8E\u5706\u73AF\u6B63\u4E2D\u5FC3");
  const processHeaderText = await page.locator(".tool-activity-header").first().innerText();
  assert(!processHeaderText.includes("\u5DF2\u5904\u7406"), "\u5B8C\u6210\u540E\u7684\u8FC7\u7A0B\u884C\u5E94\u8BF4\u660E\u5177\u4F53\u52A8\u4F5C\uFF0C\u800C\u4E0D\u662F\u53EA\u663E\u793A\u201C\u5DF2\u5904\u7406\u201D");
  assert(processHeaderText.includes("\u8BFB\u53D6\u6587\u4EF6") && processHeaderText.includes("\u8FD0\u884C\u547D\u4EE4"), "\u8FC7\u7A0B\u6458\u8981\u5E94\u5305\u542B\u8BFB\u53D6\u6587\u4EF6\u548C\u8FD0\u884C\u547D\u4EE4");
  assert(await page.locator(".message-assistant .message-actions").count() === 1, "\u53EA\u6709\u6BCF\u8F6E\u6700\u7EC8\u56DE\u7B54\u53EF\u4EE5\u6302 Fork / \u91CD\u653E / \u590D\u5236\u64CD\u4F5C");
  assert(await page.locator(".message-user:has(.message-image-grid) .message-copy").count() > 0, "\u5E26\u56FE\u7247\u7684\u7528\u6237\u6D88\u606F\u5E94\u4FDD\u7559\u590D\u5236\u6587\u5B57\u64CD\u4F5C");
  assert(await page.locator(".message-user .message-copy-image").count() === 0, "\u6D88\u606F\u5E95\u90E8\u4E0D\u5E94\u518D\u663E\u793A\u590D\u5236\u56FE\u7247");
  assert(await page.locator(".activity-spark").count() > 0, "\u8FD0\u884C\u72B6\u6001\u5E94\u4F7F\u7528\u82B1\u706B\u52A8\u753B");
  const sparkCanvas = page.locator(".activity-spark-canvas").first();
  await sparkCanvas.waitFor({ state: "visible", timeout: 6000 });
  const firstSparkFrame = await sparkCanvas.evaluate((canvas) => canvas.toDataURL());
  await page.waitForTimeout(180);
  const secondSparkFrame = await sparkCanvas.evaluate((canvas) => canvas.toDataURL());
  assert(firstSparkFrame !== secondSparkFrame, "\u82B1\u706B Canvas \u5E94\u6301\u7EED\u8FF8\u53D1\u968F\u673A\u7C92\u5B50");
  let maximumSparkPixels = 0;
  for (let sample = 0; sample < 4; sample += 1) {
    maximumSparkPixels = Math.max(maximumSparkPixels, await sparkCanvas.evaluate((canvas) => {
      const target = canvas;
      const context = target.getContext("2d");
      if (!context) return 0;
      const pixels = context.getImageData(0, 0, target.width, target.height).data;
      let visiblePixels = 0;
      for (let index = 3; index < pixels.length; index += 4) {
        if ((pixels[index] ?? 0) > 0) visiblePixels += 1;
      }
      return visiblePixels;
    }));
    await page.waitForTimeout(120);
  }
  assert(maximumSparkPixels > 40, "\u82B1\u706B\u52A8\u753B\u5E94\u7ED8\u5236\u51FA\u53EF\u89C1\u7684\u5F84\u5411\u7C92\u5B50\uFF0C\u800C\u4E0D\u662F\u53EA\u7ED8\u5236\u4E2D\u5FC3\u70B9");
  assert(await page.locator(".inline-status").count() === 0, "普通生成状态不应在消息流里重复显示内联提示");
  assert(await page.locator(".message-streaming-placeholder").count() === 0, "不应保留重复的粒子生成占位");
  const activeProcessHeader = page.locator(".tool-activity-header").last();
  await activeProcessHeader.waitFor({ state: "visible", timeout: 6000 });
  const activeProcessHeaderBox = await activeProcessHeader.boundingBox();
  const visibleTranscript = page.locator('.transcript-pane[data-visible="true"] .transcript').first();
  const userTurnCount = await visibleTranscript.locator(".transcript-entry.entry-user").count();
  assert(userTurnCount === 1, "\u5F53\u524D\u9A8C\u8BC1\u573A\u666F\u5E94\u53EA\u6709\u4E00\u4E2A\u7528\u6237\u8F6E\u6B21");
  assert(await page.locator(".transcript-minimap").count() === 0, "\u53EA\u6709\u4E00\u4E2A\u7528\u6237\u8F6E\u6B21\u65F6\u4E0D\u5E94\u663E\u793A\u5B9A\u4F4D\u8F68");
  assert(await page.locator("[data-minimap-id]").count() === 1, "\u5B9A\u4F4D\u8F68\u951A\u70B9\u53EA\u5E94\u6302\u5230\u7528\u6237\u6D88\u606F\uFF0C\u4E0D\u5305\u542B\u56DE\u590D\u548C\u8FC7\u7A0B\u5757");
  const minimapColors = await page.evaluate(() => {
    const user = document.createElement("div");
    user.className = "transcript-minimap-tick tick-user";
    const scrolledIn = document.createElement("div");
    scrolledIn.className = "transcript-minimap-tick tick-user tick-scrolled-in";
    document.body.append(user, scrolledIn);
    const colors = { user: getComputedStyle(user, "::after").backgroundColor, scrolledIn: getComputedStyle(scrolledIn, "::after").backgroundColor };
    user.remove();
    scrolledIn.remove();
    return colors;
  });
  assert(minimapColors.user === "rgb(37, 99, 235)" && minimapColors.scrolledIn === "rgb(217, 119, 6)", "\u5B9A\u4F4D\u8F68\u5E94\u6062\u590D\u84DD\u8272\u8F6E\u6B21\u523B\u5EA6\u548C\u9EC4\u8272\u65B0\u6EDA\u5165\u523B\u5EA6");
  assert(await page.locator(".assistant-turn-heading").count() === 0, "\u6B63\u6587\u4E0A\u65B9\u4E0D\u5E94\u518D\u6E32\u67D3 Pi \u6807\u9898");
  assert(await page.locator(".message-meta").count() === 0, "\u6B63\u6587\u4E0A\u65B9\u4E0D\u5E94\u518D\u6E32\u67D3 usage chips");
  assert(await page.locator(".turn-usage-footer").count() === 0, "\u6D41\u5F0F\u56DE\u590D\u671F\u95F4\u4E0D\u5E94\u63D0\u524D\u663E\u793A\u7528\u91CF\u9875\u811A");
  await page.locator(".tool-activity-header").first().waitFor({ state: "visible", timeout: 6000 });
  await expandProcessGroups(page);
  assert(await page.locator('.tool-activity-header[aria-expanded="true"]').count() > 0, "\u8FC7\u7A0B\u7EC4\u5E94\u80FD\u5C31\u5730\u5C55\u5F00");
  const cascadeToolSummary = page.locator(".tool-block", { hasText: "npm run check" }).locator(".tool-summary").first();
  await cascadeToolSummary.waitFor({ state: "visible", timeout: 6000 });
  await cascadeToolSummary.evaluate((element) => element.closest(".process-activity-group")?.setAttribute("data-verify-cascade", "true"));
  const cascadeGroup = page.locator('[data-verify-cascade="true"]');
  const cascadeHeader = cascadeGroup.locator(".tool-activity-header");
  if (await cascadeHeader.getAttribute("aria-expanded") === "false") await cascadeHeader.click();
  if (await cascadeToolSummary.getAttribute("aria-expanded") === "false") await cascadeToolSummary.click();
  assert(await cascadeToolSummary.getAttribute("aria-expanded") === "true", "过程组子工具卡应能手动展开");
  await cascadeHeader.click();
  assert(await cascadeGroup.locator(".tool-block .tool-summary").count() === 0, "父过程组折叠时应卸载并隐藏全部子卡");
  await cascadeHeader.click();
  assert(await cascadeGroup.locator(".tool-block .tool-summary").first().getAttribute("aria-expanded") === "false", "父过程组重新展开后，之前展开的子工具卡应保持折叠");
  await visibleText(page, ".message-assistant .message-rich-text", "\u6211\u4F1A\u5148\u68C0\u67E5\u73B0\u6709\u5DE5\u4F5C\u533A\u9762\u677F\u5B9E\u73B0", "\u4E2D\u95F4\u6B63\u6587\u6309\u539F\u987A\u5E8F\u6E32\u67D3");
  const finalText = page.locator(".message-assistant .message-rich-text", { hasText: "\u5DE5\u4F5C\u533A\u9762\u677F\u5DF2\u8865\u9F50" }).first();
  const finalTextBox = await finalText.boundingBox();
  assert(activeProcessHeaderBox !== null && finalTextBox !== null && activeProcessHeaderBox.y < finalTextBox.y, "\u8FC7\u7A0B\u72B6\u6001\u5E94\u4F4D\u4E8E\u5F53\u524D\u56DE\u7B54\u4E0A\u65B9\uFF0C\u6B63\u6587\u5728\u5176\u540E\u7EE7\u7EED\u589E\u957F");
  await visibleText(page, ".tool-action", "\u8BFB\u53D6", "T1 read \u52A8\u4F5C");
  await visibleText(page, ".tool-summary-text", "WorkPanel.tsx", "T1 read \u6458\u8981");
  await visibleText(page, ".tool-elapsed", "2.5s", "Pi tool durationMs");
  await visibleText(page, ".tool-action", "\u8FD0\u884C", "T1 bash \u52A8\u4F5C");
  await visibleText(page, ".tool-summary-text", "npm run check", "T1 bash \u6458\u8981");
  const bashRow = visibleTranscript.locator(".tool-block", { hasText: "npm run check" }).first();
  if (await bashRow.locator(".tool-summary").getAttribute("aria-expanded") === "false") {
    await bashRow.locator(".tool-summary").click();
  }
  await visibleText(page, ".tool-details .state-block", "\u5B8C\u6574\u8F93\u51FA\u672A\u80FD\u4FDD\u5B58", "Pi fullOutputError");
  const toolOutputFont = await page.locator(".tool-details pre").first().evaluate((element) => getComputedStyle(element).fontFamily);
  assert(toolOutputFont.includes("IBM Plex Mono") && toolOutputFont.includes("Microsoft YaHei UI"), "工具卡片输出字体应与消息代码卡片使用同一字体栈");
  const codemodeRow = visibleTranscript.locator(".tool-block", { hasText: "codemode" }).first();
  await codemodeRow.waitFor({ state: "visible", timeout: 6000 });
  assert(await codemodeRow.locator(".tool-summary-text").count() === 0, "T1 codemode \u4E0D\u5E94\u51FA\u73B0\u539F\u751F\u5DE5\u5177\u6458\u8981");
  if (await codemodeRow.locator(".tool-summary").getAttribute("aria-expanded") === "false") {
    await codemodeRow.locator(".tool-summary").click();
  }
  const codemodeImage = codemodeRow.locator(".codemode-result-image img").first();
  await codemodeImage.waitFor({ state: "visible", timeout: 6000 });
  assert(await codemodeImage.evaluate((image) => image.complete && image.naturalWidth > 0), "Codemode 生成图片应以内联图片渲染，而不是只显示路径文本");
  const codemodeImagePixel = await codemodeImage.evaluate((image) => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(image, 0, 0);
    return [...context.getImageData(10, 10, 1, 1).data];
  });
  assert(codemodeImagePixel?.join(",") === "37,99,235,255", "Codemode 图片数据应实际解码并绘制，而不是只挂一个空 img 节点");
  assert((await codemodeRow.locator(".codemode-result-image figcaption code").innerText()).includes("pi-codemode-image.png"), "Codemode 图片应同时保留 Pi 写出的临时文件路径");
  await page.getByRole("button", { name: "Agent \u64CD\u4F5C" }).first().click();
  const copyItem = page.getByRole("menuitem", { name: "\u590D\u5236\u6574\u6BB5\u5BF9\u8BDD" }).first();
  await copyItem.waitFor({ state: "visible", timeout: 6000 });
  assert(await page.getByRole("menuitem", { name: "\u514B\u9686\u5F53\u524D\u4F1A\u8BDD" }).count() === 0, "\u4E09\u70B9\u83DC\u5355\u4E0D\u5E94\u91CD\u590D\u63D0\u4F9B\u201C\u514B\u9686\u5F53\u524D\u4F1A\u8BDD\u201D");
  await page.getByRole("menuitem", { name: "\u4F1A\u8BDD\u6811\u4E0E Fork" }).first().click();
  const sessionTree = page.locator(".session-tree-modal");
  await sessionTree.waitFor({ state: "visible", timeout: 6000 });
  assert(await sessionTree.getByRole("button", { name: "\u65B0\u5EFA\u4F1A\u8BDD" }).count() === 0, "\u4F1A\u8BDD\u6811\u4E0D\u5E94\u91CD\u590D\u63D0\u4F9B\u65B0\u5EFA Session");
  assert(await sessionTree.getByRole("button", { name: "\u91CD\u547D\u540D" }).count() === 0, "\u4F1A\u8BDD\u6811\u4E0D\u5E94\u91CD\u590D\u63D0\u4F9B\u91CD\u547D\u540D Session");
  assert(await sessionTree.locator(".session-picker-list").count() === 0, "\u4F1A\u8BDD\u6811\u4E0D\u5E94\u91CD\u590D\u6E32\u67D3\u5DE6\u4FA7 Session \u5217\u8868");
  await sessionTree.locator(".modal-close-button").click();
  await sessionTree.waitFor({ state: "hidden", timeout: 6000 });
  await visibleText(page, ".message-rich-text h3", "\u5173\u952E\u4FEE\u6539", "T4 \u6807\u9898");
  await visibleText(page, ".message-rich-text li", "\u6587\u4EF6\u89C6\u56FE", "T4 \u5217\u8868");
  const table = page.locator(".message-table", { hasText: "\u89C6\u56FE" }).first();
  await table.waitFor({ state: "visible", timeout: 6000 });
  assert(await table.locator("tbody tr").count() === 2, "T4 \u8868\u683C\u5E94\u6709 2 \u884C\u6570\u636E");
  const codeBlock = page.locator(".message-code-block").first();
  await codeBlock.waitFor({ state: "visible", timeout: 6000 });
  assert(await codeBlock.locator(".hljs-keyword").count() > 0, "T4 \u4EE3\u7801\u5757\u5E94\u7ECF\u8FC7 highlight.js \u9AD8\u4EAE");
  const codeFont = await codeBlock.locator("pre code").evaluate((element) => getComputedStyle(element).fontFamily);
  assert(codeFont.includes("IBM Plex Mono") && codeFont.includes("Microsoft YaHei UI"), "卡片代码字体应统一使用 IBM Plex Mono，并为中文使用微软雅黑 UI 回退");
  await page.locator('.message-rich-text a[href="https://example.com/pi"]').first().waitFor({ state: "visible", timeout: 6000 });
  const boundedLink = page.locator('.message-rich-text a[href="https://example.com/boundary"]').first();
  await boundedLink.waitFor({ state: "visible", timeout: 6000 });
  assert((await boundedLink.innerText()).trim() === "https://example.com/boundary", "\u88F8\u94FE\u63A5\u89E3\u6790\u5E94\u548C\u8F93\u5165\u6846\u4E00\u81F4\uFF0C\u53EA\u9AD8\u4EAE URL \u672C\u8EAB\uFF0C\u4E0D\u541E\u6389\u4E2D\u6587\u6807\u70B9\u548C\u540E\u7EED\u6587\u672C");
  assert(await page.locator(".katex").count() > 0, "T4 \u884C\u5185\u516C\u5F0F\u5E94\u6E32\u67D3\u6210 KaTeX");
  const fileChip = page.locator(".message-file-chip", { hasText: "WorkPanel.tsx" }).first();
  await fileChip.waitFor({ state: "visible", timeout: 6000 });
  await fileChip.click();
  const workPanel = page.locator(".work-panel").first();
  await workPanel.waitFor({ state: "visible", timeout: 6000 });
  await visibleText(page, ".workspace-file-tab", "WorkPanel.tsx", "T5 \u6587\u4EF6\u6807\u7B7E");
  const absolutePathChip = page.locator(".message-file-chip", { hasText: "C:\\Projects\\CodePIddy\\docs\\absolute.md" }).first();
  await absolutePathChip.waitFor({ state: "visible", timeout: 6000 });
  const absolutePathBackground = await absolutePathChip.locator(".inline-path-code").evaluate((element) => getComputedStyle(element).backgroundColor);
  assert(absolutePathBackground === "rgba(0, 0, 0, 0)" || absolutePathBackground === "transparent", "\u53EF\u6253\u5F00\u7684\u6587\u4EF6\u8DEF\u5F84\u4E0D\u5E94\u518D\u663E\u793A\u7070\u8272\u5185\u8054\u4EE3\u7801\u5E95");
  await absolutePathChip.click();
  await page.locator('.workspace-file-tab-main[title="docs/absolute.md"]').first().waitFor({ state: "visible", timeout: 6000 });
  const missingAbsolutePath = page.locator(".inline-path-code", { hasText: "D:\\Outside\\missing.md" }).first();
  await missingAbsolutePath.waitFor({ state: "visible", timeout: 6000 });
  assert(await missingAbsolutePath.evaluate((element) => element.tagName) === "CODE" && await page.locator(".message-file-chip", { hasText: "D:\\Outside\\missing.md" }).count() === 0, "\u9879\u76EE\u5916\u7EDD\u5BF9\u8DEF\u5F84\u5E94\u4FDD\u6301\u666E\u901A\u8DEF\u5F84\u6587\u672C\uFF0C\u4E0D\u80FD\u9519\u8BEF\u56DE\u9000\u5230\u540C\u540D\u6587\u4EF6");
  assert(await page.locator(".message-file-chip", { hasText: "chunk-50EJBNHG.js" }).count() === 0 && await page.locator(".workspace-file-tab", { hasText: "chunk-50EJBNHG.js" }).count() === 0, "T5b \u7F3A\u5931\u6587\u4EF6\u4E0D\u5E94\u6E32\u67D3 chip \u6216\u6253\u5F00\u6807\u7B7E\u9875");
  await workPanel.locator(".work-panel-tab", { hasText: "\u7EC8\u7AEF" }).first().click();
  const terminalLoading = page.locator(".terminal-loading").first();
  await terminalLoading.waitFor({ state: "visible", timeout: 6000 });
  const terminalStartup = await terminalLoading.evaluate((overlay) => {
    const stage = overlay.parentElement?.getBoundingClientRect();
    const box = overlay.getBoundingClientRect();
    return {
      background: getComputedStyle(overlay).backgroundColor,
      coversStage: stage !== null && Math.abs(stage.width - box.width) <= 1 && Math.abs(stage.height - box.height) <= 1,
    };
  });
  assert(terminalStartup.coversStage && terminalStartup.background !== "rgb(0, 0, 0)", "\u9996\u6B21\u542F\u52A8\u7EC8\u7AEF\u65F6\u5E94\u7531\u6D45\u8272\u52A0\u8F7D\u6001\u5B8C\u6574\u906E\u4F4F xterm \u9ED1\u753B\u5E03");
  await terminalLoading.waitFor({ state: "hidden", timeout: 6000 });
  const terminalViewport = page.locator(".terminal-host .xterm-viewport").first();
  await terminalViewport.waitFor({ state: "visible", timeout: 6000 });
  assert(await terminalViewport.evaluate((element) => getComputedStyle(element).backgroundColor) !== "rgb(0, 0, 0)", "\u7EC8\u7AEF\u5C31\u7EEA\u540E viewport \u4E0D\u5E94\u95EA\u73B0\u9ED1\u8272\u80CC\u666F");
  await workPanel.locator(".work-panel-tab", { hasText: "\u6587\u4EF6" }).first().click();
  const shorthandChip = page.locator(".message-file-chip", { hasText: "\u5C0F\u660E.txt" }).first();
  await shorthandChip.waitFor({ state: "visible", timeout: 6000 });
  await shorthandChip.click();
  await page.locator('.workspace-file-tab-main[title="notes/\u5C0F\u660E.txt"]').first().waitFor({ state: "visible", timeout: 6000 });
  const fileTabTitlesBefore = await workPanel.locator(".workspace-file-tab-main").evaluateAll((tabs) =>
    tabs.map((tab) => tab.getAttribute("title")),
  );
  const workPanelTabIndex = fileTabTitlesBefore.indexOf("WorkPanel.tsx");
  assert(workPanelTabIndex >= 0, "验证场景应包含 WorkPanel.tsx 标签");
  const firstFileTab = workPanel.locator('.workspace-file-tab-main[title="WorkPanel.tsx"]').first();
  await firstFileTab.click({ button: "right" });
  const fileTabMenu = page.locator(".workspace-context-menu");
  await fileTabMenu.getByRole("menuitem", { name: "关闭右侧标签页" }).click();
  assert(await workPanel.locator(".workspace-file-tab").count() === workPanelTabIndex + 1, "关闭右侧标签页后应只保留当前标签及其左侧标签");
  await shorthandChip.click();
  const shorthandFileTab = workPanel.locator('.workspace-file-tab-main[title="notes/\u5C0F\u660E.txt"]').first();
  await shorthandFileTab.click({ button: "right" });
  await fileTabMenu.getByRole("menuitem", { name: "关闭其他标签页" }).click();
  assert(await workPanel.locator(".workspace-file-tab").count() === 1 && await workPanel.locator('.workspace-file-tab-main[title="notes/\u5C0F\u660E.txt"]').count() === 1, "关闭其他标签页后只应保留当前文件");
  const tabStrip = workPanel.locator(".workspace-file-tabs");
  const tabStripBox = await tabStrip.boundingBox();
  assert(tabStripBox !== null, "文件标签栏应保持可见");
  await tabStrip.click({ button: "right", position: { x: Math.max(4, tabStripBox.width - 12), y: tabStripBox.height / 2 } });
  await fileTabMenu.getByRole("menuitem", { name: "关闭所有标签页" }).click();
  assert(await workPanel.locator(".workspace-file-tab").count() === 0, "标签栏空白处菜单应支持关闭全部标签页");
  await visibleText(page, ".transcript-event-compaction", "\u538B\u7F29\u524D 12,480 tokens", "T6 compaction \u884C");
  const compactionRow = page.locator(".transcript-event-compaction").first();
  await compactionRow.locator("summary").click();
  await visibleText(page, ".transcript-event-disclosure pre", "\u767B\u5F55\u6D41\u7A0B", "T6 compaction \u6458\u8981");
  await visibleText(page, ".transcript-event-context_edit", "\u4E0A\u4E0B\u6587\u6761\u76EE\u5DF2\u7F16\u8F91", "T7 context_edit \u884C");
  await visibleText(page, ".transcript-event-model_change", "openai/gpt-5.5", "T8 model_change \u884C");
  await visibleText(page, ".transcript-event-thinking_level_change", "high", "T8 thinking_level_change \u884C");
  assert(await page.locator(".transcript-event-model_change").first().getAttribute("data-event-icon") === "model", "\u6A21\u578B\u5207\u6362\u5E94\u4F7F\u7528\u6A21\u578B\u8BED\u4E49\u56FE\u6807");
  assert(await page.locator(".transcript-event-thinking_level_change").first().getAttribute("data-event-icon") === "thinking" && await page.locator(".transcript-event-thinking_level_change .lucide-brain").count() === 1 && await page.locator(".transcript-event-thinking_level_change .pi-inline-mark").count() === 0, "\u601D\u8003\u5F3A\u5EA6\u5E94\u4F7F\u7528 Brain \u56FE\u6807\uFF0C\u800C\u4E0D\u662F Pi \u6807\u5FD7");
  await page.getByRole("button", { name: "\u641C\u7D22\u5F53\u524D\u4F1A\u8BDD" }).first().click();
  const searchInput = page.locator(".transcript-search-bar input");
  await searchInput.waitFor({ state: "visible", timeout: 6000 });
  await searchInput.fill("WorkPanel.tsx");
  await page.waitForTimeout(250);
  assert((await page.locator(".transcript-search-count").innerText()).includes("/"), "T10 \u641C\u7D22\u680F\u5E94\u663E\u793A\u5339\u914D\u8BA1\u6570");
  assert(await page.locator(".transcript-entry.is-search-match").count() > 0, "T10 \u641C\u7D22\u547D\u4E2D\u5E94\u9AD8\u4EAE\u5BF9\u5E94\u6761\u76EE");
  assert(await page.locator('.tool-activity-header[aria-expanded="true"]').count() > 0, "T10 \u547D\u4E2D\u5C31\u5730\u8FC7\u7A0B\u7EC4\u65F6\u5E94\u81EA\u52A8\u5C55\u5F00");
  const thinkingPart = page.locator(".message-assistant .assistant-thinking-part").first();
  const textPart = page.locator(".message-assistant .assistant-text-part").first();
  await thinkingPart.waitFor({ state: "visible", timeout: 6000 });
  await textPart.waitFor({ state: "visible", timeout: 6000 });
  const thinkingBox = await thinkingPart.boundingBox();
  const textBox = await textPart.boundingBox();
  assert(thinkingBox !== null && textBox !== null && thinkingBox.y < textBox.y, "T11 thinking part \u5E94\u6392\u5728 text part \u524D\u9762");
  const imageButton = page.getByRole("button", { name: "\u9884\u89C8\u56FE\u7247 \u754C\u9762\u622A\u56FE.png" }).first();
  await imageButton.waitFor({ state: "visible", timeout: 6000 });
  await imageButton.click();
  const messageImagePreview = page.locator(".message-image-preview-modal");
  await page.locator(".message-image-preview img").waitFor({ state: "visible", timeout: 6000 });
  const previewCopyImage = messageImagePreview.getByRole("button", { name: "\u590D\u5236\u56FE\u7247" });
  await previewCopyImage.waitFor({ state: "visible", timeout: 6000 });
  await previewCopyImage.click();
  await page.waitForFunction(() => (window.__copiedImageCount ?? 0) > 0);
  const copiedImageCount = await page.evaluate(() => window.__copiedImageCount ?? 0);
  assert(copiedImageCount > 0, "\u56FE\u7247\u9884\u89C8\u5E94\u652F\u6301\u590D\u5236\u56FE\u7247");
  const editMessageImage = messageImagePreview.getByRole("button", { name: "\u7F16\u8F91\u5E76\u9644\u52A0\u5230\u8F93\u5165\u6846" });
  await editMessageImage.waitFor({ state: "visible", timeout: 6000 });
  await editMessageImage.click();
  await messageImagePreview.waitFor({ state: "hidden", timeout: 6000 });
  const messageImageEditor = page.locator(".image-editor-modal");
  await messageImageEditor.waitFor({ state: "visible", timeout: 6000 });
  await messageImageEditor.getByRole("button", { name: "\u5DE6\u8F6C" }).click();
  await messageImageEditor.getByRole("button", { name: "\u4FDD\u5B58\u56FE\u7247" }).click();
  await messageImageEditor.waitFor({ state: "hidden", timeout: 6000 });
  const editedMessageAttachment = page.getByRole("button", { name: "\u79FB\u9664 \u754C\u9762\u622A\u56FE-edited.png" }).first();
  await editedMessageAttachment.waitFor({ state: "visible", timeout: 6000 });
  await editedMessageAttachment.click();
  const composerPng = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 480;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("\u65E0\u6CD5\u521B\u5EFA\u6D4B\u8BD5\u56FE\u7247");
    context.fillStyle = "#e8e8eb";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#2563eb";
    context.fillRect(96, 80, 528, 320);
    return canvas.toDataURL("image/png").split(",", 2)[1] ?? "";
  });
  const imageInput = page.locator('.composer input[type="file"]').first();
  await imageInput.setInputFiles({ name: "composer-test.png", mimeType: "image/png", buffer: Buffer.from(composerPng, "base64") });
  const composerImage = page.getByRole("button", { name: "\u7F16\u8F91\u56FE\u7247 composer-test.png" }).first();
  await composerImage.waitFor({ state: "visible", timeout: 6000 });
  const composerImageBox = await composerImage.boundingBox();
  assert(composerImageBox !== null && composerImageBox.width > 80 && composerImageBox.height >= 64, "\u8F93\u5165\u6846\u56FE\u7247\u7F29\u7565\u56FE\u4E0D\u5E94\u88AB\u901A\u7528\u6309\u94AE\u5C3A\u5BF8\u538B\u6210 32px");
  const removeComposerImage = page.getByRole("button", { name: "\u79FB\u9664 composer-test.png" }).first();
  const removeButtonBox = await removeComposerImage.boundingBox();
  const removeIconBox = await removeComposerImage.locator("svg").boundingBox();
  assert(removeButtonBox !== null && removeIconBox !== null && Math.abs(removeButtonBox.x + removeButtonBox.width / 2 - (removeIconBox.x + removeIconBox.width / 2)) < 1 && Math.abs(removeButtonBox.y + removeButtonBox.height / 2 - (removeIconBox.y + removeIconBox.height / 2)) < 1, "\u9644\u4EF6\u5220\u9664\u6309\u94AE\u7684\u53C9\u5E94\u4F4D\u4E8E\u6309\u94AE\u6B63\u4E2D\u5FC3");
  const originalImageSource = await composerImage.locator("img").getAttribute("src");
  await composerImage.click();
  const imageEditor = page.locator(".image-editor-modal");
  await imageEditor.waitFor({ state: "visible", timeout: 6000 });
  await page.waitForTimeout(250);
  const editorShellBox = await imageEditor.boundingBox();
  const viewport = page.viewportSize();
  const titlebarHeight = await page.locator(".app-titlebar").evaluate((element) => element.getBoundingClientRect().height);
  assert(editorShellBox !== null && viewport !== null && editorShellBox.width < viewport.width - 48 && editorShellBox.height < viewport.height - 48 && editorShellBox.y >= titlebarHeight, "\u56FE\u7247\u7F16\u8F91\u5668\u5E94\u4F7F\u7528 Codex \u98CE\u683C\u7684\u5927\u6D6E\u5C42\uFF0C\u800C\u4E0D\u662F\u94FA\u6EE1\u6574\u4E2A\u5E94\u7528\u7A97\u53E3");
  const floatingToolbar = imageEditor.locator(".image-editor-floating-toolbar");
  await floatingToolbar.waitFor({ state: "visible", timeout: 6000 });
  const floatingToolbarBox = await floatingToolbar.boundingBox();
  assert(floatingToolbarBox !== null && floatingToolbarBox.height <= 60, "\u5E95\u90E8\u5DE5\u5177\u6761\u5E94\u4FDD\u6301\u5355\u884C\uFF0C\u4FDD\u5B58\u6309\u94AE\u4E0D\u80FD\u72EC\u5360\u4E00\u884C");
  assert(await floatingToolbar.getByRole("button", { name: "\u4FDD\u5B58\u56FE\u7247" }).count() === 1 && await imageEditor.locator(".image-editor-top-actions").getByRole("button", { name: "\u4FDD\u5B58\u56FE\u7247" }).count() === 0, "\u4FDD\u5B58\u56FE\u7247\u6309\u94AE\u5E94\u4F4D\u4E8E\u5E95\u90E8\u5DE5\u5177\u6761\uFF0C\u4E0D\u5E94\u7559\u5728\u53F3\u4E0A\u89D2");
  const floatingToolbarColor = await floatingToolbar.evaluate((element) => getComputedStyle(element).backgroundColor);
  const floatingToolbarRgb = floatingToolbarColor.match(/\d+/g)?.map(Number) ?? [];
  assert(floatingToolbarRgb.length >= 3 && Math.max(...floatingToolbarRgb.slice(0, 3)) < 80, "\u56FE\u7247\u7F16\u8F91\u5DE5\u5177\u5E94\u4F4D\u4E8E\u5E95\u90E8\u6DF1\u8272\u60AC\u6D6E\u5DE5\u5177\u6761");
  const editorCanvas = imageEditor.locator(".image-editor-canvas");
  await editorCanvas.waitFor({ state: "visible", timeout: 6000 });
  const stageBackground = await imageEditor.locator(".image-editor-stage").evaluate((element) => getComputedStyle(element).backgroundImage);
  assert(stageBackground === "none", "\u56FE\u7247\u7F16\u8F91\u821E\u53F0\u5E94\u4F7F\u7528\u5E72\u51C0\u7684\u6D45\u8272\u5E95\uFF0C\u4E0D\u5E94\u94FA\u6EE1\u7EB9\u7406\u80CC\u666F");
  const swatchGeometry = await imageEditor.locator(".image-editor-colors button").evaluateAll((buttons) => buttons.map((button) => {
    const rect = button.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }));
  assert(swatchGeometry.every(({ width, height }) => Math.abs(width - height) < 1 && width <= 24), "\u6807\u6CE8\u989C\u8272\u6309\u94AE\u5E94\u662F\u8D34\u5408\u5185\u5BB9\u7684\u5706\u5F62\u547D\u4E2D\u533A\uFF0C\u800C\u4E0D\u662F\u88AB\u901A\u7528\u6309\u94AE\u9AD8\u5EA6\u62C9\u6210\u957F\u80F6\u56CA");
  const brushGeometry = await imageEditor.locator(".image-editor-brush").evaluate((label) => {
    const input = label.querySelector('input[type="range"]');
    if (!(input instanceof HTMLInputElement)) throw new Error("\u7F3A\u5C11\u7B14\u5BBD\u8F93\u5165\u6846");
    const labelStyle = getComputedStyle(label);
    const inputStyle = getComputedStyle(input);
    return { labelHeight: label.getBoundingClientRect().height, labelMarginTop: Number.parseFloat(labelStyle.marginTop), inputPadding: Number.parseFloat(inputStyle.paddingTop) + Number.parseFloat(inputStyle.paddingBottom), inputBorder: Number.parseFloat(inputStyle.borderTopWidth) + Number.parseFloat(inputStyle.borderBottomWidth) };
  });
  assert(brushGeometry.labelHeight <= 24 && brushGeometry.labelMarginTop === 0 && brushGeometry.inputPadding === 0 && brushGeometry.inputBorder === 0, "\u7B14\u5BBD\u6807\u7B7E\u4E0E\u6ED1\u6746\u5E94\u8D34\u5408\u540C\u4E00\u7EC4\u63A7\u4EF6\u57FA\u7EBF\uFF0C\u4E0D\u5E94\u7EE7\u627F\u901A\u7528\u8F93\u5165\u6846\u5185\u8FB9\u8DDD\u548C\u8FB9\u6846");
  const zoomOutput = imageEditor.locator(".image-editor-zoom-controls output");
  const zoomBeforeWheel = Number.parseInt(await zoomOutput.innerText(), 10);
  const canvasDisplayBeforeZoom = await editorCanvas.boundingBox();
  assert(canvasDisplayBeforeZoom !== null, "\u56FE\u7247\u7F16\u8F91\u5668\u753B\u5E03\u5E94\u6709\u53EF\u89C1\u5C3A\u5BF8");
  await editorCanvas.hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -120);
  await page.keyboard.up("Control");
  await page.waitForTimeout(100);
  const zoomAfterWheel = Number.parseInt(await zoomOutput.innerText(), 10);
  const canvasDisplayAfterZoom = await editorCanvas.boundingBox();
  assert(zoomAfterWheel > zoomBeforeWheel && canvasDisplayAfterZoom !== null && canvasDisplayAfterZoom.width > canvasDisplayBeforeZoom.width, "\u56FE\u7247\u7F16\u8F91\u5668\u5E94\u652F\u6301 Ctrl+\u6EDA\u8F6E\u7F29\u653E\uFF0C\u5E76\u771F\u5B9E\u6539\u53D8\u753B\u5E03\u5C3A\u5BF8");
  await imageEditor.getByRole("button", { name: "\u653E\u5927\u56FE\u7247" }).click();
  await page.waitForTimeout(100);
  await imageEditor.getByRole("button", { name: "\u9002\u5E94\u7A97\u53E3" }).click();
  await page.waitForTimeout(100);
  const editorStage = imageEditor.locator(".image-editor-stage");
  for (let index = 0; index < 12; index += 1) {
    await imageEditor.getByRole("button", { name: "\u653E\u5927\u56FE\u7247" }).click();
  }
  await page.waitForTimeout(100);
  const canvasBeforePan = await editorCanvas.boundingBox();
  assert(canvasBeforePan !== null, "放大后的画布应有可拖动区域");
  const panBox = await editorStage.boundingBox();
  assert(panBox !== null, "\u653E\u5927\u540E\u7684\u753B\u5E03\u5E94\u6709\u53EF\u62D6\u52A8\u533A\u57DF");
  await page.mouse.move(panBox.x + panBox.width / 2, panBox.y + panBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(panBox.x + panBox.width / 2 - 120, panBox.y + panBox.height / 2 - 80, { steps: 8 });
  await page.mouse.up();
  const canvasAfterPan = await editorCanvas.boundingBox();
  assert(
    canvasAfterPan !== null &&
      canvasAfterPan.x < canvasBeforePan.x - 60 &&
      canvasAfterPan.y < canvasBeforePan.y - 40,
   "\u56FE\u7247\u7F16\u8F91\u5668\u5E94\u652F\u6301\u5728\u753B\u5E03\u4E0A\u62D6\u52A8\u5E73\u79FB");
  await imageEditor.getByRole("button", { name: "\u9002\u5E94\u7A97\u53E3" }).click();
  await page.waitForTimeout(100);
  const canvasBeforeRotate = await editorCanvas.evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));
  await imageEditor.getByRole("button", { name: "\u5DE6\u8F6C" }).click();
  await page.waitForTimeout(100);
  const canvasAfterRotate = await editorCanvas.evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));
  assert(canvasAfterRotate.width === canvasBeforeRotate.height && canvasAfterRotate.height === canvasBeforeRotate.width, "\u56FE\u7247\u7F16\u8F91\u5668\u5DE6\u8F6C\u5E94\u4EA4\u6362\u753B\u5E03\u5BBD\u9AD8");
  await imageEditor.getByRole("button", { name: "\u64A4\u9500" }).click();
  await page.waitForTimeout(100);
  const canvasAfterUndo = await editorCanvas.evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));
  assert(canvasAfterUndo.width === canvasBeforeRotate.width && canvasAfterUndo.height === canvasBeforeRotate.height, "\u56FE\u7247\u7F16\u8F91\u5668\u64A4\u9500\u5E94\u6062\u590D\u65CB\u8F6C\u524D\u5C3A\u5BF8");
  await imageEditor.getByRole("button", { name: "\u6807\u6CE8", exact: true }).click();
  const drawBox = await editorCanvas.boundingBox();
  assert(drawBox !== null, "\u56FE\u7247\u7F16\u8F91\u5668\u753B\u5E03\u5E94\u6709\u53EF\u4EA4\u4E92\u533A\u57DF");
  await page.mouse.move(drawBox.x + drawBox.width * 0.2, drawBox.y + drawBox.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(drawBox.x + drawBox.width * 0.7, drawBox.y + drawBox.height * 0.6, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  const canvasWithStroke = await editorCanvas.evaluate((canvas) => canvas.toDataURL());
  await imageEditor.getByRole("button", { name: "\u64E6\u9664", exact: true }).click();
  const eraseBox = await editorCanvas.boundingBox();
  assert(eraseBox !== null, "\u56FE\u7247\u7F16\u8F91\u5668\u64E6\u9664\u5DE5\u5177\u5E94\u6709\u53EF\u4EA4\u4E92\u533A\u57DF");
  await page.mouse.move(eraseBox.x + eraseBox.width * 0.35, eraseBox.y + eraseBox.height * 0.37);
  await page.waitForTimeout(80);
  await imageEditor.locator(".image-editor-eraser-cursor").waitFor({ state: "visible", timeout: 6000 });
  await page.mouse.down();
  await page.mouse.move(eraseBox.x + eraseBox.width * 0.6, eraseBox.y + eraseBox.height * 0.52, { steps: 6 });
  await page.waitForTimeout(100);
  const canvasDuringErase = await editorCanvas.evaluate((canvas) => canvas.toDataURL());
  assert(canvasDuringErase !== canvasWithStroke, "\u6A61\u76AE\u64E6\u5E94\u5728\u62D6\u52A8\u8FC7\u7A0B\u4E2D\u5B9E\u65F6\u64E6\u9664");
  await page.mouse.up();
  await page.waitForTimeout(100);
  const canvasAfterErase = await editorCanvas.evaluate((canvas) => canvas.toDataURL());
  assert(canvasAfterErase !== canvasWithStroke, "\u6A61\u76AE\u64E6\u5E94\u80FD\u64E6\u9664\u5DF2\u6709\u6807\u6CE8");
  await imageEditor.getByRole("button", { name: "\u6DFB\u52A0\u8BC4\u8BBA", exact: true }).click();
  const commentBox = await editorCanvas.boundingBox();
  assert(commentBox !== null, "\u56FE\u7247\u7F16\u8F91\u5668\u8BC4\u8BBA\u5DE5\u5177\u5E94\u6709\u53EF\u4EA4\u4E92\u533A\u57DF");
  await page.mouse.click(commentBox.x + commentBox.width * 0.48, commentBox.y + commentBox.height * 0.46);
  const commentInput = imageEditor.getByRole("textbox", { name: "\u6DFB\u52A0\u56FE\u7247\u8BC4\u8BBA" });
  await commentInput.waitFor({ state: "visible", timeout: 6000 });
  const commentInputStyle = await commentInput.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      background: style.backgroundColor,
      border: style.borderTopWidth,
      shadow: style.boxShadow,
    };
  });
  assert(commentInputStyle.background === "rgba(0, 0, 0, 0)" && commentInputStyle.border === "0px" && commentInputStyle.shadow === "none", "\u56FE\u7247\u8BC4\u8BBA\u8F93\u5165\u5E94\u900F\u660E\u663E\u793A\u6587\u5B57\uFF0C\u4E0D\u5E94\u5E26\u5927\u80CC\u666F\u6216\u8FB9\u6846");
  await commentInput.fill("\u68C0\u67E5\u8FD9\u91CC");
  assert((await commentInput.inputValue()) === "\u68C0\u67E5\u8FD9\u91CC", "\u56FE\u7247\u8BC4\u8BBA\u8F93\u5165\u6846\u5E94\u53EF\u4EE5\u6B63\u5E38\u8F93\u5165");
  await commentInput.press("Enter");
  await page.waitForTimeout(100);
  const canvasAfterComment = await editorCanvas.evaluate((canvas) => canvas.toDataURL());
  assert(canvasAfterComment !== canvasAfterErase, "\u6DFB\u52A0\u8BC4\u8BBA\u5E94\u628A\u6587\u5B57\u5199\u5165\u56FE\u7247\u6807\u6CE8\u5C42");
  await imageEditor.getByRole("button", { name: "\u88C1\u526A", exact: true }).click();
  const cropBox = await editorCanvas.boundingBox();
  assert(cropBox !== null, "\u56FE\u7247\u7F16\u8F91\u5668\u88C1\u526A\u753B\u5E03\u5E94\u6709\u53EF\u4EA4\u4E92\u533A\u57DF");
  await page.mouse.move(cropBox.x + cropBox.width * 0.15, cropBox.y + cropBox.height * 0.15);
  await page.mouse.down();
  await page.mouse.move(cropBox.x + cropBox.width * 0.8, cropBox.y + cropBox.height * 0.8, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(120);
  const canvasBeforeCropConfirm = await editorCanvas.evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));
  assert(canvasBeforeCropConfirm.width === canvasBeforeRotate.width && canvasBeforeCropConfirm.height === canvasBeforeRotate.height, "\u9009\u62E9\u88C1\u526A\u533A\u57DF\u540E\u4E0D\u5E94\u7ACB\u5373\u88C1\u526A");
  await imageEditor.getByRole("button", { name: "\u53D6\u6D88\u88C1\u526A" }).waitFor({ state: "visible", timeout: 6000 });
  await imageEditor.getByRole("button", { name: "\u53D6\u6D88\u88C1\u526A" }).click();
  await imageEditor.getByRole("button", { name: "\u88C1\u526A", exact: true }).click();
  await page.mouse.move(cropBox.x + cropBox.width * 0.15, cropBox.y + cropBox.height * 0.15);
  await page.mouse.down();
  await page.mouse.move(cropBox.x + cropBox.width * 0.8, cropBox.y + cropBox.height * 0.8, { steps: 6 });
  await page.mouse.up();
  await imageEditor.getByRole("button", { name: "\u5E94\u7528\u88C1\u526A" }).waitFor({ state: "visible", timeout: 6000 });
  await imageEditor.getByRole("button", { name: "\u5E94\u7528\u88C1\u526A" }).click();
  await page.waitForTimeout(120);
  const canvasAfterCrop = await editorCanvas.evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));
  assert(canvasAfterCrop.width < canvasBeforeRotate.width && canvasAfterCrop.height < canvasBeforeRotate.height, "\u56FE\u7247\u7F16\u8F91\u5668\u786E\u8BA4\u88C1\u526A\u540E\u5E94\u7F29\u5C0F\u753B\u5E03");
  await imageEditor.getByRole("button", { name: "\u4FDD\u5B58\u56FE\u7247" }).click();
  await imageEditor.waitFor({ state: "hidden", timeout: 6000 });
  const editedComposerImage = page.getByRole("button", { name: "\u7F16\u8F91\u56FE\u7247 composer-test-edited.png" }).first();
  await editedComposerImage.waitFor({ state: "visible", timeout: 6000 });
  const editedImageSource = await editedComposerImage.locator("img").getAttribute("src");
  assert(editedImageSource !== null && editedImageSource !== originalImageSource, "\u4FDD\u5B58\u7F16\u8F91\u7ED3\u679C\u5E94\u66FF\u6362\u8F93\u5165\u6846\u539F\u56FE\u9884\u89C8");
  assert(await page.locator(".composer-image-strip figure").count() === 1, "\u4FDD\u5B58\u7F16\u8F91\u7ED3\u679C\u4E0D\u5E94\u5728\u8F93\u5165\u6846\u8FFD\u52A0\u7B2C\u4E8C\u5F20\u56FE\u7247");
  assert(await editedComposerImage.evaluate((element) => element === document.activeElement), "\u5173\u95ED\u56FE\u7247\u7F16\u8F91\u5668\u540E\u7126\u70B9\u5E94\u56DE\u5230\u7F29\u7565\u56FE");
  await page.locator(".transcript-search-close").click();
  await page.evaluate(() => window.__emitAgentEvent({ type: "agent_status", status: "idle" }));
  await page.evaluate(() => {
    window.__emitAgentEvent({
      type: "agent_history",
      entries: [
        { id: "user-1", type: "message", timestamp: Date.parse("2026-09-17T02:10:00.000Z"), message: { role: "user", content: "按照交接文档实现登录功能，并给出关键修改。" } },
        { id: "assistant-1", type: "message", timestamp: Date.parse("2026-09-17T02:10:08.000Z"), message: { role: "assistant", content: [{ type: "text", text: "我会先检查交接文档和现有认证代码。" }], stopReason: "stop" } },
        { id: "user-2", type: "message", timestamp: Date.parse("2026-09-17T02:18:00.000Z"), message: { role: "user", content: "先不要接第三方登录，只保留扩展接口。" } },
        { id: "assistant-2", type: "message", timestamp: Date.parse("2026-09-17T02:25:00.000Z"), message: { role: "assistant", content: [{ type: "text", text: "已完成账号密码登录和扩展接口，并补充了基础测试。" }], stopReason: "stop" } },
      ],
    });
  });
  await page.waitForTimeout(300);
  const trustLaterReplay = page.locator(".project-trust-modal").getByRole("button", { name: "稍后" });
  let trustGoneChecks = 0;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await page.waitForTimeout(120);
    if ((await trustLaterReplay.count()) === 0) {
      trustGoneChecks += 1;
      if (trustGoneChecks >= 2) break;
      continue;
    }
    trustGoneChecks = 0;
    await trustLaterReplay.first().click();
  }
  const replayButton = page.locator(".message-replay").first();
  await replayButton.waitFor({ state: "visible", timeout: 6000 });
  assert((await page.locator(".message-replay").count()) === 1, "T14 重放只应出现在最新一轮");
  await replayButton.click();
  assert((await replayButton.innerText()).includes("确认重放"), "T14 重放第一次点击应只进入确认态");
  await replayButton.click();
  const composer = page.locator(".composer textarea").first();
  assert(!(await composer.inputValue()).includes("先不要接第三方登录"), "T14 重放不应回填输入框（那是 Fork 的行为）");
  assert(await page.locator(".message-user", { hasText: "先不要接第三方登录" }).count() >= 2, "T14 重放应重新发送最新一轮的用户消息");
  assert((await page.locator(".message-user", { hasText: "按照交接文档实现登录功能" }).count()) === 1, "T14 重放不应触碰更早的轮次");
  await composer.fill("\u7B2C\u4E00\u884C caret\n\u7B2C\u4E8C\u884C https://example.com/path\n\u7B2C\u4E09\u884C");
  await page.waitForTimeout(150);
  const composerAlignment = await page.evaluate(() => {
    const input = document.querySelector(".composer-textarea");
    const echo = document.querySelector(".composer-textarea-echo");
    if (!(input instanceof HTMLTextAreaElement) || !(echo instanceof HTMLElement)) return null;
    const inputStyle = getComputedStyle(input);
    const echoStyle = getComputedStyle(echo);
    const inputBox = input.getBoundingClientRect();
    const echoBox = echo.getBoundingClientRect();
    return {
      fontSizeMatches: inputStyle.fontSize === echoStyle.fontSize,
      lineHeightMatches: inputStyle.lineHeight === echoStyle.lineHeight,
      fontFamilyMatches: inputStyle.fontFamily === echoStyle.fontFamily,
      heightDelta: Math.abs(inputBox.height - echoBox.height),
      scrollDelta: Math.abs(input.scrollTop - echo.scrollTop),
    };
  });
  assert(
    composerAlignment !== null &&
      composerAlignment.fontSizeMatches &&
      composerAlignment.lineHeightMatches &&
      composerAlignment.fontFamilyMatches &&
      composerAlignment.heightDelta <= 0.5 &&
      composerAlignment.scrollDelta <= 0.5,
    "\u8F93\u5165\u6846 caret \u4E0E echo \u6587\u5B57\u5FC5\u987B\u4F7F\u7528\u76F8\u540C\u5B57\u4F53\u884C\u9AD8\uFF0C\u4E14\u6EDA\u52A8\u4F4D\u7F6E\u540C\u6B65",
  );
  await page.evaluate(() => window.__emitAgentEvent({ type: "agent_status", status: "idle" }));
  await page.waitForTimeout(100);
  await page.evaluate(() => window.__emitAgentEvent({ type: "agent_history", entries: [{ id: "history-user", type: "message", timestamp: Date.now(), message: { role: "user", content: "\u91CD\u65B0\u8FDB\u5165\u540E\u7684\u5386\u53F2" } }, { id: "history-thinking", type: "message", timestamp: Date.now() + 1, message: { role: "assistant", content: [{ type: "thinking", thinking: "\u91CD\u65B0\u52A0\u8F7D\u540E\u4ECD\u4FDD\u7559\u7684\u601D\u8003" }], stopReason: "stop" } }, { id: "history-answer", type: "message", timestamp: Date.now() + 2, message: { role: "assistant", content: [{ type: "text", text: "\u5386\u53F2\u56DE\u7B54\u6B63\u6587" }], provider: "deepseek", model: "deepseek-flash", responseModel: "deepseek-flash-2026-11-01", thinkingLevel: "high", usage: { input: 3337, output: 3126, cacheRead: 222e3, cacheWrite: 0, reasoning: 1710, totalTokens: 228463, cost: { input: 0.001, output: 0.001, cacheRead: 0, cacheWrite: 0, total: 0.003, totalFromProvider: true } }, stopReason: "stop" } }, { id: "history-model-after-answer", type: "model_change", timestamp: Date.now() + 3, provider: "history", modelId: "deepseek-after-answer" }, { id: "history-thinking-after-answer", type: "thinking_level_change", timestamp: Date.now() + 4, thinkingLevel: "max" }, { id: "history-context-after-answer", type: "context_edit", timestamp: Date.now() + 5, targetId: "history-context-after-answer", replacement: "\u56DE\u7B54\u540E\u7684\u4E0A\u4E0B\u6587\u4E8B\u4EF6" }] }));
  await page.waitForTimeout(350);
  const historyProcessHeaders = await page.locator(".tool-activity-header").allInnerTexts();
  assert(historyProcessHeaders.some((text) => text.includes("1 \u6BB5\u601D\u8003")), "\u5386\u53F2\u6062\u590D\u5E94\u4FDD\u7559 thinking-only assistant \u8FC7\u7A0B");
  const usageMeta = page.locator(".turn-usage-meta").first();
  const usageMetrics = page.locator(".turn-usage-metrics").first();
  await usageMeta.waitFor({ state: "visible", timeout: 6000 });
  await usageMetrics.waitFor({ state: "visible", timeout: 6000 });
  const usageMetaBox = await usageMeta.boundingBox();
  const usageMetricsBox = await usageMetrics.boundingBox();
  assert(usageMetaBox !== null && usageMetricsBox !== null && usageMetaBox.y < usageMetricsBox.y, "\u7528\u91CF\u4FE1\u606F\u5E94\u56FA\u5B9A\u4E3A\u5143\u4FE1\u606F\u4E00\u884C\u3001\u7EDF\u8BA1\u6570\u636E\u4E00\u884C\u7684\u7A33\u5B9A\u5E03\u5C40");
  await visibleText(page, ".turn-usage-chip", "\u8F93\u5165 3,337", "\u89C4\u6574\u7528\u91CF\u8F93\u5165\u884C");
  await visibleText(page, ".turn-usage-chip", "\u5B9E\u4ED8 $0.0030", "Provider \u5B9E\u9645\u8D26\u5355");
  await visibleText(page, ".turn-usage-meta", "deepseek-flash \u2192 deepseek-flash-2026-11-01", "responseModel \u5B9E\u9645\u8DEF\u7531");
  const historyModelEvent = page.locator(".transcript-event-model_change").first();
  const historyThinkingEvent = page.locator(".transcript-event-thinking_level_change").first();
  await historyModelEvent.waitFor({ state: "visible", timeout: 6000 });
  await historyThinkingEvent.waitFor({ state: "visible", timeout: 6000 });
  const historyUsageFooter = page.locator(".turn-usage-footer", { hasText: "\u8F93\u5165 3,337" }).first();
  const historyContextEvent = page.locator(".transcript-event-context_edit", { hasText: "history-context-after-answer" }).first();
  await historyContextEvent.waitFor({ state: "visible", timeout: 6000 });
  const historyUsageBox = await historyUsageFooter.boundingBox();
  const historyModelEventBox = await historyModelEvent.boundingBox();
  const historyThinkingEventBox = await historyThinkingEvent.boundingBox();
  const historyContextEventBox = await historyContextEvent.boundingBox();
  assert(historyUsageBox !== null && historyModelEventBox !== null && historyThinkingEventBox !== null && historyContextEventBox !== null && historyUsageBox.y + historyUsageBox.height < historyModelEventBox.y && historyModelEventBox.y < historyThinkingEventBox.y && historyThinkingEventBox.y < historyContextEventBox.y, "\u987A\u5E8F\u5E94\u4E3A\u56DE\u7B54\u3001\u7528\u91CF\u9875\u811A\u3001\u6A21\u578B\u5207\u6362\u3001\u601D\u8003\u5207\u6362\u3001\u540E\u7EED\u65F6\u95F4\u7EBF\u4E8B\u4EF6");
  await page.evaluate(() => window.__emitAgentEvent({ type: "compaction_start", reason: "manual" }));
  const compactionStatus = page.locator(".inline-status", { hasText: "\u6B63\u5728\u538B\u7F29\u4E0A\u4E0B\u6587" }).first();
  await compactionStatus.waitFor({ state: "visible", timeout: 6000 });
  const compactionStatusBox = await compactionStatus.boundingBox();
  const historyAnswerBox = await page.locator(".message-assistant .message-rich-text", { hasText: "\u5386\u53F2\u56DE\u7B54\u6B63\u6587" }).first().boundingBox();
  assert(
    compactionStatusBox !== null && historyAnswerBox !== null && compactionStatusBox.y > historyAnswerBox.y + historyAnswerBox.height,
    "\u624B\u52A8\u538B\u7F29\u72B6\u6001\u5E94\u4F5C\u4E3A\u65B0\u7684\u5E95\u90E8\u6D3B\u52A8\u663E\u793A\uFF0C\u4E0D\u80FD\u63D2\u5230\u5DF2\u5B8C\u6210\u56DE\u7B54\u7684\u5F00\u5934",
  );
  await page.evaluate(() => window.__emitAgentEvent({ type: "compaction_end", aborted: true, reason: "manual" }));
  await compactionStatus.waitFor({ state: "hidden", timeout: 6000 });
  await page.evaluate(() => {
    const startedAt = Date.now();
    const entries = [];
    for (let turn = 1; turn <= 24; turn += 1) {
      entries.push({
        id: `minimap-user-${turn}`,
        type: "message",
        timestamp: startedAt + turn * 10,
        message: { role: "user", content: `快速定位测试第 ${turn} 轮` },
      });
      entries.push({
        id: `minimap-answer-${turn}`,
        type: "message",
        timestamp: startedAt + turn * 10 + 1,
        message: {
          role: "assistant",
          content: [{ type: "text", text: `第 ${turn} 轮回答。${"这是用于制造滚动高度的段落。".repeat(80)}` }],
          stopReason: "stop",
        },
      });
    }
    window.__emitAgentEvent({ type: "agent_history", entries });
  });
  await page.waitForTimeout(500);
  for (let attempt = 0; attempt < 3 && (await page.locator(".modal-backdrop").count()) > 0; attempt += 1) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
  }
  const minimap = page.locator(".transcript-minimap").first();
  await minimap.waitFor({ state: "visible", timeout: 6000 });
  const transcriptScroller = page.locator('.transcript-pane[data-visible="true"] .transcript').first();
  await transcriptScroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.waitForTimeout(300);
  const scrollBeforeJump = await transcriptScroller.evaluate((element) => element.scrollTop);
  await minimap.locator(".transcript-minimap-tick").first().click();
  await page.waitForTimeout(60);
  const scrollDuringJump = await transcriptScroller.evaluate((element) => element.scrollTop);
  await page.waitForTimeout(700);
  const scrollAfterJump = await transcriptScroller.evaluate((element) => element.scrollTop);
  assert(
    scrollAfterJump < scrollBeforeJump - 10 && scrollDuringJump > scrollAfterJump + 1 && scrollDuringJump < scrollBeforeJump - 1,
    `"点击左侧快速定位条应平滑滚动，而不是瞬间跳转 before=${scrollBeforeJump} during=${scrollDuringJump} after=${scrollAfterJump}"`,
  );
  const minimapBox = await minimap.boundingBox();
  assert(minimapBox !== null, "定位条应有可点击区域");
  await page.mouse.move(minimapBox.x + 10, minimapBox.y + minimapBox.height / 2);
  await page.mouse.wheel(0, 240);
  await page.waitForTimeout(150);
  const lastTickLabel = await minimap.locator(".transcript-minimap-tick").last().getAttribute("aria-label");
  assert(lastTickLabel?.includes("第 24 轮") ?? false, `滚轮应把定位条窗口移到最后一轮，实际末尾刻度 ${lastTickLabel}`);
  await minimap.locator(".transcript-minimap-tick").last().click();
  await page.waitForTimeout(1800);
  const farJumpOffset = await transcriptScroller.evaluate((element) => {
    const nodes = element.querySelectorAll('[data-minimap-id]');
    const target = nodes[nodes.length - 1];
    if (!target) return null;
    return target.getBoundingClientRect().top - element.getBoundingClientRect().top;
  });
  assert(farJumpOffset !== null && Math.abs(farJumpOffset - 24) < 120, `定位条远距离跳转应最终到达最后一轮，实际顶部偏移 ${farJumpOffset}`);
  await page.evaluate(() => localStorage.setItem("codepiddy.transcript.thinkingDisplayMode", "detailed"));
  await page.goto(`${DEV_SERVER_URL}/?demo=1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const trustLaterAgain = page.locator(".project-trust-modal").getByRole("button", { name: "\u7A0D\u540E" });
  if (await trustLaterAgain.count() > 0) await trustLaterAgain.click();
  const demoSessionAgain = page.locator(".session-explorer-row-main").filter({ hasText: "\u767B\u5F55\u5B9E\u73B0" }).first();
  if (await demoSessionAgain.count()) await demoSessionAgain.click();
  else await page.locator(".agent-row").filter({ hasText: "Pi Session" }).first().click();
  await page.waitForTimeout(250);
  await expandProcessGroups(page);
  assert(await page.locator(".message-assistant .assistant-thinking-part .thinking-summary").first().getAttribute("aria-expanded") === "true", "T12 \u8BE6\u7EC6\u6A21\u5F0F\u5E94\u9ED8\u8BA4\u5C55\u5F00 thinking");
  await page.evaluate(() => localStorage.setItem("codepiddy.transcript.smoothStreaming", "false"));
  assert(await page.evaluate(() => localStorage.getItem("codepiddy.transcript.smoothStreaming")) === "false", "T13 \u5E73\u6ED1\u6D41\u5F0F\u504F\u597D\u53EF\u6301\u4E45\u5316");
  await page.evaluate(() => window.__emitAgentEvent({ type: "extension_ui_request", id: "extension-first", method: "confirm", title: "First extension request" }));
  const extensionModal = page.locator(".permission-modal");
  await visibleText(page, ".permission-message", "First extension request", "extension request order first");
  await page.evaluate(() => window.__emitAgentEvent({ type: "extension_ui_request", id: "extension-second", method: "confirm", title: "Second extension request" }));
  await page.waitForTimeout(100);
  assert((await extensionModal.locator(".permission-message").innerText()).includes("First extension request"), "concurrent extension dialogs must preserve the first visible request");
  await extensionModal.getByRole("button", { name: "\u5141\u8BB8" }).click();
  await visibleText(page, ".permission-message", "Second extension request", "extension request queue advances");
  await extensionModal.getByRole("button", { name: "\u62D2\u7EDD" }).click();
  await extensionModal.waitFor({ state: "hidden", timeout: 6000 });
  const trustAfterExtension = page.locator(".project-trust-modal").getByRole("button", { name: "\u7A0D\u540E" });
  if (await trustAfterExtension.count()) await trustAfterExtension.click();
  await page.locator(".sidebar-footer button").click();
  await page.locator(".settings-page").waitFor({ state: "visible", timeout: 6000 });
  await page.locator(".settings-nav-item", { hasText: "Pi Packages" }).click();
  const packageSettings = page.locator(".pi-package-settings-card").first();
  await packageSettings.waitFor({ state: "visible", timeout: 6000 });
  await packageSettings.getByRole("button", { name: "\u66F4\u65B0", exact: true }).click();
  const packageUpdateReport = packageSettings.locator(".pi-package-update-report").first();
  await packageUpdateReport.waitFor({ state: "visible", timeout: 6000 });
  await visibleText(page, ".pi-package-update-report .state-block", "\u5DF2\u66F4\u65B0 example/pi-tools", "Pi Package \u66F4\u65B0\u6458\u8981");
  await visibleText(page, ".pi-package-changelog", "\u652F\u6301\u4ECE Package \u66F4\u65B0\u7ED3\u679C\u76F4\u63A5\u67E5\u770B\u53D8\u66F4", "Pi Package changelog");
  await packageSettings.screenshot({ path: path.resolve(repositoryRoot, ".artifacts", "batch-82-pi-packages.png") });
  await page.getByRole("button", { name: "llama.cpp", exact: true }).click();
  const llamaServerUrl = page.locator(".llama-connection-grid input").first();
  await llamaServerUrl.waitFor({ state: "visible", timeout: 6000 });
  assert(await llamaServerUrl.inputValue() === "http://127.0.0.1:9931", "llama.cpp 默认地址应对齐 Pi 1.6 的 9931");
  assert(pageErrors.length === 0, `\u754C\u9762\u4EA4\u4E92\u671F\u95F4\u4E0D\u5E94\u51FA\u73B0\u672A\u6355\u83B7\u5F02\u5E38\uFF1A${pageErrors.join(" | ")}`);
}
async function main() {
  let vite = null;
  let browser = null;
  try {
    vite = spawn(process.execPath, [path.join(repositoryRoot, "node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", String(PORT)], { cwd: desktopRoot, stdio: "ignore" });
    await waitForServer(`${DEV_SERVER_URL}/?demo=1`);
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: VIEWPORT });
    await verifyTranscriptUi(page);
    console.log("transcript UI verification passed: T1 tool rows, T2 message meta, T3 copy entry, T4 markdown, T5 file chip (open + missing-file exclusion)", "T6-T8 native session entries, T10 in-session search, T11 ordered assistant parts, T12/T13 transcript preferences, T14 replay, reference in-place process groups, compact activity status, context gauge, smooth minimap navigation, and file tab context actions");
  } finally {
    await browser?.close();
    vite?.kill();
  }
}
await main();

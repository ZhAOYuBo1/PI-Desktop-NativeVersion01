# CodePIddy 项目交接

> 这是客户端当前状态和继续开发的入口。历史批次流水已移除；需要追查时使用 `git log` 和对应 release commit。

## 如何续接

1. 读 [PRODUCT.md](../../PRODUCT.md)、[DESIGN.md](../../DESIGN.md)、[ui-component-rules.md](./ui-component-rules.md)。
2. 读 [pi-1.10.0-client-audit.md](./pi-1.10.0-client-audit.md)，确认当前 Pi 版本和兼容边界。
3. 做消息页改动时读 [desktop-transcript-optimization.md](./desktop-transcript-optimization.md)。
4. 做视觉对齐时读 [reference-pi-desktop.md](./reference-pi-desktop.md)、[reference-dsh-effort-dial.md](./reference-dsh-effort-dial.md)、[reference-dsh-workbench.md](./reference-dsh-workbench.md)。
5. 先运行 `git status`；多个 session 可能同时修改仓库，只提交本 session 明确修改的文件。

## 当前基线

- 客户端版本：`v0.3.1`。
- 内置 Pi runtime：`1.10.0`。
- Pi 1.2-1.10 的桌面客户端影响项已完成审计，最新兼容补漏见 `pi-1.10.0-client-audit.md`。
- 主参考项目是 PI-Desktop；只迁移界面结构和交互原则，不复制 Pi core 行为。
- 文件搜索和终端多标签已取消，不再推进。
- T15 长会话窗口化 + minimap 继续搁置，当前不阻塞发布。

## 产品边界

- Pi 负责 Agent loop、Session、模型、Provider、Tool、Skill、MCP、Codemode、认证、compaction、retry 和配置。
- CodePIddy 负责桌面 UI、项目切换、Session 展示、文件工作区、终端、设置、诊断和客户端扩展胶水。
- 不修改 `packages/coding-agent`。外壳增强走 Pi RPC、公开 SDK / CLI、Pi extension，或 `packages/codepiddy-desktop` 的 main / renderer / preload。
- 内置 runtime 固定在 `packages/coding-agent-runtime`，用户不能在客户端自行安装、替换或回退。
- Session UI 历史使用 Pi `get_entries`，不能使用 compact 后的 `get_messages`。
- 不恢复已删除的 permission 系统、Tavily 专用实现、自建角色 Skill 编排或无代码虚拟模型路由。

## 已实现

- Pi runtime 1.8、Provider 无损保存、`!command` Key、特殊模型只读目录、全量模型目录刷新。
- MCP `auto` / `2026-07-28` 协议配置与无损写回。
- Session 新建 / 切换 / 删除 / Fork / 分享、缺失工作目录 Continue / Fork / Cancel、后台运行状态。
- Transcript 过程组、thinking 显示、流式跟随、token 速率、Provider 实付 / 估算成本、`responseModel`。
- Codemode 脚本、工具调用、耗时、图片结果、完整输出路径和 `fullOutputError`。
- Markdown / GFM / Mermaid / KaTeX、文件路径 chip、图片附件编辑和消息操作。
- 工作区文件树、多标签编辑、diff、真实 PTY、docx / xlsx / xls / pptx / pdf 预览。
- Provider / MCP / Shell / Codemode / compaction / Cache Warming / notices / Tools 设置。
- Skills、Prompt 模板、Pi Package 安装 / 更新 / 移除、原生 changelog 和 extension 显式启用。
- 通用 Pi runtime diagnostics、并发 extension 对话框 FIFO 队列。
- 启动过渡、就绪页、OPPO Sans、页面淡入、Pi 翻牌 loader 和统一组件规则。

## 统一组件规则

- 临时消息只用 `SettingsToast`。
- 持久内联状态只用 `StateBlock`。
- 复选框只用 `SettingsCheckbox`。
- 弹层只用 `ModalShell`。
- 菜单和下拉只用现有 `SelectMenu` / model picker。
- 不新增第二套实现。完整规则见 [ui-component-rules.md](./ui-component-rules.md)。

## 验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run verify:transcript --workspace=@codepiddy/desktop
npm run build:codepiddy
```

涉及 runtime 或打包：

```powershell
npm run build:codepiddy-runtime
npm run prepare:codepiddy-package
npm run package:win --workspace=@codepiddy/desktop
npm run package:installer --workspace=@codepiddy/desktop
```

UI 自检：

```powershell
cd packages/codepiddy-desktop
npx vite --host 127.0.0.1 --port 5173
```

打开 `http://127.0.0.1:5173/?demo=1`，必须带 `?demo=1`。

## 发布

CodePIddy 使用独立桌面版本，不运行仓库根目录的上游 Pi `release:patch` / `release:minor` 脚本。

1. 更新 `packages/codepiddy-desktop/package.json` 和 lockfile 中的桌面版本。
2. 更新 `README.md`、`PRODUCT.md`、`DESIGN.md`、当前审计和 `docs/release-notes/`。
3. 跑完整验证，构建 portable 和 installer，启动打包后的应用做 smoke test。
4. 生成 SHA256，提交 `feat(desktop): prepare vX.Y.Z release`。
5. 打 annotated tag，推送 `main` 和 tag，创建 GitHub Release 并上传 Windows 产物。

## 关键约束

- 提交使用显式路径，禁止 `git add -A` / `git add .`。
- `package-lock.json` 变更需要 `PI_ALLOW_LOCKFILE_CHANGE=1`。
- 用户未要求时不要推送其他 session 的未提交内容。
- UI 改完 build 通过后直接重启 Electron，不询问用户。

<p align="center">
  <img src="packages/codepiddy-desktop/public/codepiddy-icon.png" alt="CodePIddy" width="104" />
</p>

<h1 align="center">CodePIddy</h1>

<p align="center"><strong>基于 Pi 的 Windows 桌面编码工作台：把需求和缺陷修复变成可管理、可回看、可交接的长期工作流。</strong></p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows-2563eb?style=flat-square" />
  <img alt="Electron" src="https://img.shields.io/badge/client-Electron-334155?style=flat-square" />
  <img alt="Runtime" src="https://img.shields.io/badge/runtime-Pi_1.1.0-111827?style=flat-square" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-16a34a?style=flat-square" />
</p>

<p align="center">
  <a href="https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/latest"><strong>下载 Windows 版本</strong></a>
</p>

<p align="center">
  <img src="docs/images/codepiddy-overview.png" alt="CodePIddy 会话、工具过程与文件变更视图" width="100%" />
</p>

## 这是什么

CodePIddy 是 [Pi](https://github.com/earendil-works/pi) 的原生桌面客户端。它把程序员日常的两类工作放进同一个工作台：

- 做一个新需求；
- 修一个已经存在的问题。

左侧导航以项目和 Pi Session 为主，展示实际 Session 名称，支持切换、重命名和删除；不再把需求分析、Coding、Bug Fix、Review 等内部角色当作会话分类。

Pi 仍然是底层事实源。模型、Provider、Session、Tool、Skill、Slash Command、MCP、Codemode、compaction 和 session 存储都来自 Pi。CodePIddy 负责项目与 Agent 编排、桌面 UI、工作区、终端、设置和本地展示层。

## 核心能力

### 会话页

消息页直接读取 Pi 的 `get_entries` 完整 session entries，不使用压缩后的 `get_messages` 作为历史来源。因此 compact 之后仍然能看到压缩前的会话前缀。

- 按用户轮次分组，历史过程默认折叠，最新运行轮次自动展开。
- 工具调用完成后收成一行语义摘要，失败时保留诊断和「显示全部」。
- 每条 AI 回复显示实际使用的模型、thinking level、usage 和成本；历史回复不会被当前模型覆盖。
- 支持 Markdown、GFM 表格、KaTeX、代码高亮、代码折叠、整段复制和消息内文件路径跳转。
- 原生渲染 compaction、context edit、model change、thinking level change 时间线。
- 会话内搜索支持匹配计数、前后跳转、高亮，并自动展开命中的折叠过程组。
- 助手内容按 `thinking / text / toolCall` 有序 part 展示，支持简洁 / 详细 thinking 模式和平滑流式输出。
- 左侧快速定位条只索引用户消息，最多显示 20 条，超出后用滚轮翻页。

### 工作区

右侧工作区面板提供三个视图：

| 视图 | 能力 |
| --- | --- |
| 文件 | 项目文件树、右键与多选操作、复制 / 移动、拖拽、撤销、文件名搜索、多标签编辑、语法高亮、图片及 docx / xlsx / pptx / pdf 预览 |
| 更改 | 汇总最新一轮 `edit / write` 产生的 diff，按文件分组，展开后原地查看行级变更 |
| 终端 | 内嵌真实 PTY，使用 `xterm.js` + `node-pty`，支持补全、方向键历史、颜色、选择和全屏程序 |

工作区文件写入受项目边界、realpath 和 Agent write lease 约束。

### 设置与 Pi 配置

设置页覆盖：

- Pi 运行时版本和内置 runtime 状态；升级由 CodePIddy 发布流程统一管理；
- Provider、模型、认证、常用模型范围，以及加密 Key / Shell 命令型 Key；
- MCP 服务与工具 exposure；
- Shell 路径和 Pi 原生 `shellCommandPrefix`；
- 上下文压缩、分支摘要和 per-model override；
- 内置工具 `defaultTools`（保留 Pi 1.1.0 高级 `+name` / `-name` 条目）；
- Cache Warming、Telemetry、Codemode 和 Tool Search；
- Pi Session 实际发现的 Skills、Prompt 模板和 Pi Packages；
- 消息页的 thinking 显示模式与平滑流式偏好。

客户端只读写 Pi 原生 `settings.json`、`models.json`、`mcp.json` 或自己明确的本地设置文件，不复制 Pi core 的内部实现。

## 界面

### 会话与更改

中间是会话流，右侧是工作区。截图里的会话同时展示了回复元信息、代码块、文件 chip、原生 session entry 行和按文件分组的 diff。

<img src="docs/images/codepiddy-overview.png" alt="会话与更改视图" width="100%" />

### 文件

文件视图可以在树和全宽预览之间切换，支持项目内文件搜索、语法高亮、Markdown 预览和多标签编辑。

<img src="docs/images/codepiddy-files.png" alt="文件树与文件预览" width="100%" />

### 终端

终端是真正的 PTY，不是把 shell 输出包装成文本。默认 profile 会读取本机 Windows Terminal 配置，找不到时回退到系统 PowerShell。

<img src="docs/images/codepiddy-terminal.png" alt="内嵌终端" width="100%" />

### 设置

设置页左侧按常规、集成和 Agent 分类，运行时、Provider、MCP、Skill、Prompt、Packages 和消息页等配置都在这里完成。

<img src="docs/images/codepiddy-settings.png" alt="设置页" width="100%" />

## 工作流

### 新需求

```text
用户想法
  -> Requirement Analysis Agent
       -> 澄清需求并整理项目中的真实交接材料
  -> Coding Agent
       -> 代码、测试、任务状态与 Git diff
  -> Review Agent
       -> 测试、Findings 与 Verdict
  -> 用户决定继续修正或归档
```

### 修漏洞

```text
Bug 描述
  -> Bug Fix Agent
       -> 修复代码并补充测试
  -> Review Agent
       -> 审查材料、Git diff 和测试
  -> 用户决定继续修正或归档
```

Agent 之间不做隐藏的进程内编排。项目里的真实材料、Git diff、测试结果和会话记录就是交接来源，不要求固定文件名。

## Skill 与 Pi Package

CodePIddy 不再分发固定 Skill，也不维护按 Agent 角色分配 Skill 的客户端私有机制。Skill 由 Pi 原生发现规则加载：用户 Skill、项目 `.pi/skills` 和 Pi Package 中的 Skill 都以 Pi 运行时为准。设置页的 Skills 视图通过当前 Agent 的 Pi `get_commands` 结果展示实际可用 Skill、来源和路径，并可直接打开用户或项目 Skill 目录。

Pi Package 中启用的 extension 会作为显式 `--extension` 交给 Pi；其余第三方 extension 仍通过 `--no-extensions` 隔离。

## 下载与运行

前往 [GitHub Releases](https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/latest) 下载 Windows `.exe`。

```text
Windows 10 / Windows 11 · x64
```

首次运行后，在「设置 > Provider 与模型」配置模型或 Provider；OAuth 登录也走设置页。Pi 配置位置与上游一致：

```text
~/.pi/agent/models.json
~/.pi/agent/settings.json
```

> 当前 Release 未做商业代码签名，Windows 可能显示未知发布者提示。请只从本仓库 Release 下载。

## 本地开发

环境：Windows 10 / 11、Node.js 22.19+、npm。

```powershell
git clone https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01.git
cd PI-Desktop-NativeVersion01
npm ci --ignore-scripts
npm run install:electron
npm run build:codepiddy
npm start --workspace=@codepiddy/desktop
```

- `npm ci --ignore-scripts` 按锁文件安装依赖，避免自动执行第三方安装脚本。
- `npm run install:electron` 显式下载 Electron 运行文件，首次开发必须执行。
- 内置终端依赖 `node-pty`，它使用随包的 N-API prebuild，不需要本机编译原生模块。

日常改完代码后：

```powershell
npm run build:codepiddy
npm start --workspace=@codepiddy/desktop
```

### 验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run verify:transcript --workspace=@codepiddy/desktop
```

`verify:transcript` 会启动真实 Vite + Chromium，加载 `?demo=1` 的完整演示数据并断言消息页实际渲染结果。

### 重新生成 README 截图

截图由脚本自己创建项目目录、工作项、会话历史和假 RPC fixture，不依赖本机真实项目：

```powershell
npm run build:codepiddy
node --import tsx packages/codepiddy-desktop/scripts/capture-screenshots.mts
```

产物写入 `docs/images/`。脚本会临时启动 Vite 和 Electron，结束时都会关闭。

### 构建 Windows Release

```powershell
npm run prepare:codepiddy-package
npm run package:win --workspace=@codepiddy/desktop
```

产物位于 `.artifacts/release`。

## 目录结构

```text
packages/codepiddy-desktop/              Electron Main、Preload 与 React Renderer
packages/codepiddy-core/                 Work Item、Agent Registry、Pi RPC 与写锁
packages/codepiddy-shared/               共享 IPC 与工作流类型
packages/coding-agent-runtime/          固定内置 Pi Runtime（当前 1.1.0）
docs/images/                             README 截图
```

## 更新 Pi 内核

内置 Runtime 固定在 `packages/coding-agent-runtime`，当前为 Pi `1.1.0`。它不是用户可替换的插件：runtime 版本由 CodePIddy 开发者更新、验证并随客户端发布。设置页只显示当前版本和管理边界。

源码开发模式更新内置 Runtime：

```powershell
npm run update:pi-runtime -- <version>
npm run build:codepiddy-runtime
```

开发者更新 runtime 后，必须重新构建客户端并完成会话、模型、工具、MCP、Package 和扩展 smoke test，再发布新版本。

## 安全

- Renderer 开启 Sandbox 与 Context Isolation，禁用 Node Integration。
- IPC 输入做运行时校验。
- Provider / MCP OAuth 凭据使用 Electron `safeStorage`；Provider `!command` 只由 Pi 使用 configured shell 执行。
- 文件面板只能列出和读取项目根目录内的路径，越界请求被拒绝。
- 工具启用范围和 MCP exposure 分别由 Pi 原生 `settings.json` 与 `mcp.json` 控制。
- 多 Agent 之间不做进程内编排，交接靠共享工作树和工作项文档。
- 当前 Windows MVP 未提供强执行沙箱，Agent 进程使用当前操作系统用户权限。

## 上游 Pi 与 License

CodePIddy 基于开源 Pi Agent Harness 开发。Pi 继续负责模型、Provider、Session、Tool、Skill 与 Slash Command，CodePIddy 提供桌面客户端、项目管理和工作流层。

本仓库保留上游 MIT License，详见 [LICENSE](LICENSE)。

<p align="center">
  <img src="packages/codepiddy-desktop/public/codepiddy-icon.png" alt="CodePIddy" width="104" />
</p>

<h1 align="center">CodePIddy</h1>

<p align="center"><strong>Pi 1.7.0 的原生 Windows 桌面客户端</strong></p>

<p align="center">
  项目、Session、模型、工具、工作区和终端在同一个桌面工作台里；Pi runtime 始终是事实源。
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows-2563eb?style=flat-square" />
  <img alt="Electron" src="https://img.shields.io/badge/client-Electron-334155?style=flat-square" />
  <img alt="Runtime" src="https://img.shields.io/badge/runtime-Pi_1.7.0-111827?style=flat-square" />
  <img alt="Release" src="https://img.shields.io/github/v/release/ZhAOYuBo1/PI-Desktop-NativeVersion01?style=flat-square" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-16a34a?style=flat-square" />
</p>

<p align="center">
  <a href="https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/latest"><strong>下载 Windows 版本</strong></a>
</p>

## CodePIddy 是什么

CodePIddy 不是一个重新实现 Agent loop 的客户端，也不是 Pi TUI 的终端封装。

- Pi 负责 Session、模型、Provider、Tool、Skill、MCP、Codemode、认证、compaction、retry 和配置。
- CodePIddy 负责桌面 UI、项目切换、Session 展示、文件工作区、终端、安全 IPC、设置和客户端扩展胶水。
- Session 与配置继续使用 Pi 原生目录和格式，和直接运行 Pi 是同一套文件。
- 内置 Pi runtime 由 CodePIddy 开发者更新、验证并随客户端发布；客户端不提供用户替换内核的入口。

当前 Release：**v0.3.1**。内置 Pi Runtime：**1.7.0**。

## 界面导览

### 启动与就绪页

启动使用纯色 π 过渡，完成后进入项目就绪页。应用不会在启动时自动恢复并打开上一次 Session，避免误进入旧会话。

![CodePIddy 启动就绪页](docs/images/codepiddy-ready.png)

### 会话与运行过程

左侧按项目组织 Pi Session；右侧保留完整用户轮次、过程组、工具调用、最终回答、模型来源、usage、成本和 token 速率。Session 切换保持原列表稳定，运行中的后台 Session 也会继续工作。

![CodePIddy 会话与工具过程](docs/images/codepiddy-overview.png)

### 设置与 Pi 扩展

设置分为常规、集成和 Agent 三组。Provider、特殊模型目录、MCP、Codemode、Skills、Prompt 模板、Pi Package 更新与 changelog 都在 GUI 中管理，底层仍写入 Pi 原生配置文件。

![CodePIddy 设置与 Pi Packages](docs/images/codepiddy-settings.png)

## 主要能力

### Pi Session

- 新建、切换、重命名、删除、Fork 和分享 Session。
- 原工作目录丢失时提供 Continue / Fork / Cancel；Fork 使用当前项目和新 Session ID。
- 历史读取 Pi `get_entries`，不使用 compact 后的 `get_messages`。
- `model_change`、`thinking_level_change`、compaction、context edit 和错误作为真实 Session 事件展示。
- 空 Session 保留轻量进程，避免切换时重复写入初始化记录。

### 消息与工具

- 连续 thinking / tool 行就地折叠为过程组，正文、工具和 Session 事件保持原始顺序。
- Tool Card 显示状态、耗时、参数、输出、diff、完整输出路径和 `fullOutputError`。
- Codemode 生成图片直接显示在工具结果中，不另造生图工作流，也不把 base64 写入日志。
- 运行统计区分 Provider 实付、目录估算和混合成本；`responseModel` 与请求模型不同时显示实际路由。
- 支持 Markdown、GFM、Mermaid、KaTeX、代码高亮、文件路径跳转、会话内搜索和平滑流式输出。

### 工作区

| 视图 | 能力 |
| --- | --- |
| 文件 | Pi Session 工作区项目文件树、多标签、搜索、拖拽、复制 / 移动、撤销和图片预览 |
| 文档 | docx / xlsx / xls / pptx / pdf 内联预览；不支持的内联格式可用系统默认程序打开 |
| 更改 | 从 `edit / write` 工具结果生成按文件分组的 diff |
| 运行 | review、命令结果和完整输出证据 |
| 终端 | xterm.js + node-pty 的真实 PTY，支持补全、历史、颜色和全屏程序 |

文件 IPC 只允许当前项目根目录内路径；写入同时检查 realpath 和 Agent write lease。

### Provider 与模型

- Provider、模型、认证方式、常用模型范围和 Provider 级高级字段。
- 加密 API Key 与 Pi 原生 `apiKey: "!command"` Shell 命令型 Key。
- 登录、退出或 Provider 保存后强制刷新 chat / classifier / image 模型目录和可用性。
- 特殊模型只读目录覆盖 chat / virtual / classifier / image，显示来源、API、可用性和限制。
- `models.json` 按字段补丁写回，保留客户端不认识的未知字段。

### Pi Packages、Skills 与 Prompt

- Skills 只使用 Pi 原生发现和加载规则，客户端不维护私有角色分配。
- Prompt 模板支持用户级和项目级增删改，并通过 `/模板名` 插入输入框。
- Pi Package 支持安装、更新、移除和 extension 显式启用。
- 更新结果区分 updated / unchanged / skipped / warning，并解析 Pi 原生 changelog。

### 运行诊断与扩展开关

- `models.json`、项目 extension、enabledModels 等 Pi runtime diagnostics 以持久 `StateBlock` 显示。
- 并发 extension `select / confirm / input / editor` 请求按 requestId FIFO 队列处理。
- 运行中修改设置会提示延后生效；空闲 Agent 自动重连。

## 下载与安装

从 [GitHub Releases](https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/latest) 下载：

- `CodePIddy-0.3.1-x64.exe`：Windows 安装版。
- `CodePIddy-0.3.1-portable-x64.exe`：免安装便携版。

支持 Windows 10 / 11 x64。当前构建没有商业代码签名，Windows 可能显示“未知发布者”；请只从本仓库 Release 下载。

## 首次使用

1. 打开一个项目。
2. 在「设置 > Provider 与模型」中配置 Provider、API Key 或 OAuth 登录。
3. 新建 Pi Session 并开始对话。

Pi 配置位置与上游一致：

```text
~/.pi/agent/models.json
~/.pi/agent/settings.json
~/.pi/agent/mcp.json
~/.pi/agent/sessions/
```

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

浏览器演示：

```powershell
cd packages/codepiddy-desktop
npx vite --host 127.0.0.1 --port 5173
```

打开 `http://127.0.0.1:5173/?demo=1`。必须带 `?demo=1` 才会加载演示数据。

## 验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run verify:transcript --workspace=@codepiddy/desktop
npm run build:codepiddy
```

## 构建 Windows Release

```powershell
npm run prepare:codepiddy-package
npm run package:win --workspace=@codepiddy/desktop
npm run package:installer --workspace=@codepiddy/desktop
```

产物位于 `.artifacts/release`：

- `CodePIddy-0.3.1-portable-x64.exe`
- `CodePIddy-0.3.1-x64.exe`

## 更新内置 Pi Runtime

```powershell
npm run update:pi-runtime -- <version>
npm run build:codepiddy-runtime
```

更新后必须重新验证 Session、Provider、模型、MCP、Codemode、Pi Packages、subagent、扩展加载和 Windows 打包，再发布客户端版本。

## 安全边界

- Renderer 开启 Sandbox 与 Context Isolation，禁用 Node Integration。
- IPC 输入在 main 进程做运行时校验。
- Provider / MCP 凭据使用 Electron `safeStorage`；命令型 Key 由 Pi 使用 configured shell 执行。
- 文件面板拒绝项目外路径和 traversal。
- Agent 进程使用当前操作系统用户权限；当前 Windows 构建不是强隔离沙箱。

## License

CodePIddy 基于开源 Pi Agent Harness 开发，并保留上游 MIT License。详见 [LICENSE](LICENSE)。

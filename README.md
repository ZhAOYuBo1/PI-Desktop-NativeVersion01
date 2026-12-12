<p align="center">
  <img src="packages/codepiddy-desktop/public/codepiddy-icon.png" alt="CodePIddy" width="104" />
</p>

<h1 align="center">CodePIddy</h1>

<p align="center"><strong>把 Pi 的 Agent 能力放进一个可以长期使用的 Windows 桌面工作台。</strong></p>

<p align="center">
  项目、Session、模型、工具过程、文件、文档和终端集中在同一个界面；Pi 仍然是 Agent runtime 的唯一事实源。
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows-2563eb?style=flat-square" />
  <img alt="Electron" src="https://img.shields.io/badge/client-Electron-334155?style=flat-square" />
  <img alt="Runtime" src="https://img.shields.io/badge/runtime-Pi_1.10.0-111827?style=flat-square" />
  <img alt="Release" src="https://img.shields.io/github/v/release/ZhAOYuBo1/PI-Desktop-NativeVersion01?style=flat-square" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-16a34a?style=flat-square" />
</p>

<p align="center">
  <a href="https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/latest"><strong>下载 Windows 版本</strong></a>
  ·
  <a href="PRODUCT.md">产品定位</a>
  ·
  <a href="DESIGN.md">设计规范</a>
  ·
  <a href="https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases">发布说明</a>
</p>

![CodePIddy 会话与工作区](docs/images/codepiddy-overview.png)

## 为什么有 CodePIddy

Pi 提供了完整的 coding agent runtime，但长期在 Windows 上工作时，纯终端界面不适合持续管理项目、会话、文件、模型和运行过程。

CodePIddy 不重新实现 Agent loop，也不是 Pi TUI 的终端外壳。它把 Pi 已有的能力组织成桌面工作流：

- **Pi 是内核**：负责 Agent loop、模型、Provider、Tool、MCP、Skill、Session、认证、compaction、retry 和配置。
- **CodePIddy 是工作台**：负责桌面交互、信息展示、项目切换、文件与终端、设置管理和安全 IPC。
- **数据保持原生**：Session、模型配置、MCP 配置和认证继续使用 Pi 的目录与格式，不与其他 Pi 客户端形成两套数据。
- **运行时随客户端发布**：内置 Pi runtime 由项目维护者验证和升级，客户端不维护另一套 Agent 行为。

一句话概括：**Pi 负责执行，CodePIddy 负责让人看清并控制执行过程。**

## 核心能力

### 连续、可追踪的 Session

- 按项目组织 Pi Session，支持新建、切换、重命名、删除、Fork 和分享。
- 保留用户消息、思考、工具调用、最终回答和 Session 事件的真实顺序。
- 长时间任务、后台 Session、工具输出、diff、usage、成本和实际模型路由集中展示。
- Session 的滚动位置、折叠状态和思考展开状态可跨切换和重启恢复。

### 面向代码工作的完整工作区

- 项目文件树、多标签查看、搜索、拖拽、复制、移动和撤销。
- docx、xlsx、xls、pptx、pdf 内联预览；其他文件可交给系统程序打开。
- 从 `edit` / `write` 工具结果生成按文件分组的 diff。
- 基于 xterm.js 与 node-pty 的真实终端，可运行常规交互式命令行程序。

### 以 Pi runtime 为准的设置

- Provider、模型、认证、模型范围和特殊模型目录都通过 GUI 管理。
- 支持 Pi 原生 MCP、Skill、Prompt 模板、Pi Package 与 extension 启用状态。
- MCP 支持 `auto` 与 `2026-07-28` 无状态协议，并继续写入 Pi 原生 `mcp.json`。
- 修改继续写入 Pi 的 `models.json`、`settings.json`、`mcp.json` 和 Session 目录。
- runtime diagnostics、Package changelog、扩展请求和配置错误会直接显示在客户端中。

### 为长期使用设计的桌面体验

- Windows 11 使用系统 acrylic；旧系统或关闭透明效果时使用明确的实色 rail 回退。
- 过程信息按需展开，正文保持稳定阅读轴线，避免工具噪声打断回答。
- 文件 IPC 限制在项目根目录内，Renderer 启用 Sandbox、Context Isolation 并禁用 Node Integration。
- Provider 凭据使用 Electron safeStorage；命令型 Key 仍由 Pi 通过配置的 shell 执行。

## 界面

设置页集中管理 Provider、模型、MCP、Skill、Prompt 模板和 Pi Package；底层仍写入 Pi 原生配置。

![CodePIddy 设置与 Pi Packages](docs/images/codepiddy-settings.png)

启动页使用纯色过渡，不会自动进入上一次会话：

![CodePIddy 启动就绪页](docs/images/codepiddy-ready.png)

## 下载与安装

从 [GitHub Releases](https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/latest) 下载最新版本：

- `CodePIddy-0.3.7-x64.exe`：Windows 安装版。
- `CodePIddy-0.3.7-portable-x64.exe`：免安装便携版。

支持 Windows 10 / 11 x64。当前构建没有商业代码签名，Windows 可能显示“未知发布者”；请只从本仓库 Release 下载。

### 首次使用

1. 打开一个本地项目。
2. 在「设置 > Provider 与模型」中配置 Provider、API Key 或 OAuth 登录。
3. 新建 Pi Session 并开始对话。

CodePIddy 使用 Pi 原生配置位置：

```text
~/.pi/agent/models.json
~/.pi/agent/settings.json
~/.pi/agent/mcp.json
~/.pi/agent/sessions/
```

## 与 Pi 的边界

| Pi runtime 负责 | CodePIddy 负责 |
| --- | --- |
| Agent loop、工具调用、MCP、Codemode | 桌面 UI、项目与 Session 导航 |
| 模型运行时、Provider、认证、trust | 模型与 Provider 设置界面 |
| Session 存储、compaction、retry | 会话历史、工具过程和诊断展示 |
| Skill、Package、extension 加载 | 文件工作区、文档预览和终端 |
| Runtime 配置格式与语义 | 安全 IPC、桌面集成和应用发布 |

客户端的增强只能通过 Pi 扩展点或公开 SDK / CLI / RPC 接入，不复制 core 的内部实现。详细边界见 [PRODUCT.md](PRODUCT.md)。

## 技术架构

```text
Electron Main
  ├─ 项目、设置、文件与终端 IPC
  ├─ Pi RPC process / Session 管理
  └─ Provider、MCP、Package 与扩展桥接

Preload
  └─ 类型化、context-isolated API

React Renderer
  ├─ Session 与转录流
  ├─ 工作区、文档预览与 diff
  └─ 设置、诊断和图片编辑
```

主要目录：

| 路径 | 内容 |
| --- | --- |
| `packages/codepiddy-desktop` | Electron Main、Preload、React Renderer |
| `packages/codepiddy-core` | 项目、Workspace、RPC 与本地服务 |
| `packages/codepiddy-shared` | IPC 与界面共享类型 |
| `packages/coding-agent-runtime` | 随桌面客户端发布的 Pi runtime |
| `packages/codepiddy-*-extension` | review、retry、cache warming、模型目录等扩展 |
| `scripts` | runtime 构建、发布和打包辅助脚本 |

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

### 验证

```powershell
npm run check
npm run verify:transcript --workspace=@codepiddy/desktop
npm run build:codepiddy
```

### 构建 Windows Release

```powershell
npm run prepare:codepiddy-package
npm run package:win --workspace=@codepiddy/desktop
npm run package:installer --workspace=@codepiddy/desktop
```

产物位于 `.artifacts/release`。

## 文档

- [PRODUCT.md](PRODUCT.md)：产品定位、用户和客户端职责边界。
- [DESIGN.md](DESIGN.md)：视觉语言、组件规范和交互原则。
- [docs/design/redesign-plan.md](docs/design/redesign-plan.md)：当前开发基线与验证入口。
- [docs/release-notes](docs/release-notes)：版本发布说明。

## 安全说明

Agent 进程使用当前操作系统用户权限，不是强隔离沙箱。请保留项目和 Git 备份，并只从本仓库 Release 下载客户端。Renderer 不直接访问 Node.js，所有本地能力通过受校验的 IPC 暴露。

## License

CodePIddy 基于开源 Pi Agent Harness 开发，并保留上游 MIT License。详见 [LICENSE](LICENSE)。

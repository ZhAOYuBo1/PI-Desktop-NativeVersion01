<p align="center">
  <img src="packages/codepiddy-desktop/public/codepiddy-icon.png" alt="CodePIddy" width="104" />
</p>

<h1 align="center">CodePIddy</h1>

<p align="center"><strong>Pi 1.7.0 的原生 Windows 桌面客户端。</strong></p>

<p align="center">
  项目、Session、模型、工具、工作区和终端都在同一个桌面工作台里；Pi 仍然是运行时事实源。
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

<p align="center">
  <img src="docs/images/codepiddy-ready.png" alt="CodePIddy 启动就绪页" width="100%" />
</p>

## 定位

CodePIddy 是 [Pi](https://github.com/earendil-works/pi) 的图形客户端，不是另一套 Agent 编排器。

- Pi 负责 Agent loop、Session、模型、Provider、Tool、Skill、MCP、Codemode、compaction、认证和配置。
- CodePIddy 负责桌面 UI、项目切换、Session 展示、工作区、终端、设置和客户端扩展胶水。
- 内置 runtime 由 CodePIddy 开发者更新并随客户端发布。用户不需要、也不能在客户端里替换 Pi 内核。
- Session 继续使用 Pi 原生目录和格式，客户端读写的是同一套 `~/.pi/agent` 配置。

当前内置 Pi Runtime：**1.7.0**。

## 主要能力

### 原生 Session

- 左侧以项目和 Pi Session 为主，可新建、切换、重命名、删除和 Fork。
- 会话历史读取 Pi `get_entries` 的完整 entries，不使用 compact 后的 `get_messages` 作为 UI 历史来源。
- `model_change`、`thinking_level_change`、compaction 和 context edit 作为真实 Session 事件展示。
- 最近使用的项目会被恢复，但启动时不会自动进入上次的 Session，而是显示启动过渡和就绪页。

### 消息与运行过程

- 按用户轮次组织消息，历史过程折叠，最新运行过程自动展开。
- Tool Call 显示状态、耗时、参数、输出和错误；编辑与写入结果可回到工作区查看 diff。
- 每条回复展示实际模型、thinking level、usage、成本与 token 速率。
- 支持 Markdown、GFM、Mermaid、KaTeX、代码高亮、代码折叠和文件路径跳转。
- 支持会话内搜索、用户消息快速定位、Fork、分享和统计。

### 工作区

| 视图 | 能力 |
| --- | --- |
| 文件 | 项目文件树、多标签编辑、搜索、拖拽、复制 / 移动、撤销、图片预览，以及 docx / xlsx / pptx / pdf 内联预览 |
| 更改 | 从最新一轮 `edit / write` 工具事件生成按文件分组的 diff |
| 终端 | 基于 xterm.js + node-pty 的真实 PTY，支持补全、历史、颜色和全屏程序 |

文件 IPC 限制在项目根目录内；写入操作同时受 realpath 和 Agent write lease 约束。

### 设置

- Provider、模型、认证、常用模型范围和加密 Key / Shell 命令型 Key。
- MCP 服务、工具 exposure、Codemode、Tool Search 和 Cache Warming。
- Pi 原生 `settings.json` 中的 Shell、compaction、`defaultTools`、cache warming 和转录通知。
- Pi Session 实际发现的 Skills、Prompt 模板与 Pi Packages。
- Skills 只按 Pi 原生规则发现和加载，不维护客户端私有的角色 Skill 分配。

## 界面

<p align="center">
  <img src="docs/images/codepiddy-overview.png" alt="会话、工具过程与更改视图" width="100%" />
</p>

<p align="center">
  <img src="docs/images/codepiddy-files.png" alt="工作区文件视图" width="49%" />
  <img src="docs/images/codepiddy-settings.png" alt="设置页" width="49%" />
</p>

<p align="center">
  <img src="docs/images/codepiddy-terminal.png" alt="内嵌终端" width="100%" />
</p>

## 下载与安装

从 [GitHub Releases](https://github.com/ZhAOYuBo1/PI-Desktop-NativeVersion01/releases/latest) 下载：

- `CodePIddy-<version>-x64.exe`：Windows 安装版。
- `CodePIddy-<version>-portable-x64.exe`：免安装便携版。

支持 Windows 10 / 11 x64。

当前构建没有商业代码签名，Windows 可能显示“未知发布者”。请只从本仓库 Release 下载。

## 首次使用

1. 打开一个项目。
2. 在「设置 > Provider 与模型」中配置 Provider、API Key 或 OAuth 登录。
3. 新建 Pi Session 并开始对话。

Pi 配置位置与上游一致：

```text
~/.pi/agent/models.json
~/.pi/agent/settings.json
~/.pi/agent/mcp.json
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

打开 `http://127.0.0.1:5173/?demo=1`。

## 验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run verify:transcript --workspace=@codepiddy/desktop
npm run build:codepiddy
```

仓库规则：

- 不修改 `packages/coding-agent` 中的 Pi core。
- 客户端增强只能通过 Pi RPC、事件、公开 SDK / CLI，或 CodePIddy 自己的 main / renderer / preload 边界接入。
- 提交锁定依赖变更时通过 `PI_ALLOW_LOCKFILE_CHANGE=1` 显式放行。

## 构建 Windows Release

```powershell
npm run prepare:codepiddy-package
npm run package:win --workspace=@codepiddy/desktop
npm run package:installer --workspace=@codepiddy/desktop
```

产物位于 `.artifacts/release`：

- `CodePIddy-<version>-portable-x64.exe`
- `CodePIddy-<version>-x64.exe`

## 目录

```text
packages/codepiddy-desktop/        Electron Main / Preload / React Renderer
packages/codepiddy-core/           桌面端项目、文件与本地能力
packages/codepiddy-shared/         共享 IPC 与配置类型
packages/coding-agent-runtime/     内置 Pi Runtime 1.7.0
packages/codepiddy-*-extension/    review / retry / cache-warming / model-catalog 扩展
docs/design/                       设计与实现记录
docs/images/                       README 截图
```

## 更新内置 Pi Runtime

```powershell
npm run update:pi-runtime -- <version>
npm run build:codepiddy-runtime
```

更新后需要重新验证 Session、模型、MCP、Codemode、Pi Packages、subagent 和扩展加载，再构建新的客户端 Release。不要只替换 `dist/bundle`。

## 安全边界

- Renderer 开启 Sandbox 与 Context Isolation，禁用 Node Integration。
- IPC 输入在 main 进程做运行时校验。
- Provider / MCP 凭据使用 Electron `safeStorage`；`apiKey: "!command"` 由 Pi 使用 configured shell 执行。
- 文件面板拒绝项目外路径和 traversal。
- Agent 进程使用当前操作系统用户权限；当前 Windows 构建不是强隔离沙箱。

## License

CodePIddy 基于开源 Pi Agent Harness 开发，并保留上游 MIT License。详见 [LICENSE](LICENSE)。

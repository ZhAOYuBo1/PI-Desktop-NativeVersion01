# Pi 1.8.0 客户端适配审计

审计日期：2026-12-04

审计对象：`@earendil-works/pi-coding-agent` 1.8.0

> 历史审计。当前内置 runtime 与最新兼容边界见 [pi-1.9.0-client-audit.md](./pi-1.9.0-client-audit.md)。

## 结论

内置 runtime 已升级到 `1.8.0`。Pi 1.8 对 CodePIddy 的直接影响只有一项：MCP 服务新增
`protocol` 配置，客户端需要提供原生字段入口。其余变化由 Pi core、现有模型目录或通用状态
组件承载，不新增客户端编排逻辑。

参考源：

- `pi.dev/changelog/releases/1.8.0`。
- npm 包 `@earendil-works/pi-coding-agent@1.8.0` 的 `CHANGELOG.md`、`docs/` 和 `schemas/`。
- 内置 `packages/coding-agent-runtime` 1.8.0。

## 1.8.0 覆盖矩阵

| 变化 | 客户端处理 |
| --- | --- |
| MCP 新增 `2026-07-28` 无状态协议和 `protocol: "auto" | "2026-07-28"` | 已适配。MCP 设置支持协议选择，默认 `auto` 不写字段；写回只补丁 `protocol`，保留其他服务字段和顶层配置 |
| 发布 `mcp.json` schema | 无需 GUI。客户端本来就用对象展开保留顶层未知字段，不重建配置 |
| Windows `cross-spawn` 安全修复，MCP `command` 必须只包含可执行程序，参数放入 `args` | 现有 GUI 已拆分 command / args；保留该输入模型，不把复合 shell 字符串写进 command |
| llama.cpp 未加载模型出现在模型目录 | 现有 LlamaCpp 设置支持 unloaded / loading / loaded 状态，模型目录刷新会显示 Pi 返回值 |
| OpenRouter `POST /images` 图片模型 | Codemode 图片结果展示已存在；该 API 由 Pi core 调用，不需要客户端生图工作流 |
| `openrouter-images` 重命名，chat-completions 图片 API 改为 `openrouter-chat-images` | Provider API 是自由文本，不由客户端枚举拦截；已有 `models.json` 由用户或 Pi 迁移处理，客户端不静默改写 |
| extension `pi.appendUsage()` | Session 统计来自 Pi `get_session_stats`，会自动计入；当前四个 CodePIddy extension 不记录独立 usage |
| `SessionManager.open()` 默认 new / fork / clone 目录改为 session cwd | 无需客户端启动特例。`pi-session-rpc-helper` 已使用 `open(path, undefined, cwdOverride)`，与新语义一致；不要额外传旧目录 |
| `getShellConfig()` 增加 `commandTransport` | CodePIddy extensions 不调用 `getShellConfig()`，无影响 |
| 同时到达的第二个 `prompt()` 改为按 streaming behavior 排队 | 由 Pi core 处理 |
| Codemode、Provider retry、Claude thinking signature、auth helper、Skill 内存等修复 | 由 1.8.0 runtime 自动生效 |

## 已适配的实现

- `McpProtocol` 类型和 `MCP_PROTOCOLS` 常量与 Pi schema 对齐。
- `McpServerSummary` 始终返回有效协议；缺失或未知值按 `auto` 展示。
- `McpServerInput.protocol` 支持 `auto` 和 `2026-07-28`；设为 `auto` 时删除 `mcp.json` 字段，
  继续使用 Pi 默认协商。
- MCP 保存沿用字段补丁，不重建 Provider、服务对象或其他顶层配置。
- MCP 设置新增协议 SelectMenu，并在列表标记显式使用 `2026-07-28` 的服务。
- 单测覆盖默认 / 未知值归一化、字段写入、删除字段、未知字段保留和非法输入。

## 明确不做

- 不向用户暴露 runtime 更新入口。
- 不增加 MCP 协议自动探测 UI；`auto` 的协商由 Pi core 完成。
- 不在客户端执行 MCP command、shell 命令或 OpenRouter 图片请求。
- 不为 Session 目录变化增加兼容启动参数；当前 Pi 1.8 语义就是目标行为。

## 验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run build:codepiddy-runtime
npm run build:codepiddy
```

另需验证打包 runtime CLI 输出 `1.8.0`，并启动 Agent 确认 review / retry / cache-warming /
model-catalog extensions 均无加载错误。

# Pi 1.9.0 客户端适配审计

审计日期：2026-12-10

审计对象：`@earendil-works/pi-coding-agent` 1.9.0

> 历史审计。当前内置 runtime 与最新兼容边界见 [pi-1.10.0-client-audit.md](./pi-1.10.0-client-audit.md)。

## 结论

内置 runtime 已升级到 `1.9.0`。Pi 1.9 无 Breaking Changes；客户端需要跟进的只有
模型 `label` / `rank` 的展示与排序，以及 Codemode 设置面板的默认预算文案。其余变化
（Google AI Ultra 登录、Codemode `api()` 查找、llama.cpp 标签生成、MCP 修复等）由
Pi core 或动态 Provider 列表承载，runtime 同步后自动生效。

参考源：

- `pi.dev/changelog` 与 `pi.dev/changelog/releases/1.9.0`。
- npm 包 `@earendil-works/pi-coding-agent@1.9.0` 的 `CHANGELOG.md`、`docs/` 和 `schemas/`。
- 内置 `packages/coding-agent-runtime` 1.9.0。

## 1.9.0 覆盖矩阵

| 变化 | 客户端处理 |
| --- | --- |
| Google AI Ultra 计划登录（`/login google-ai-ultra`，Gemini 4 Hydrogen/Neon/Carbon、Gemini 3.5 Flash-Lite） | 自动生效。Provider 列表由 Pi auth helper 按内置 runtime 动态返回（`listAuthProviders`），登录 IPC 只传通用 `providerId` / `authType`，没有硬编码方式枚举；同步 runtime 后 `google-ai-ultra` 自动出现在 Provider 设置中 |
| 模型新增 `label` / `rank`（`preset`、`hf cache`、`draft for <preset>` 等标签；rank 跨 provider 统一刻度，`--list-models` 按 provider 内 rank 排序，模糊匹配取最低 rank） | 已适配。`AgentModelOption` 增加 `label` / `rank`，主进程解析 `get_available_models` 时透传；选择器显示标签、搜索匹配标签文本、每个 provider 分组内按 `(rank ?? 0)` 稳定排序，与 Pi CLI 语义一致 |
| llama.cpp 模型标签与排序（loaded 优先，其次 preset / models-dir、其它下载、preset 的下载、draft） | 由 Pi 模型目录生成 `label` + `rank` 后经上一条自动生效。客户端 LlamaCpp 设置页直连 llama.cpp router HTTP API，不依赖 Pi 目录，本身不受影响；仅经 `LLAMA_BASE_URL` 环境变量配置时目录为空是 Pi core 的 catalog refresh 修复，同步后生效 |
| Codemode `api()` 查找、描述缩短约三分之一、工具清单改为 `codemode` system prompt 段落、已连接 MCP 服务器改在该段落列出 | Pi core 承载。客户端 `CodemodeDetailsView` 按 `calls[]` 的 `name` / `args` / `status` 通用渲染，`api()` 调用同样显示，不需要按名称枚举 |
| `codemode.inlineBudget` 默认 3000 → 0 | 未设置时自动取新默认。客户端保存逻辑本来就以 `null` 表示不写字段；设置面板占位文案改为 `0（Pi 默认）` |
| Codemode 工具名大小写/标点不敏感（`tools.Bash`、`tools.MCP__Docs__search`）、`searchTools` namespace 排名修复、`mode: "only"` 工具仍列出声明 | Pi core 承载。`/mcp` 问题提示文案由 Pi 生成，客户端只原样展示 MCP 运行状态错误 |
| `pi.getAllTools()` 报告 `outputSchema` | 扩展 API 新增字段。客户端 model-catalog extension 的工具清单不展示 outputSchema，类型随 SDK pin 更新即可，无需改代码 |
| `ProviderModelConfig` 类型补齐 `samplingParamsByThinkingLevel` 与 classifier 模型 `compat` | 类型修复在 Pi SDK 侧。客户端 `models.json` 保存走 advanced/extra 原样透传，这两个字段本来就能保留；GUI 不新增编辑入口，与现有 `samplingParams` / `compat` 的处理一致。`models.schema.json` 未新增 `label` / `rank` 字段，自定义 Provider GUI 不增加这两个输入 |
| MCP direct 工具参数名被 provider 拒绝时改走 codemode、stdio MCP 包装进程残留、MCP OAuth 回调非 URL 请求 | Pi core 修复，同步后生效 |
| 非法 `keybindings.json` 启动警告并回退默认 | Pi interactive 模式行为。客户端走 RPC 模式，不使用 Pi interactive keybindings，无影响 |
| `pi update` 对 `autoload: false` 项目包条目的副本修复 | CLI 行为。客户端 Pi Packages 页面通过 helper 调用官方命令，无影响 |

## 已适配的实现

- 内置 runtime 通过 `npm run update:pi-runtime -- 1.9.0` 同步完整 `dist`，根目录
  `@codepiddy/pi-runtime-sdk` pin 同步到 1.9.0 并刷新 `package-lock.json`。
- `AgentModelOption` 增加可选的 `label` 与 `rank`；主进程 `getModelSelection`
  解析时只透传非空字符串标签与有限数值 rank，旧 runtime 返回的模型不受影响。
- 模型选择器：搜索文本包含标签；每个 provider 分组内按 `(rank ?? 0)` 稳定排序；
  模型名旁以弱化样式展示标签（如 `preset`、`hf cache`）。
- Codemode 设置面板的工具目录预算占位改为 `0（Pi 默认）`。
- README / PRODUCT / redesign-plan 的内置 Pi 版本引用更新为 1.9.0。

## 明确不做

- 不在自定义 Provider（`models.json`）GUI 中增加 `label` / `rank` 输入：1.9 的
  schema 没有这两个字段，它们由 provider 与 llama.cpp 目录生成。
- 不把 Pi 的模糊模型匹配（最低 rank 优先）复刻到客户端：客户端按精确
  provider/model 选择，rank 只影响列表排序与展示。
- 不向用户暴露 runtime 更新入口；内置 runtime 仍通过仓库脚本升级。

## 验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run prepare:codepiddy-package
node packages/coding-agent-runtime/dist/bundle/cli.js --version
```

另需真实应用验证：启动应用后 Provider 列表出现 `google-ai-ultra`；模型选择器能显示
标签并按 rank 排序；Agent 能在 1.9.0 runtime 上启动且四个内置 extension 无加载错误。

# Pi 1.10.0 客户端适配审计（含 1.9.1）

审计日期：2026-12-12

审计对象：`@earendil-works/pi-coding-agent` 1.10.0（覆盖 1.9.1）

## 结论

内置 runtime 已由 `1.9.0` 升级到 `1.10.0`，一次吃掉 1.9.1 与 1.10.0。两版没有
新增 GUI 专属功能；客户端唯一需要确认的是思考强度菜单对新模型档位的跟随：
`gpt-6.3-astra` 没有「关闭」档、llama.cpp 按 chat template 上报档位。客户端菜单
档位本来就来自 Pi RPC 的 `get_available_thinking_levels`，切模型时 runtime 会把
当前档位夹到新模型可用范围，真实应用集成验证已确认该路径成立，**客户端代码
无需改动**。其余变化由 Pi core 承载，同步后自动生效。

参考源：

- `pi.dev/changelog`、`pi.dev/changelog/releases/1.9.1`、`pi.dev/changelog/releases/1.10.0`。
- npm 包 `@earendil-works/pi-coding-agent@1.10.0` 的 `CHANGELOG.md`。
- 内置 `packages/coding-agent-runtime` 1.10.0。

## 1.9.1 覆盖矩阵

| 变化 | 客户端处理 |
| --- | --- |
| Radius 会员上线；Radius 默认模型改为 `deepseek-v4.1-flash`，退役 `balanced` 虚拟模型 | 自动生效。模型/Provider 列表由 runtime 动态生成，客户端无写死 `balanced` 的引用，`radius` 图标已有；登录页在本次集成测试中确认包含 `radius`。默认模型本身需 Radius 登录态，未在测试 profile 验证 |
| 系统提示词新增 `model` 段并跟随模型切换 | Pi core 行为。客户端不构造系统提示词，四个内置扩展也不基于旧模型名拼提示词，无影响 |
| 导出/分享头部 token 与费用统计与 `/session` 口径统一（补上工具结果、缓存预热、压缩、分支摘要） | 自动生效。分享/导出走 runtime 的 export-html，模板代码（`template.js` 统计段）已按全部 usage 条目累加；本次未走完整分享 UI 流程做端到端数字核对 |
| Windows 下经 `cmd /c x.bat`、`npx` 启动的 MCP 服务器在退出/崩溃后残留、退出或禁用 MCP 时挂死 | runtime 修复。进程树清理在 runtime 的 `utils/shell.js`（Windows 用 `taskkill /T`）。本次未构造真实 MCP 子进程做端到端残留检查 |
| TUI 长转录重绘慢、`pi update` 的 Bun shebang | 与 GUI 无关：转录区是 DOM，应用更新走 GitHub（electron-updater），不适配 |

## 1.10.0 覆盖矩阵

| 变化 | 客户端处理 |
| --- | --- |
| 新增 GPT-6.3 Astra（`gpt-6.3-astra`，openai / openai-codex），拒绝 `none`/`minimal`，`off` 不可用（目录数据 `thinkingLevelMap: { off: null, minimal: low }`） | 自动生效（见验证）。模型目录与图标（openai/openai-codex）都已有；思考菜单无「关闭」且切模型后旧的「关闭」被 runtime 夹为「低」，无残留档位提示 |
| llama.cpp 思考档位按 chat template 的 `reasoning_effort_levels`（如 `low/medium/xhigh`），且在服务器 `reasoning = off` 时也能开启；休眠/未加载保留档位 | 走同一条 RPC 路径，理论上菜单自动只剩模板档位。本次测试机无 llama.cpp 服务，未做端到端验证 |
| **Breaking**：codemode 的 `reachesTools` 不再返回工具；新增 `pi.registerPendingNamespace()` / `getPendingNamespaces()` | 客户端无影响。已搜索客户端与四个内置扩展，均未使用 `reachesTools`，无需迁移；codemode 详情视图按通用状态渲染工具调用，长时间等待（pending namespace）显示为 running |
| codemode 脚本不再等 MCP 服务器连接才开始 | Pi core 行为，GUI 无感；`/mcp` 面板文案由 Pi 生成并原样展示 |
| 系统提示词 `model` 段在模型切换后不再给扩展过时模型名（`before_agent_start`、`ctx.getSystemPromptOptions()`） | Pi core 修复。客户端扩展不读这两个 API 拼提示词，缓存预热扩展只记录 `cache_warming_decision` 数据 |
| 缓存预热 miss 通知不再误怪模型切换（返回模型 ID 与配置不一致时） | Pi core 修复；客户端缓存预热扩展只落盘决策数据、不生成该通知，同步后生效 |
| Windows 大小写不一致时 `AGENTS.md` 重复注入、扩展重复加载、新文件编辑队列冲突 | Pi core 修复，Windows 客户端直接受益，无客户端代码变更 |
| Qwen Token Plan 思考开关 `off` 不再变 `low`、qwen3.6/3.7 思考预算封顶 | AI 层修复，GUI 只发档位，自动生效 |
| TUI 长转录渲染提速（rows 复用、非 ASCII 换行加速） | TUI 专属。GUI 转录区为 DOM 渲染，不适用、不宣称收益 |
| 启动不再播放 Pi→Radius 一次性介绍 | TUI 启动行为，RPC 模式无影响 |

## 已适配的实现

- 内置 runtime 通过 `npm run update:pi-runtime -- 1.10.0` 同步完整 `dist`（含
  1.9.1），根目录 `@codepiddy/pi-runtime-sdk` pin 同步到 1.10.0 并刷新
  `package-lock.json`；runtime 包自身的 pin 与 lock 由更新脚本同步。
- 客户端与扩展代码零改动：思考强度菜单本来就以 Pi 返回的可用档位为准，且对
  「当前档位不在可用列表」的残留状态已有提示。新 SDK 类型中新增的
  `registerPendingNamespace` 客户端未使用，不需要接入。
- README / PRODUCT / redesign-plan 的内置 Pi 版本引用更新为 1.10.0。

## 明确不做

- 不为 Astra 在客户端写死档位夹紧：runtime 的 `setModel`/`setThinkingLevel`
  已负责夹紧，客户端在选择器刷新后读取到的就是有效值，重复实现只会漂移。
- 不把 TUI 渲染性能优化算作 GUI 收益。
- 不向用户暴露 runtime 更新入口；内置 runtime 仍通过仓库脚本升级。

## 验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run test --workspace=@codepiddy/desktop
npm run prepare:codepiddy-package
node packages/coding-agent-runtime/dist/bundle/cli.js --version
```

真实应用集成（Playwright `_electron.launch` 启动真实构建，临时
`--user-data-dir` profile、`PI_CODING_AGENT_DIR` 指向临时 agent 目录并放入假的
openai api_key 使模型目录可用，不发真实请求）：

- `getPiRuntimeStatus()` 返回 bundled/running 均为 `1.10.0`；auth Provider 列表
  包含 `radius`、`openai`（configured）。
- 模型选择器能列出并切到 `gpt-6.3-astra`；切之前在 GPT-5.5 上把思考强度设为
  「关闭」，切到 Astra 后强度被夹为「低」，菜单档位为低/中/高/极高/最高，
  无「关闭」、无残留档位提示；控制台无扩展加载错误。
- AI 层直接调用验证：Astra 目录数据的 `thinkingLevelMap` 为
  `off: null, minimal: low`，`clampThinkingLevel(astra, off)` 返回最小可用档。

未验证（缺条件，不冒充已测）：Radius 登录后的默认模型、llama.cpp 模板档位、
真实 MCP 子进程在退出/重连后的残留、分享导出端到端数字核对。

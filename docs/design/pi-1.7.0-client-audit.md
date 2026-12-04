# Pi 1.7.0 客户端适配审计

> 历史审计。当前内置 runtime 与最新兼容边界见 [pi-1.8.0-client-audit.md](./pi-1.8.0-client-audit.md)。

审计日期：2026-12-02（2026-12-03 线上复核）

审计对象：`@earendil-works/pi-coding-agent` 1.7.0

审计基线：CodePIddy `v0.2.0` 起，内置 runtime 从 1.1.0 升级到 1.7.0；`v0.3.0` 完成适配收口。

## 结论

内置 runtime 已升级到 `1.7.0`，批次 79-83 已完成客户端语义适配。2026-12-03 再次核对
pi.dev/changelog 与 npm latest，线上最新版本仍为 1.7.0；1.2.0 到 1.7.0 的客户端相关变化已全部归类。

已验证：

- `packages/coding-agent-runtime/package.json` 和锁文件为 `1.7.0`。
- `node packages/coding-agent-runtime/dist/bundle/cli.js --version` 输出 `1.7.0`。
- `npm run build:codepiddy-runtime` 成功。
- `npm run check` 通过。
- `npm run typecheck --workspace=@codepiddy/desktop` 通过。
- 1.7 RPC 与 `review` / `retry` / `cache-warming` / `model-catalog` 扩展启动 smoke test 通过，stderr 无扩展加载错误。
- 打包 runtime 的 `pi-auth-helper.mjs --action list` 和 `pi-package-helper.mjs --action list` smoke 通过。
- RPC 命令集合与 1.1.0 对比没有增删；现有 RPC 封装不需要按命令名迁移。

参考源：

- npm 包 `@earendil-works/pi-coding-agent@1.7.0` 的 `CHANGELOG.md`。
- 同版本 `docs/settings.md`、`docs/models-configuration.md`、`docs/codemode.md`、`docs/packages.md`、`docs/rpc.md`、`docs/sdk.md`。
- 同版本 `schemas/settings.schema.json`、`schemas/models.schema.json`。
- 仓库中的 `packages/coding-agent` 仍是较早的上游源码副本，不能作为 1.7 行为参考；内置行为以 `packages/coding-agent-runtime` 和 npm 1.7.0 包为准。

## 1.2.0 -> 1.7.0 版本覆盖矩阵

这不是 changelog 逐条复制。1.2.0 到 1.7.0 的每个 release 已审计；下表列出会影响桌面客户端的项目以及归属。纯 core、TUI、terminal 修复只在这里归类，不重复抄写所有 issue 文案。

| 版本 | 客户端相关变化 | CodePIddy 处理 |
| --- | --- | --- |
| 1.2.0 | OpenRouter per-key 模型目录；公开配置 schema；Codemode 耗时 / 参数约束；`before_agent_start` 类型与忙碌时机变化；MCP list resources 改为布尔值；移除 experimental server/client/plugin | Provider 登录后目录刷新已完成于批次 82；Codemode 耗时现有解析已兼容；MCP 客户端不读取 resources 数量，无需改；extension 事件类型变化归批次 79；移除项不影响当前客户端 |
| 1.3.0 | `sessionShareDestination`；保持 prompt cache 的 thinking 切换；恢复 Session 的 active tools；干净模型切换 | 分享目标归批次 80；取消 Session 主动 tools 覆盖、模型切换行为由 core 自动生效；thinking cache 由 core 自动生效 |
| 1.4.0 | classifier 图片输入；models schema 参考；Codemode worker 排队；并发 extension dialogs 修复；summary 输出上限；Rex terminal | classifier / image 展示归批次 81；models 新字段归批次 80；并发 extension dialogs 归批次 83 队列化；其余由 core 自动生效；Rex 不适用 Electron |
| 1.5.0 | Package changelog；流式性能；自定义 self-update；pi-schema 工具参数校验；`cost.totalFromProvider`；`responseModel`；device-code 登录交互 | Package changelog 已完成于批次 82；actual cost / responseModel 归批次 81；self-update 是开发者管理 runtime，不在 GUI 暴露；其余 core 自动生效或由现有 auth helper 复用 SDK |
| 1.5.1 | 无会话 `pi auth login/logout`；idle cache warming；Anthropic message threads；Copilot classifier；Package update result summaries | 现有 GUI 已走 SDK auth helper，保留；cache warming 已有 idle 模式；threads 由 core 自动生效；classifier 展示归批次 81；Package update result 已完成于批次 82 |
| 1.5.2 | 原工作目录丢失时 Fork Session；import 重复文件修复 | Continue / Fork / Cancel 归批次 80；文件去重由 core 自动生效 |
| 1.6.0 | GPT-6.2；extension render 返回只读数组；reasoning drop notice；通用 runtime diagnostics；find 路径语义；llama.cpp 默认端口改为 9931；默认模型更新 | 模型目录由 runtime 自动更新；现有四个 extension 不使用自定义 render；reasoning notice 随批次 79；通用 runtime diagnostics 归批次 83；find 语义 core 自动生效；客户端 llama.cpp 默认 URL 已完成于批次 82；默认模型随 core |
| 1.6.1 | Decision model / codemode classify；notices 拆成四项；`blockedKind`；`fullOutputError`；Windows Git Bash 探测 | classify / decision 归批次 81；notices 归批次 79；`blockedKind` 是 terminal program status，不适用 GUI；`fullOutputError` 已完成于批次 82；Git Bash 探测由 core 自动生效 |
| 1.7.0 | terminal resume；Codemode 生图；Copilot cache；删除 Telemetry；`--agent-dir`；Radius / image catalog；非法 models.json diagnostics | terminal resume 不适用 GUI；生图归批次 81；cache 由 core；Telemetry 删除归批次 79；客户端继续使用 `PI_CODING_AGENT_DIR`，不改 GUI runtime 目录；模型目录归批次 81 / 82；diagnostics 归批次 80 |

覆盖结论：

- 1.2.0 到 1.7.0 所有客户端相关变化都已在上表归类。
- 每项需要客户端动作的内容都已映射到批次 79-83，没有未归属的功能项。
- 纯 core 修复、TUI 行为和开发者侧 self-update 不进入 GUI 批次，这是边界决定，不是漏项。

### 批次 83 线上复核补漏

2026-12-03 复核 pi.dev/changelog、npm `@earendil-works/pi-coding-agent@1.7.0` 和本地 runtime
完整 CHANGELOG 后，补出两项此前遗漏但会影响 GUI 的行为：

| 来源 | 客户端影响 | 批次 83 处理 |
| --- | --- | --- |
| 1.4.0 并发 extension dialogs | 第二个 `select / confirm / input / editor` 请求会覆盖第一个，前一个 Promise 无法结算 | main 和 renderer 都改为按 requestId FIFO 队列；响应第一个后自动显示下一个 |
| 1.6.0 通用 runtime diagnostics | 旧解析只识别 `models.json error`，项目 extension 加载失败、无匹配 enabledModels 等 warning 会丢失 | stderr 解析全部 `Warning: / Error:`，source 区分 `models / runtime`，Agent 页用持久 StateBlock 显示 |

其余项目无需新增 GUI 功能：`$schema` 文件由客户端无损保留；OSC 52 / OSC 7577 / `blockedKind`
属于终端协议；`before_agent_start`、Anthropic threads、自动 retry、prompt cache、find 语义、
classifier 图片输入和默认模型更新由 Pi core 处理。`--agent-dir` 不暴露为用户可配 runtime 目录。

## P0：批次 79 已验收

### 1. 删除 Telemetry 设置

Pi 1.7.0 删除了安装遥测、`enableInstallTelemetry` 和 `PI_TELEMETRY`。客户端当前仍提供 Telemetry 页面并写这个字段，1.7 不会消费。

处理：

- 删除设置页 Telemetry 分区。
- 删除 shared 类型、IPC、settings-store 读写和 Telemetry 单测。
- 不提供服务端不存在的新开关。

验收：

- 设置页不再出现 Telemetry。
- 新写入的 `settings.json` 不再增加 `enableInstallTelemetry`。
- 旧字段即使存在也不会被客户端当作有效状态展示。

### 2. Cache 通知改为 Pi 1.7 的 `notices`

Pi 1.7.0 用以下四项取代 `showCacheMissNotices`：

- `notices.cacheMisses`
- `notices.cacheWarming`
- `notices.compactionCosts`
- `notices.reasoningDrops`

旧值由 Pi 迁移到四项，但客户端仍只写旧字段。

处理：

- shared 类型改成 `notices` 对象。
- 设置页提供四个独立复选框，全部走 `SettingsCheckbox`。
- 合并写 `settings.json`，保留其他字段。
- 读取时兼容旧 `showCacheMissNotices`，展示 Pi 实际迁移后的四项值，但保存只写新格式。

验收：

- 四项独立保存、独立清除。
- 运行中 Agent 延后生效，空闲 Agent 自动重连。
- 单测覆盖旧值迁移、合并写入、保留其他 settings 和非法输入。

### 3. 扩展类型基线对齐

当前四个 CodePIddy extension 的 workspace 类型仍指向 `packages/coding-agent` 0.85.1；实际运行加载的是 1.7 runtime。部分新事件通过本地窄化声明或 `unknown` cast 使用，容易在下次核心升级时漏掉真实类型变化。

处理：

- 为 CodePIddy extension 提供只读的 1.7 SDK 类型入口。
- extension 保持 bundled external host API，不把 runtime 实际安装包打进扩展。
- `cache_warming_decision`、model registry 和 tool inventory 尽量使用 1.7 官方类型，减少手写镜像类型。

验收：

- 四个 extension 的 typecheck 以 1.7 类型为准。
- 包内不出现第二份 `@earendil-works/pi-coding-agent` 运行实例。

## P1：用户可见兼容缺口

### 4. Session 工作目录不存在时的 Fork

Pi 1.5.2 起在恢复 Session 时，如果原工作目录已不存在，会提供 `Continue` / `Fork` / `Cancel`；Fork 会把 Session 复制到当前目录并生成新 ID。客户端当前 Session 切换入口需要验证并补同样决策。

状态：已完成（批次 80，代码提交 `dd9007691`）。Continue 使用公开 SDK 的 cwd override；
Fork 使用 `SessionManager.forkFrom()`；新建 Session 的 `cwdExists` 和跨项目异步列表覆盖也已修复。

验收：

- 删除或重命名测试项目目录后打开旧 Session。
- 可选择继续、Fork 到当前项目或取消。
- Fork 后旧目录不再反复提示。

### 5. 分享目标设置

Pi 1.3.0 新增 `sessionShareDestination: "auto" | "gist" | "radius"`。客户端分享页目前有自己的选择状态，需要与 Pi 原生设置对齐，避免 GUI 和 `/share` 行为不同。

状态：已完成（批次 80）。设置页只读写 Pi 原生 `settings.json`；`auto` 在 Radius 可用时使用
Radius，否则使用 GitHub gist。

验收：

- 分享设置读写 Pi 原生 `settings.json`。
- `auto` 在 Radius 可用时使用 Radius，否则使用 GitHub gist。
- 分享弹窗显示实际目标，不再维护第二套持久偏好。

### 6. Provider / Model 新 schema 字段

1.7 schema 新增或明确了以下字段：

- `cost.imageOutput`
- request-wide `cost.tiers`
- `samplingParamsByThinkingLevel`
- provider / model `compat.requiresToolsWithToolHistory`
- `compat.supportsStrictMode`
- `compat.supportsMessageThreads`
- classifier 的 `compat.imageInput` / `sendImageOptInHeader`

现有无损保存不会丢这些字段，但基础编辑器看不到，也没有校验提示。

处理：

- 先继续用受控高级 JSON 保住未知字段。
- 为高频字段补结构化编辑，不重建 model 对象。
- 增加 Pi 1.7 models schema 的字段提示和非法输入错误。

### 7. 模型配置诊断

Pi 1.7 会在 `createAgentSessionServices()` 的 `diagnostics` 中报告非法 `models.json`，例如把 `contextWindow` 写成字符串。客户端需要把 Agent 启动诊断显示为持久 `StateBlock`，而不是只在后续表现为“模型不存在”或“没有 API Key”。

状态：已完成（批次 80）。Agent stderr 中的 `models.json error` 会进入运行时诊断，Provider /
模型页的 resources helper 也返回完整 schema 错误。

验收：

- 写入非法 `models.json` 后，Provider 页和 Agent 启动状态能看到文件级错误。
- 不吞掉 warning。

### 8. Codemode 分类与生图

Pi 1.7 支持：

- `models.classify()` 接收图片。
- `models.generateImages()`。
- OpenRouter 的 `aspectRatio` / `size`。
- Radius 图像生成。
- 生成的图片通过 codemode `image()` 输出，并写入临时文件。

状态：已完成（批次 81，代码提交 `aa25306`）。Codemode tool result 的 image content 会进入转录项，
在工具卡内按原顺序展示，并保留 Pi 写出的临时文件 basename；历史恢复和实时
`tool_execution_update / end` 共用同一解析。

处理：

- 从 tool result 的 image content 或结果路径展示内联缩略图。
- 保持图片是工具结果，不另造“生图工作流”。
- 不把 base64 塞进日志或诊断包。

### 9. Usage 成本来源与实际模型

Pi 1.5 起 usage 增加 `cost.totalFromProvider`，Radius 等 pi-messages provider 的 assistant message 可带 `responseModel`。

状态：已完成（批次 81，代码提交 `aa25306`）。逐轮页脚区分 `实付 / 估算 / 混合`，并把 assistant
message 和 Codemode nested tool usage 合并统计；`responseModel` 与请求模型不同时显示
`请求模型 → 实际模型`。缺失 `totalFromProvider` 的旧会话继续按目录估算处理。

处理：

- 运行统计区分 provider 实际账单与目录估算。
- 虚拟模型或 Radius 返回 `responseModel` 时显示实际模型。
- 纯 chat 行为仍以 Pi 返回字段为准，不自行推断。

## P2：原生新能力与体验增强

### 10. Pi Package 更新摘要与 changelog

Pi 1.5 起 `PackageManager.update()` 通过 `result` progress event 返回每个包的变化；Pi 还支持 `pi.changelogPath` 和全局 `collapseChangelog`。

处理：

- 更新单包时收集并展示 `npm:foo 1.2.0 -> 1.3.0` 一类结果。
- 区分 unchanged / skipped / warning。
- 展示或折叠更新后的 package changelog，不复制 core 的解析逻辑。

状态：已完成（批次 82，代码提交 `efc0b482e`）。`PiPackageManager.update()` 保留 Pi 的 `result`
progress event，返回 updated / unchanged / skipped / warning；changelog 由 runtime 的
`parseChangelog` / `getNewEntries` 解析并遵循 `pi.changelogPath` 与 `collapseChangelog`。

### 11. 全量模型目录状态刷新

批次 72 已能读取 chat / virtual / classifier / image。1.7 的 provider 登录、OpenRouter per-key 目录和 Radius 目录会动态变化。

处理：

- 登录、退出、Provider 保存和模型刷新后重新生成 catalog snapshot。
- 在目录页显示最后刷新时间和错误。
- 不把 classifier / image 塞进普通 chat 模型选择器。

状态：已完成（批次 82，代码提交 `efc0b482e`）。凭据登录、退出和 Provider 保存会递增目录刷新 token；
`listPiResources({ refreshCatalog: true })` 调用 Pi `ModelRuntime.refresh({ allowNetwork: true,
force: true })`，并重新计算 chat / classifier / image 可用性。

### 12. Bash 截断错误与图片路径

Pi 1.6.1 在 bash details 中增加 `fullOutputError`。客户端已有完整输出路径展示，但截断文件保存失败时需要明确原因。

处理：

- Tool Card 检测 `fullOutputError`。
- 仍展示截断后的输出，不把诊断塞进模型正文。

状态：已完成（批次 82，代码提交 `efc0b482e`）。shell Tool Card 读取 details.fullOutputError，并用紧凑
`StateBlock tone="warning"` 说明完整输出为什么未能保存。

### 13. llama.cpp 默认端口对齐

Pi 1.6.0 把内置 llama.cpp 默认连接从 `http://127.0.0.1:8080` 改为 `http://127.0.0.1:9931`。客户端编辑器和主进程 manager 原本仍写 8080，会让默认启动路径与 Pi 原生不一致；批次 82 已统一。

处理：

- 只修改 CodePIddy 的默认值和 placeholder。
- 已明确配置的用户 URL 不回写、不迁移。

验收：

- 新安装 / 未配置时显示并请求 `9931`。
- 自定义 URL 仍原样保存。

状态：已完成（批次 82，代码提交 `efc0b482e`）。主进程和 renderer 共用 desktop 内的默认常量
`http://127.0.0.1:9931`；已保存的自定义 URL 不迁移、不回写。

## 明确不做

以下属于 Pi TUI / terminal 专属能力，GUI 不照搬：

- OSC 7501 program status。
- OSC 7577 terminal session resume。
- Kitty / iTerm2 / Rex 终端图片协议。
- TUI keybinding、fullscreen viewport、mouse wheel 和 terminal theme。
- `!` / `!!` 输入语法。

以下由 Pi core 自动处理，客户端不复制实现：

- Anthropic message threads。
- 自动 retry、context overflow recovery 和 prompt cache 保留。
- model thinking-level 缓存优化。
- find / grep / ls 工具语义。
- MCP stdio / SSE 性能和消息大小限制。
- 普通 Markdown / Mermaid / LaTeX 的 core 解析能力。

## 建议批次

| 批次 | 范围 | 依赖 |
| --- | --- | --- |
| 79 | P0 Telemetry 删除、Cache notices 四项、扩展类型基线 | 已验收，代码提交 `f9ade1426` |
| 80 | Session 缺失目录 Fork、分享目标、模型诊断 | 已验收，代码提交 `dd9007691` |
| 81 | Codemode 图片、usage 实际成本、responseModel | 已验收，代码提交 `aa25306` |
| 82 | Pi Package 更新摘要 / changelog、模型目录刷新、Bash 截断错误、llama.cpp 默认端口 | 已验收，代码提交 `efc0b482e` |
| 83 | 真实 Electron 全量回归、README / PRODUCT / DESIGN / audit 收口、版本发布 | 批次 79-82 |

批次 79 完成前，不再叠加新的自研编排、权限、搜索或 runtime 更新入口。

## 每批验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run build:codepiddy
```

涉及 runtime 或 Provider：

```powershell
npm run build:codepiddy-runtime
node packages/coding-agent-runtime/dist/bundle/cli.js --version
```

UI 批次需要用 `?demo=1` 做宽 / 窄窗截图，并在真实 Electron 中验证 Agent 启动、Session 切换、设置保存和运行中延后生效。

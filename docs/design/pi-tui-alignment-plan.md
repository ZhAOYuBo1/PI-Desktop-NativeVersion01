# Pi TUI 对齐工程计划

制定日期：2026-12-10
状态：9 项已全部实现并通过真实应用集成验证（2026-12-10），待提交。

## 目标

CodePIddy 是 GUI 客户端，但底层与 Pi TUI 共用同一套 Pi core 和 `settings.json`。凡是
语义由 Pi 核心定义的功能（设置键、事件语义、匹配规则），客户端实现必须与 Pi 原生
TUI 一致；凡是纯展示形态（终端组件vs GUI 组件），按 GUI 习惯适配。逐项审计后确认
的 9 项在此跟踪，另有一批已确认不对齐/已对齐的项一并记录在案。

## 当前基线

- 分支 `main`，HEAD=`1ce274271`（圆环实时刷新，已提交）。
- GitHub Release v0.3.5 已替换为含以下修复的构建：token 气泡换行、模型选择器裁剪修复
  （tag `v0.3.5` 指向 `ac6eb8b`）。圆环修复（`1ce274271`）尚不在任何 Release 中，
  随下一个 Release 发布。
- 每项改动完成后必须：`npm run check`、桌面构建、用真实 Electron 应用（临时
  `--user-data-dir` / 临时 `PI_CODING_AGENT_DIR`）走真实流程截图或读数验证。
  `?demo=1` 只算 UI 检查，不能顶替集成测试。

完成记录（2026-12-10，逐项真实 Electron 应用验证，临时 profile + 假 Pi fixture 走真实 preload IPC）：

1. followUp：运行中 Alt+Enter 排队，气泡已有"已排队等待"标记（fixture 记录到 streamingBehavior=followUp）。
2. hideThinkingBlock：Pi 设置 true 时思考块整体不渲染，false 保持原偏好（两轮真实启动对比截图）。
3. images.blockImages：主进程 prompt 路径拦截，toast 提示且附件保留在输入框（fixture 记录 prompt 无图/有图对照）。
4. 中止恢复：运行中发送的排队文本（steer/followUp）未被 Pi 历史收录则中止后还原进输入框并移除本地气泡。
5. custom_message 兜底渲染为系统行。
6. 技能块折行（名称+位置），展开看全文，块后正文照常渲染。
7. 模型搜索打分移植 Pi fuzzyFilter（与原生对 10 组查询 parity 测试全一致；真实选择器验证 op4/3b/gpt5 排序）。
8. 重试默认值对齐 3/2000/60000（真实启动后 settings.json 已核对）。
9. Ctrl+O 按会话切换全部工具卡+过程组+技能块展开态，逐卡手动 pin 保持最高优先级。

## 已确认要做的 9 项

### 1. 追问模式（followUp 通道）

- Pi 原生：Enter 发送 = steer（注入当前运行）；`app.message.followUp`
  （Windows 默认 Ctrl+Q、其他平台 Alt+Enter，见 runtime `dist/core/keybindings.js:55`）
  = followUp（排队到本轮结束）。`settings.json` 的 `steeringMode`/`followUpMode`
  只控制排空节奏（one-at-a-time / all），由 Pi 核心处理，客户端不用管。
- 客户端现状：运行中发送写死 `steer`（`App.tsx` 发送路径约 5199/5213 行），
  没有 followUp 通道；用户不能排队，只能注入。
- 已定方案（GUI 适配）：Enter 保持 steer；Alt+Enter 发 followUp
  （Windows 不用 Ctrl+Q，是 GUI 里容易和关闭混淆的键）；气泡标记沿用已有的
  "已排队等待"；输入框提示文案补 Alt+Enter 说明。不做全局模式开关。
- 触点：`App.tsx` composer 键盘处理与 `sendAgentPrompt` 调用
  （`streamingBehavior` 按快捷键区分）、`message-delivery` 标签已有。
- 验证：假 Pi 或真实模型下，运行中用 Alt+Enter 发排队消息，确认本轮结束后才被
  处理且气泡标记为"已排队等待"。

### 2. 思考可见性对齐 hideThinkingBlock

- Pi 原生：设置 `hideThinkingBlock`（bool，默认 false）为 true 时思考块整体不显示。
- 客户端现状：自有 `compact|detailed` 本地偏好（`transcript-preferences.ts`），
  不读该设置。
- 已定方案：叠加一层——Pi 设置为 true 时整体不渲染思考块（优先于本地偏好）；
  false 时保持现有 compact/detailed 和逐块展开记忆。
- 触点：主进程设置快照新增字段（走 Pi settings.json 读取路径）、
  `AssistantThinkingPart` 渲染入口。

### 3. 图片发送开关对齐 images.blockImages

- Pi 原生：`images.blockImages` 为 true 时禁止把图片发给模型提供商（发送侧拦截，
  与显示无关）；`images.autoResize` 默认 true 由核心处理。
- 客户端现状：不查该设置，附件图片照常发送。
- 已定方案（用户确认按此做）：设置开启时，发送时剥离图片并给出提示
  （toast 说明已被 Pi 设置拦截），附件留在输入框可再发；图片显示不受影响。
- 触点：主进程 prompt 路径读 Pi 设置（settings-store 已有 Pi settings 读取），
  或渲染层发送前拦截并 toast；二选一时优先主进程统一拦截（所有发送路径都覆盖）。

### 4. 中止后排队消息恢复

- Pi 原生：中止时把还没投递的排队消息还原回编辑器。
- 客户端现状：中止只调 abort 并清 UI 状态；已发送的草稿已清空，排队中的文本丢失，
  转录里还留着"已追加到当前运行/已排队等待"的气泡。
- 已定方案：对齐 Pi——已投递并被 Pi 消费的 steer 无法还原，不管；还没投递的
  followUp 文本还原进输入框。话术以 Pi TUI 的 restoreQueuedMessagesToEditor 为准。
- 触点：`App.tsx` 的 `abortAgent`（约 5286 行）+ 项 1 落地后的 delivery 标记；
  需要能判断哪些用户条目已被 Pi 历史收录（对照刷新后的 entries）。

### 5. 自定义消息兜底渲染（不做通用渲染器宿主）

- Pi 原生：扩展注册渲染器工厂产出终端组件渲染 custom_message。
- 判断：GUI 无法复用终端组件，为每个扩展写 GUI 渲染器成本不成比例，不做。
- 已定方案：客户端历史转换现在对 custom 类条目直接跳过（丢弃），改为兜底渲染成
  系统行（提取文本内容显示），至少不消失；已知类型的结构化渲染以后按需单独加。
- 触点：`App.tsx` 历史转换（约 745-830 行的 entry 类型分支）、
  `TranscriptEventRow` 或系统条目样式。

### 6. 技能调用折叠渲染

- Pi 原生（已核实源码）：用户消息开头若是 `<skill name=".." location="..">..</skill>`
  块（`parseSkillBlock`，见 runtime `dist/core/agent-session.js:63`），TUI 只渲染
  可折叠技能行（默认折叠，展开态跟随 Ctrl+O），块后的用户原文另起一段正常渲染。
- 客户端现状：整段原文（含技能全文）摊在用户气泡里。
- 已定方案：同规则解析——技能块折行显示（名称+位置），展开看全文；块后文本正常
  用户消息渲染；展开态跟随项 9 的 Ctrl+O。
- 触点：用户消息渲染路径（`AssistantParts` 之外的 user 分支 / `TranscriptMessage`）。

### 7. 模型搜索打分对齐

- Pi 原生：`dist/modes/interactive/model-search.js`——搜索文本为
  `provider provider/id provider id + 名称 + 标签`，模糊子序列打分，
  rank 惩罚 = rank×5（`getModelSearchPenalty`）。
- 客户端现状：子串包含过滤（标签已拼入搜索串）+ 按 rank 稳定排序。
- 已定方案：移植打分逻辑（子序列匹配得分 + 词界奖励 − rank×5），保持选择器交互，
  结果顺序与 TUI 一致。

### 8. 网关重试默认值对齐 Pi schema

- 扩展本身没问题：只接管 Pi 原生不认的网关限流错误，复用同一退避参数读法。
- 客户端现状默认值与 Pi schema 不一致：扩展默认 5 次 / 1 秒起 / 上限 5 秒，
  Pi schema 默认 3 次 / 2 秒起 / 上限 60 秒；外壳写进 settings.json 的默认也一样。
- 已定方案：扩展 `DEFAULT_RETRY_POLICY` 与外壳写入默认都改成 Pi schema 默认
  （3 / 2000 / 60000），保持 `enabled` 语义。
- 触点：`packages/codepiddy-retry-extension/src/retry-policy.ts`、
  `packages/codepiddy-desktop/src/main/settings-store.ts` 的 retry 写入。

### 9. Ctrl+O 全局展开/收起工具输出

- Pi 原生：Ctrl+O 切 `toolOutputExpanded`，影响工具输出和技能块的默认展开。
- 客户端现状：逐卡点击 + 整组自动折叠，没有全局开关。
- 已定方案（用户拍板，不要按钮）：Ctrl+O 切换当前会话全部工具卡的展开态，
  按会话记住（走现有转录视图状态持久化），技能块跟随同一状态。
  实现前先确认 Electron/原生菜单没占用 Ctrl+O，有冲突退 Alt+O。
- 触点：`App.tsx` 全局快捷键处理、`ToolCallCard` 的展开判定
  （`tool-collapse.ts` 的 `resolveToolExpanded` 增加会话级覆盖）、技能块（项 6）。

## 已确认不对齐（保持客户端原生做法）

- 工具卡折叠模型（逐卡记忆 + 整组自动折叠 + 详情驻留）保留，不退回 Pi 全局开关。
- 会话侧栏分组 + 拖拽排序保留；会话内跳转用定位条只滚动，Fork 走新建会话
  （RPC 未暴露 `navigateTree`，已确认）。
- 输入框：客户端持久化历史（per-agent 上下键）保留，不引入 Pi 的
  `keybindings.json`（终端键位体系不适配 GUI；Pi 1.9 的非法文件警告是
  interactive 专属，客户端不跟）。
- 外部编辑器（Pi 的 Ctrl+G 开 $EDITOR）：GUI 模态文本框保留，不对齐。
- 登录流程：保留 helper 通用提示流；Radius 登录行的流光动画是 TUI 装饰，不做。
- 主题/亚克力材质/Mermaid 真渲染/启动画面：保留客户端做法。

## 已核实无需再动

- 模型范围（scoped）解析走 Pi SDK 的 `resolveModelScopeWithDiagnostics`
  （`pi-resource-helper.mjs`），已经是原生语义。
- 上下文占用：改为事件驱动刷新（`message_end`/`tool_execution_end` 后用统计接口
  只刷用量字段），与 Pi 页脚"每次渲染现算"对齐，已于 `1ce274271` 落地。
- 缓存预热观察扩展仍有必要：Pi 1.9 的 RPC 统计结果仍不含预热状态
  （`getContextUsage` 在进程内，但 stats 接口未暴露该字段）。
- 分支摘要（branch_summary）条目客户端已有渲染路径。

## 实施顺序建议

1. 小改动先行：8（默认值）、2（hideThinkingBlock）、3（blockImages 拦截）
2. 语义通道：1（followUp 发送）、4（中止恢复，与 1 一起验收）
3. 渲染类：5（自定义兜底）、6（技能折叠）、9（Ctrl+O，与 6 联动）
4. 匹配类：7（搜索打分）

每项验收：真实 Electron 应用走真实流程（临时 profile），流式时序类用假 Pi
fixture（`CODEPIDDY_PI_CLI` 指向可编程 RPC 假实现，参考本轮圆环验证的做法）。

## 关键参考坐标

- Pi 1.9 源码（内置 runtime）：`packages/coding-agent-runtime/dist/`
  - 页脚现算：`modes/interactive/components/footer.js`（`getSessionStats`/render）
  - 上下文公式：`core/agent-session.js` `getContextUsage` (3636 行起)、
    `core/compaction/compaction.js` `calculateContextTokens` (65 行起)、
    `estimateProjectedContextTokens` (137 行起)
  - 技能块解析：`core/agent-session.js` `parseSkillBlock` (63 行)
  - 模型搜索：`modes/interactive/model-search.js`
  - 追问键位：`core/keybindings.js` 的 `app.message.followUp`
- 客户端发送/中止：`packages/codepiddy-desktop/src/renderer/App.tsx`
  （发送路径约 5199/5213 行、abortAgent 约 5286 行、上下文圆环 `ContextGauge` 2037 行起）
- 设置读写：`packages/codepiddy-desktop/src/main/settings-store.ts`
- 转录条目转换：`App.tsx` 约 745-830 行

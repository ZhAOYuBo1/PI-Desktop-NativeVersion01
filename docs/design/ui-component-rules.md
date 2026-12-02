# CodePIddy UI Component Rules

> 目的：同一种交互只允许一个组件实现。后续新增或修改 UI 时，先复用这里的组件，不要再写第二种样式或第二套交互。

## 核心规则

1. **临时消息只走 `SettingsToast`**
   - 文件：`packages/codepiddy-desktop/src/renderer/components/settings-toast.tsx`
   - 适用于成功、失败、短提示、带详情、带路径、可撤销动作。
   - 关闭按钮必须是消息最右侧的 `×`。
   - 临时消息不能改成常驻卡片；需要常驻时使用 `StateBlock`。

2. **持久内联状态只走 `StateBlock`**
   - 文件：`packages/codepiddy-desktop/src/renderer/components/state-block.tsx`
   - 适用于空态、加载态、错误态、警告态，以及需要长期留在页面里的说明。
   - 使用 `tone`：`neutral | success | warning | error | loading`。
   - 使用 `compact` 表示工具条或窄面板里的紧凑状态。

3. **所有复选框只走 `SettingsCheckbox`**
   - 文件：`packages/codepiddy-desktop/src/renderer/components/settings-checkbox.tsx`
   - 统一 16px 框体、真实 `Check` 勾号、选中/禁用/焦点态。
   - `labelClickable=true`：复选框和文案可点，适用于普通设置项。
   - `labelClickable=false`：只有复选框本身可点，适用于诊断会话这类需要限制点击范围的场景。
   - 不要直接写原生 `input type="checkbox"`，除非是在组件内部。

4. **所有弹层只走 `ModalShell`**
   - 文件：`packages/codepiddy-desktop/src/renderer/components/modal-shell.tsx`
   - 统一遮罩、顶部右侧关闭按钮、底部 actions、关闭禁用状态和点击遮罩规则。
   - Esc 关闭当前最上层弹层；异步提交或 `closeDisabled` 时不得关闭。
   - 打开时自动聚焦第一个输入框或操作按钮，Tab / Shift+Tab 必须留在弹层内，关闭后焦点回到触发元素。
   - `backdropDismiss=false`：权限请求等不允许点遮罩关闭的弹层。
   - `closeDisabled=true`：异步提交中禁止关闭。
   - 关闭按钮统一使用 `ModalCloseButton` / `AppIcon name="close"`，不要手写 `×` 字符。
   - 单行输入弹层必须支持 Enter 提交；多行编辑器保留 Enter 换行，只对明确的提交快捷键响应。

5. **菜单和 Popover 必须具备桌面端关闭与键盘行为**
   - 适用于 Agent 更多菜单、工作区右键菜单、`SelectMenu`、模型选择器和思考强度 Popover。
   - 点击浮层外部必须关闭；Esc 必须关闭并把焦点还给触发按钮。
   - 菜单项使用 `role="menuitem"`，打开后聚焦第一项，上下方向键循环移动。
   - 选择器打开后支持方向键、Enter 和 Esc；不要只支持鼠标。

6. **设置分区切换只动画右侧内容**
   - 设置左侧导航在切换分类时不得卸载、缩放或位移。
   - 只对 `.settings-content` 中当前可见的分区做 160ms 透明度与 2px 位移淡入；不要重挂载整个设置页。
   - `prefers-reduced-motion: reduce` 下关闭分区动画和导航颜色过渡。
   - 切换分类时先把右侧滚动位置归零，再显示目标分区，避免长短页面切换时跳动。

7. **启动过渡和就绪页使用静态 π 标识**
   - 文件：`components/startup-splash.tsx`、`components/pi-ready-screen.tsx`、`components/pi-mark.tsx`
   - 软件启动和项目已打开但未选 Session 时都使用该页，不自动恢复上次 Agent Session。
   - 启动过渡是纯色背景上的单块 π 标识，最短展示 760ms 后淡出。
   - 就绪页 π 标识必须使用 `PiMark` 的单块填充，不能复用加载器的分条色带。
   - 标识悬停允许 2px 内抬升和小角度倾斜，点击可重播一次进入动效。
   - 点击同时触发一圈淡环和 14 个局部粒子；粒子以墨色 / 弱墨色为主，只保留少量强调蓝，整个 burst 约 500ms 后完全消失。
   - 标题和操作可以做 4px 以内的错峰淡入；不得增加持续旋转、呼吸光晕或粒子背景。
   - `prefers-reduced-motion: reduce` 下直接显示完整标识和操作。

## 组件边界

- 下拉选择：`SelectMenu`
- 模型选择器：`model-picker` popover，不是 modal
- 工作区标签：`WorkPanel` 内部 tabs
- 图标按钮：`IconButton` / `PanelIconButton`
- 品牌矢量：`codepiddy-icons/` 下的 SVG，使用 Vite `?url`

## 禁止恢复的旧实现

- 不要再新增 `.toast` 常驻节点；旧 `.toast` 已退役。
- 不要再新增 `.error-banner`；错误使用 `StateBlock tone="error"`。
- 不要再新增 `session-tree-heading` + 手写 `×` 的弹层头部；使用 `ModalShell`。
- 不要再新增原生 checkbox + `accent-color` 的实现；使用 `SettingsCheckbox`。
- 不要再新增单独的 `modal-backdrop` 分支；使用 `ModalShell`。

## 审计命令

```powershell
rg -n 'type="checkbox"' packages/codepiddy-desktop/src/renderer -g '*.tsx'
rg -n 'className="modal-backdrop"|className="modal ' packages/codepiddy-desktop/src/renderer -g '*.tsx'
rg -n 'className="toast"|error-banner' packages/codepiddy-desktop/src/renderer -g '*.tsx'
rg -n 'showSettingsToast|StateBlock|ModalShell|SettingsCheckbox' packages/codepiddy-desktop/src/renderer -g '*.tsx'
rg -n 'pointerdown|mousedown|Escape|ArrowDown|ArrowUp' packages/codepiddy-desktop/src/renderer -g '*.tsx'
```

预期结果：

- `type="checkbox"` 只出现在 `settings-checkbox.tsx`。
- `modal-backdrop` 只出现在 `modal-shell.tsx`。
- `className="toast"` 和 `error-banner` 不再出现。
- 新增业务代码只引用统一组件，不直接复制样式。

## 验证要求

改 UI 后必须跑：

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run build:codepiddy
```

涉及组件交互时，至少用 demo `?demo=1` 检查默认态、选中态、禁用态、错误态，以及 Enter、Esc、点击外部关闭和焦点恢复。

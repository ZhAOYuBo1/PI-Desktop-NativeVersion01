# @codepiddy/desktop

CodePIddy 的 Electron 桌面客户端。Main / Preload 管理本地能力和 Pi RPC，Renderer 负责项目、Pi Session、工作区、终端和设置 UI。

## 开发

从仓库根目录执行：

```powershell
npm ci --ignore-scripts
npm run install:electron
npm run build:codepiddy
npm start --workspace=@codepiddy/desktop
```

只构建 renderer：

```powershell
npm run build:renderer --workspace=@codepiddy/desktop
```

## 浏览器演示

```powershell
cd packages/codepiddy-desktop
npx vite --host 127.0.0.1 --port 5173
```

打开 `http://127.0.0.1:5173/?demo=1`。演示模式自带项目、Session 和消息数据；文件树、终端和 Pi RPC 使用 fixture。

## 验证

```powershell
npm run check
npm run typecheck --workspace=@codepiddy/desktop
npm run verify:transcript --workspace=@codepiddy/desktop
npm run capture:readme --workspace=@codepiddy/desktop
```

## 目录

```text
src/main/        Electron Main、IPC、终端与 Pi RPC
src/preload/     Context-isolated bridge
src/renderer/    React 客户端
scripts/         构建、截图与集成验证脚本
test/            纯逻辑与 IPC 单测
```

## 边界

- 不修改 `packages/coding-agent`。
- Session、Provider、Tool、Skill、MCP、Codemode 和 compaction 以 Pi runtime 为事实源。
- 客户端增强通过 Pi RPC、公开 SDK / CLI 或 main / renderer / preload 扩展边界接入。
- 内置 runtime 由 CodePIddy 发布流程更新，桌面客户端不提供用户替换内核的入口。

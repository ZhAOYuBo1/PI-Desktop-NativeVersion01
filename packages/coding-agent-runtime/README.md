# Pi Coding Agent Runtime

CodePIddy 的固定内置 Pi runtime。该目录不是另一套 Agent 实现，而是官方
`@earendil-works/pi-coding-agent` 的版本锁定和打包入口。

- 版本与依赖以 `package.json` / `package-lock.json` 为准。
- `dist` 必须镜像官方 runtime 的完整运行文件：bundle、core、theme、assets 和 HTML 导出模板。
- 不提交 `.map`、`.d.ts` 等仅用于开发的文件。
- 更新命令：`npm run update:pi-runtime -- <version>`。
- 打包前运行：`npm run build:codepiddy-runtime`，缺失 runtime 资源会直接失败。

客户端只使用这里的固定版本，不会在启动或构建时自动升级 Pi。

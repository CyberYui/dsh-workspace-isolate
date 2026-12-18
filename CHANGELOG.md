# 变更记录

本文件记录每个发布版本的**用户可见**变更。格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0.0/)，
版本号遵循 [语义化版本 2.0](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### 新增

- README 徽章从 3 个扩到 9 个：npm 版本、DSH 兼容区间、平台、dsh.so 风险评级、dsh.so 安装验证、awesome-dsh-plugin。
- README 新增「联系与反馈」一节，写清 bug / 需求 / 安全问题 / 用法讨论分别去哪里。
- 新增 `CHANGELOG.md`、`SECURITY.md`、`ISSUE_TEMPLATE/`（bug 与功能请求）、`PULL_REQUEST_TEMPLATE.md`。

### 修复

- `package.json` 补上 `@deepseek-ai/schemastery` 的 `peerDependencies`（标为 `optional`，由宿主注入）。
  此前 `index.js` 直接 `import` 它却没有声明，宿主一旦改变解析方式会在加载期直接抛错；
  现在至少能让包管理器与静态检查看见这个依赖。
- README / CONTRIBUTING 里的本机绝对路径（`D:/DSH_Assets/...`、`D:/DeepSeekWorkspace/...`、`C:/Users/<you>/...`）
  改成占位符与 `<home>` 说明，仓库不再带维护者机器布局。
- 删掉两个误入版本库的文件：`CON`（Windows 保留设备名，来自一次误操作的重定向）与 `package.json.bak-202616`。

### 变更

- `verify.yml` 顶部注释同步为「无第三方依赖、无 lockfile」，避免读者以为 `schemastery` 需要 `npm install`。

## [0.2.8] - 2026-12-18

### 修复

- 修复会话 chip 在窄面板下被来源标签挤出可视区的问题。
- 修复「捕获当前状态」在没有任何工作区时静默无提示的问题。

### 变更

- 适配 DSH `0.3.0-rc.4`：`engines.dsh` 放宽到 `<0.4.0-0`。

## [0.2.6] - 2026-12-11

### 新增

- 外观滑杆：面板表面不透明度 0–100%，实时预览、松手落盘，值存在状态文件里，不写 `cordis.patch.yml`。

## [0.2.0] - 2026-11-30

首个公开版本：按工作区的插件 / 技能门控、侧边栏面板、会话 chip 浮层。

[Unreleased]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.8...HEAD
[0.2.8]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.6...v0.2.8
[0.2.6]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.0...v0.2.6
[0.2.0]: https://github.com/CyberYui/dsh-workspace-isolate/releases/tag/v0.2.0

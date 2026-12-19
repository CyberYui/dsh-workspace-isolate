# 变更记录

本文件记录每个发布版本的**用户可见**变更。格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0.0/)，
版本号遵循 [语义化版本 2.0](https://semver.org/lang/zh-CN/)。

## [0.2.14] - 2026-12-19

### 界面 · 第六轮（用户 m03421）

- **chip 拖杆卡顿（第二轮）**：上一轮把「拖杆」从 React 重渲染里拿出来了，但每个 `input` 还在往 `document.documentElement` 写
  `--wg-surface-opacity`，并让浮层的 `backdrop-filter` 半径跟着浓度变 —— 等于每帧重算整份宿主 DOM 的自定义属性 + 重新磨砂整块 20 多张卡片的浮层。
  现在浓度拆成两个变量，且只写本插件自己的根节点（`.wg-chip` / `.wg-popover` / `.wg-panel`）：
  `--wg-surface-opacity` 是拖动中的实时值，只驱动主表面底色与外观卡里的预览；
  `--wg-raised-opacity` 是落盘值，驱动卡片等抬升表面的底色与磨砂半径，松手/失焦提交后才更新。
  同一帧内多次 `input` 由 `requestAnimationFrame` 合并；新挂载的面板/浮层用最近落盘值做初值，不再闪一下 85%。
- **标题显示本插件版本**：host 从同目录 `package.json` 读出版本（`/api/dsh-workspace-isolate/state` 的 `pluginVersion`），
  侧栏面板标题与 chip 浮层标题后面各加一颗版本药丸（`.wg-ver`，显示当前安装的版本号），不用再去插件市场看。
- **chip 与侧栏解耦**：`GateBody` 新增 `compact` 开关，HeaderChip 传 `compact: true` —— 浮层（轻量操作台）不再显示「诊断信息」折叠块，
  也不再显示底部那行长说明；侧栏面板保留诊断（默认折叠、点开才拉 `/doctor`）。compact 时 `useSlotDiag` 连 slot 表的读取和 `slot-diag` 上报都不执行。
- `test/css-invariants.mjs` 升级到 15 组：两个浓度变量的写法、磨砂跟落盘值、预览实时、compact 隐藏诊断与说明、版本药丸两处都在，全部有护栏。

### 界面 · 第五轮（0.2.10–0.2.12 积压）

- **侧栏面板的标题 / 副标题 / 外观终于真的上屏了**。0.2.10 起 `details` 块结尾多写了一个 `)`，
  把 `return h('div', { className: 'wg-panel', ... })` 提前闭合，整条 return 变成逗号表达式，
  侧栏只渲染出最后的滚动区 —— 这就是「找不到外观这个设置」的真正原因（浮层里有，面板里从没渲染过）。
- **分区外框**：侧栏的标题区、工作区、外观都套进统一的 `.wg-sec` 细边白底卡（圆角 12、1px 描边、浅投影），
  工作区左缘带门控状态色条；移除了工作区里重复的第二个「刷新」按钮；诊断信息也加了框。
- **卡片高度交还内容**：去掉 `.wg-card--plugin` 固定 116px，380px 的 chip 浮层里不再出现半截空白。
- **瀑布流分栏**：`.wg-grid` 改成若干 `.wg-col` 独立纵列（268px 一列，`i % n` 轮转分配）；
  多条目组卡展开只在所在列向下延伸，不再用 `grid-column:1/-1` 强占整行。
- 卡片复选框与标题对齐（`align-items:flex-start`）。
- `test/css-invariants.mjs` 第 14 组护栏：固定高度 / 整行组卡 / 裸卡套卡 / 外观块括号回归都会被拦下。

### 国际化 · 第七轮（用户 m03628 / m03663）

- **英文文案对齐用户改写的中文**：`subtitle`、`appearance.opacity.hint`、`appearance.preview.copy`、
  `appearance.preview.hint` 四条按新语义重写英文（旧英文仍在说「滑杆下方是示例正文 + 真实卡片」，
  新中文已改成「以上内容为预览，用插件卡片举例」）。
- **「组」角标不再写死中文**：卡片右上角那枚角标原先是 CSS 里的 `content:"组"`，切到英文界面照样显示中文；
  现在 CSS 只读 `content:attr(data-badge)`，文案由 JSX 传 `tt('badge.group')`（en `group` / zh `组`）。
- `test/css-invariants.mjs` 升到 **16 组**：组角标必须读 `data-badge`、CSS 的 `content` 里不得再出现中文、
  `badge.group` 必须 en/zh 各一条。

### 文档

- README 换封面（中英文两版）与侧栏 / 浮层静态预览，新增「两个界面，两种定位」对照表；开发章节的不变量数量 9 → 16。
- 删除过时的 `docs/screenshots/popover-skills.png`：浮层的技能页已与插件页共用同一份清单，不再单独截图。

## [0.2.13] - 2026-12-18

### 修复

- **透明度不再依赖 wallpaper 插件**。此前所有半透明配方都写在 `body[data-we-glass-page]` 选择器下，那个属性是 wallpaper
  插件打在 `<body>` 上的；插件卸载后（wallpaper engine 本身也已被删除，实测是电脑崩溃的元凶）这条规则永远不会命中，
  表面只剩实底，于是滑杆拉到底也看不出变化。现在玻璃完全由本插件自己实现：基色取宿主自己的层色令牌
  （`--dsw-alias-bg-layer-1/2/3`），浓度取本插件的 `--wg-surface-opacity`，用 `color-mix()` 混透明，
  磨砂强度与浓度反比（越透越糊）。0% 仍保留 15%（chip）/ 22%（面板）底色作为可读性地板，文字不会看不清。
- **修掉明显的掉帧卡顿**，三处根因都与「每帧重渲染整棵树」有关，不是 JS 语言本身的问题：
  1. 拖滑杆时每次 `input` 事件都 `setState`，而面板里挂着 20+ 张卡片 —— 现在拖杆只写 CSS 变量和标签文本，
     松手/回车/失焦才落盘；
  2. 浮层的定位在 `scroll` 事件里每次 `setState`，滚动对话等于每帧重渲染整份插件清单 —— 现在用 `requestAnimationFrame`
     合并，且位置没变就不更新；
  3. 10 秒轮询在后台标签页照跑 —— 现在隐藏时不拉取，回到前台立刻补一次。
- 回归护栏同步改写：`test/css-invariants.mjs` 不再把「依赖 wallpaper 的旧配方」当不变量，改为断言
  「不得出现 `data-we-glass-page` / `--we-*`」「chip 与 popover 必须有磨砂、侧栏面板必须没有」
  「浓度在 chip / 面板 / raised / popover 磨砂四处都被消费」「0.15 / 0.22 / 0.30 三档可读性地板在位」。

## [0.2.12] - 2026-12-18

### 修复

- 外观（表面不透明度）此前只加在侧栏的「工作区隔离」完整面板上，而用户天天打开的是会话头部
  chip 弹出的 360px 浮层 —— 于是出现「找不到外观这个设置」。现在浮层里也有同一个折叠块，
  与面板共用 `/appearance` 接口和同一份 `--wg-surface-opacity`，拖杆在浮层里同样实时生效。
- 新增回归护栏：外观折叠块必须同时出现在面板与浮层两处，只加一处即失败。

## [0.2.11] - 2026-12-18

### 修复

- 修掉 0.2.10 里清单区被嵌进两层滚动容器的问题（面板里重复了一行 `h('div', { style: S.scroll })`，
  以及随之多出的一个右括号）。0.2.10 装上看不出异常，但滚动条与高度计算都发生在错误的那一层。

## [0.2.10] - 2026-12-18

### 安全

- 9 条本地路由全部加上调用方校验：`Host` 必须是 loopback（`localhost` / `127.0.0.1` / `[::1]`），
  写请求（`POST` / `PUT`）再校验 `Origin` 与 `Sec-Fetch-Site`。此前只校验路径，一个把域名解析到
  `127.0.0.1` 的网页就能读写工作区策略。新增 `allowedHosts` 配置项，给反向代理 / 内网访问用。
- `/diag` 加入大小上限：请求体超过 8 KB 返回 413，落盘的 JSON 行截断到 8 KB，`diag.log` 超过 1 MB 时轮转为 `diag.log.1`。
  此前该路由无上限地追加写，本机任意进程都能把它写成任意大的文件。
- 新增 `test/route-guard.mjs`（9 项），`npm test` / `npm run verify` 已包含。

### 界面

- 侧栏面板重排：外观整块（滑杆 + 实时预览 + 提示）默认收起成一行 `<details>`。
  它原本固定占约 230px，把插件清单压到面板最底部；收起后清单直接出现在首屏。
- 工作区从「每行一条、两行文本」的长条列表改成单行下拉框 + 一行当前路径，
  四个工作区原本要占约 180px，现在占一行。
- 预览里的 chip 不再绝对定位压在示例正文上：改成 flex 换行，长工作区名换行到下一行，
  并在窄面板下自动收缩（`min-width:0` + 省略号），不再溢出虚线框。
- 操作区不再套在卡片里（卡片套卡片）：`.wg-card` → `.wg-ops`。
- 两个都叫「刷新」的按钮拆开：读状态的仍是「刷新」，`POST /apply` 的改为「重新应用」。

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
- `test/css-invariants.mjs` 增加第 10 组不变量：`.wg-details` / `.wg-ops` / `.wg-wsbar` / `.wg-wssel`
  与「chip 可收缩」规则必须在，防止以后又改回绝对定位或卡片套卡片。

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

[Unreleased]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.14...HEAD
[0.2.14]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.13...v0.2.14
[0.2.13]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.12...v0.2.13
[0.2.12]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.11...v0.2.12
[0.2.11]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.10...v0.2.11
[0.2.10]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.9...v0.2.10
[0.2.9]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.8...v0.2.9
[0.2.8]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.6...v0.2.8
[0.2.6]: https://github.com/CyberYui/dsh-workspace-isolate/compare/v0.2.0...v0.2.6
[0.2.0]: https://github.com/CyberYui/dsh-workspace-isolate/releases/tag/v0.2.0

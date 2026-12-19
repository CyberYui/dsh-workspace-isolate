# @cyberyui/dsh-workspace-isolate

[![CI](https://github.com/CyberYui/dsh-workspace-isolate/actions/workflows/verify.yml/badge.svg)](https://github.com/CyberYui/dsh-workspace-isolate/actions/workflows/verify.yml)
[![issue-claim-policy](https://github.com/CyberYui/dsh-workspace-isolate/actions/workflows/issue-claim-policy.yml/badge.svg)](https://github.com/CyberYui/dsh-workspace-isolate/actions/workflows/issue-claim-policy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![npm](https://img.shields.io/npm/v/%40cyberyui%2Fdsh-workspace-isolate?label=npm)](https://www.npmjs.com/package/@cyberyui/dsh-workspace-isolate)
[![DSH Compatibility](https://img.shields.io/static/v1?label=DSH&message=%3E%3D0.2.0-rc.1%20%3C%200.4.0-0&color=1f6feb)](https://github.com/CyberYui/dsh-workspace-isolate)
[![Platform](https://img.shields.io/badge/platform-web-7c3aed)](https://github.com/CyberYui/dsh-workspace-isolate)
[![dsh.so](https://cdn.dsh.so/badge/dsh-workspace-isolate-cyberyui.svg)](https://www.dsh.so/zh/artifact/dsh-workspace-isolate-cyberyui/)
[![Install](https://cdn.dsh.so/badge/install/dsh-workspace-isolate-cyberyui@0.3.0-rc.2.svg)](https://www.dsh.so/zh/artifact/dsh-workspace-isolate-cyberyui/?ref=badge-install)
[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

每个工作区一份独立的插件与技能开关：在这个工作区关掉的插件，只在这个工作区关掉。

![工作区隔离：左侧栏面板，右 chip 浮层](docs/screenshots/cover-zh.png)

*English cover: [cover-en.png](docs/screenshots/cover-en.png)*

## 它解决什么

DSH 的插件是**按 profile 全局加载**的：`cordis.patch.yml` 里写 `disabled: true`，所有工作区一起失效。
于是「写代码的工作区只想要 5 个插件」和「另一个工作区要全部插件」只能二选一——要么全局关掉，
要么全局开着然后忍受用不到的插件占内存、抢快捷键、把技能塞进上下文。

这个插件把开关的粒度降到**工作区**：

- 侧边栏面板里选一个工作区，勾掉这个工作区不需要的插件，保存并启用。
- 开关是**实时**的：直接改 loader 条目，不写 `cordis.patch.yml`，不需要重启。
- 会话标题栏有一个小 chip，显示当前会话所属工作区的门控状态，点它可以在弹窗里快速切换。

## 界面

![侧边栏面板](docs/screenshots/panel-preview.png)

![会话 chip 浮层](docs/screenshots/popover-plugins.png)

> 两张图是按 `client.js` 的 DOM 结构与 `PANEL_CSS` / `CHIP_CSS` 样式令牌 1:1 复刻的**静态预览**，
> 不是运行截图（DSH 的界面在 Electron 渲染进程里，需要登录态才能截）。数据为示例。

### 两个界面，两种定位

| | 侧边栏面板 | 会话 chip 浮层 |
| --- | --- | --- |
| 定位 | 完整管理台 | 轻量操作台 |
| 工作区 | 下拉切换，左缘带门控状态色条 | 跟随当前会话，一键「跟随工作区」 |
| 插件 / 技能 | 全部，可按来源筛选、搜索 | 同一份清单，卡片紧凑、可展开 |
| 诊断信息 | 有（默认折叠，点开才拉 `/doctor`） | **不显示** |
| 外观滑杆 | 有 | 有 |

浮层故意不做成「和侧栏一样全」：它是标题栏上的弹窗，屏幕里能放的东西有限，
把诊断、长说明、完整工作区表都塞进去，只会让每次打开都更长、更慢。

### 其他细节

- **标题栏显示本插件版本**：面板与浮层的标题后面各有一颗 `v0.2.14` 小药丸，不用再跑去插件市场看。
- **来源一眼可分**：社区 / 官方 / 内置各有自己的强调色（卡片左缘色条 + 来源药丸）；多条目组卡右上角还有角标（中文 `组`、英文 `group`）。
- **卡片高度交给内容**：没有固定卡高，短描述就是短卡；多条目组卡展开只在所在列向下延伸，不强占整行。
- **瀑布流分栏**：卡片按列分配（268px 一列），展开的组卡不会把旁边两列顶出大片空白。

## 安装

```bash
dsh plugin add @cyberyui/dsh-workspace-isolate --profile desktop
```

或把 `"@cyberyui/dsh-workspace-isolate"` 加进 profile 的 `package.json` 的 `dsh.profile.bundles`，
再跑一次 `pnpm install`。

装完需要**重启 DSH**：插件的 `cordis.patch.yml` 只在 profile 加载时读取。

## 宿主要求

写在 `package.json` 的 `engines.dsh`：

| 项 | 要求 |
| --- | --- |
| DSH | `>=0.2.0-rc.1 <0.4.0-0` |
| 第三方依赖 | 无。只用一个**由宿主注入**的 peer 依赖 `@deepseek-ai/schemastery`（`import z from '@deepseek-ai/schemastery'` 建配置 schema）；它在 DSH 的 `node_modules` 里，不随本包安装 |
| 宿主服务 | `loader` / `workspaceRegistry` / `skills` / `connection`，可选 `agents` |
| 构建步骤 | 无，`index.js` / `client.js` 直接是产物 |

`engines.dsh` 是**声明性**的：DSH 的安装器与加载器都不强制它（见
`@deepseek-ai/dsh-package-manifest` 的 Known Limitations），写它只是让市场与插件管理页能显示宿主要求。

## 语义：哪些开关不会生效

插件有几条刻意的保守规则，理解它们比记住按钮更重要：

| 情形 | 行为 | 原因 |
| --- | --- | --- |
| 内置插件（`dsh-base` / `dsh-web-app` / 本插件） | 永远不可关 | 关掉会让宿主起不来 |
| 你在 `protectIds` 里声明的 id | 不可关 | 给「这个工作区必须留 X」用 |
| 被别的插件依赖的服务 | 关不掉，面板里显示阻塞者 | 避免关出半个坏掉的插件链 |
| `cordis.patch.yml` 里已经 `disabled: true` 的插件 | 面板标「已关闭（配置）」，**也不会被重新打开** | profile 的意图优先于工作区策略 |
| 有 Agent 正在运行时启用门控 | 返回 409，提示稍后再试 | 不在别人跑一半的时候抽插件 |
| 策略里的 id 在插件升级后已不存在 | 面板顶部红条提示数量 | 不让你以为还关着 |

最后一条是安全功能的一部分：**策略静默失配会被显示出来**，而不是假装生效。

## 外观：表面不透明度

玻璃效果**完全由本插件自己实现**，不依赖任何 wallpaper 类插件，也不读 `body[data-we-glass-page]` 这类外部标记
（那种写法在 wallpaper 插件卸载后就永久失效，是 0.2.13 修掉的真实 bug）：

- **基色** 取自主机自己的层色令牌 `--dsw-alias-bg-layer-1/2/3`，浅色 / 深色主题都跟着主题走。
- **浓度** 由本插件的 `--wg-surface-opacity` 控制（0–1，默认 **0.85**），用 `color-mix()` 把基色混成半透明。
- **磨砂强度与浓度反比**（越透越糊）；100% 时仍保留 15%（chip）/ 22%（面板）的底色作可读性地基，文字不会看不清。

滑杆的端点语义是刻意的：

| 位置 | 结果 |
| --- | --- |
| 0% | 表面**完全透明**——面板 / chip / 浮层的底消失，只剩文字与边框 |
| 100% | 表面**完全不透明**——纯色面，完全不透背景 |
| 中间 | 单调过渡，釉色占比随浓度缩放 |

拖动时只改 CSS 变量和标签文本（实时预览），**松手 / 回车 / 失焦才落盘**，所以拖一圈不会写一百次文件，
也不会每帧重渲染整个面板。

浓度拆成两个变量，让「拖动中」和「落盘后」各管各的：

| 变量 | 含义 | 驱动 |
| --- | --- | --- |
| `--wg-surface-opacity` | 拖动中的实时值 | 主表面底色、外观卡里的预览 |
| `--wg-raised-opacity` | 最近一次落盘值 | 卡片等抬升表面的底色与磨砂半径 |

同一帧内的多次 `input` 由 `requestAnimationFrame` 合并；新挂载的面板 / 浮层用最近落盘值做初值，不会先闪一下 85%。

这个设置**不在** `cordis.patch.yml` 的配置里：它属于运行时状态，真值只有一处（状态文件），
避免「配置写 85、状态写 60」这种两处真值。

## 配置

`dsh` 段（写在 profile 的插件配置里）：

```yaml
gatingEnabled: true      # 总开关
protectIds: []           # 额外受保护的 loader id / 包名
dataFile: ''             # 留空 = <home>/dsh-workspace-isolate/workspaces.json
```

状态文件是普通 JSON，可以直接看、可以手改（改完在面板里刷新即可）：

```
<home>/.dsh/dsh-workspace-isolate/workspaces.json
```

`<home>` 就是你的用户目录：Windows 是 `C:\Users\<you>`，macOS 是 `/Users/<you>`。

里面除了各工作区的开关，还有一个 `surfaceOpacity`（0–100 的整数）。手写也行，
但超出范围的值会在读取时被钳回 0–100，非数字则保留默认 85。

## 开发

没有构建步骤。第三方依赖为零——唯一的 `@deepseek-ai/schemastery` 由宿主注入（见「宿主要求」），本地跑测试不需要 `npm install`。

```bash
node --check index.js client.js                  # 语法
node .github/scripts/repo-hygiene.mjs verify    # 结构 + 回归标记门禁
node test/host-regression.mjs                    # 行为回归（B1–B11）
node test/css-invariants.mjs                     # 玻璃适配样式回归（16 组不变量）
npm test                                         # 上面两个回归一起跑
```

`test/host-regression.mjs` 用临时目录和假 loader 覆盖十一类回归，不碰真实 profile、不需要 DSH 在跑。
`repo-hygiene.mjs verify` 额外检查这些修复的回归标记还在，防止有人删掉修复后测试跟着改绿。
`test/css-invariants.mjs` 盯 **16 组**不变量，每一条都是真实翻车换来的：玻璃适配的三套旧方案
（`--wg-wash`、`--we-readability-floor`、`(1 - var(--wg-surface-opacity`）不许回来；
卡片不许再出现固定高度或「组卡强占整行」；`.wg-details` 必须有且只有两处（侧栏 + 浮层）；
CSS 的 `content` 里不许出现中文（切英文界面会露馅）；`badge.group` 必须 en/zh 各一条；
两个浓度变量、磨砂跟落盘值、compact 隐藏诊断、版本药丸两处都在，也都有护栏。
### 改完之后

插件装在三处：本仓库、`<DSH_Assets>/DSH_Plugins/dsh-workspace-isolate`、profile 的
`node_modules/@cyberyui/dsh-workspace-isolate`。**只改本仓库**，另外两份由维护者用
`<DeepSeekWorkspace>/scripts/preflight.mjs` 比对 sha1 后同步。

两处尖括号里的路径是维护者自己机器上的布局，不是插件的一部分；外部贡献者只需要本仓库。

## CI

`verify.yml`：`changes`（变更分类，拿不到基线就全量，fail-closed）→ `plugin`（Ubuntu + Windows
跑 hygiene + 行为回归 + 样式回归）/ `docs` → `result`（总是运行）。聚合 job 没有 `name:`，所以 check run 的名字就是 job id `result`。

分支保护（main）：必须走 PR 才能合入，`result` 为必过检查（strict，要求分支为最新），
禁止 force push 与删除，评论需全部 resolve，管理员不豁免。

`plugin` 的矩阵是 `runs-on: ${{ matrix.os }}` + `os: [ubuntu-latest, windows-latest]`，
两格都会跑：客户端 `client.js` 里既有 `documentElement` 也有 `fetch`，Windows 与 Linux 都要过。

## 发布

包名 `@cyberyui/dsh-workspace-isolate`，走 **npm**（DSH 插件市场从 npm 装，不看 GitHub Releases）。

- **手动**：仓库根目录 `npm publish --access public`（需 npm 登录）。
- **CI**：推 `v*` 标签触发 `.github/workflows/publish.yml`，或 Actions 页面手动 Run workflow。

npm 将在 **2027 年 1 月**移除「bypass-2FA 令牌直接发布新版本」的能力（classic token 已在
2025-12-09 全部吊销），所以发布主路径改成 **OIDC 可信发布**：

1. 在 npmjs.com → 该包 → Settings → **Trusted Publisher** 加一条：
   Organization or user = `CyberYui`，Repository = `dsh-workspace-isolate`，
   Workflow filename = `publish.yml`。
2. 之后推 `v*` 标签，CI 用 OIDC 短期凭证发布，不需要长期 npm token。
   workflow 里的 `NODE_AUTH_TOKEN` 只是兜底 secret，可以不设。

要求 npm CLI ≥ 11.5.1、Node ≥ 22.14.0；可信发布只支持 GitHub 托管 runner。

## 贡献

先读 [CONTRIBUTING.md](CONTRIBUTING.md)。要点：改行为先提 issue；外部贡献者走
`/assign` → `status:accepted` + `/approve @you` → 再开带 `Fixes #123` 的 PR。
`issue-claim-policy` 检查会拒绝「先开 PR 后补批准」，不合规会被自动关闭。

## 联系与反馈

| 你想做什么 | 去哪里 |
| --- | --- |
| 报告 bug / 提需求 | [GitHub Issues](https://github.com/CyberYui/dsh-workspace-isolate/issues/new/choose)（先搜一下有没有人提过） |
| 报告安全问题 | **不要**开公开 issue，按 [SECURITY.md](SECURITY.md) 里的方式私下报告 |
| 用法问题、想讨论设计 | 同样开 issue，标签用 `status:needs-triage` |
| 看插件详情与版本 | [npm 包页](https://www.npmjs.com/package/@cyberyui/dsh-workspace-isolate) · [dsh.so 制品页](https://www.dsh.so/zh/artifact/dsh-workspace-isolate-cyberyui/) |
| 维护者 | [CyberYui](https://github.com/CyberYui)（GitHub 上 @ 我就行，不用找邮箱） |

提 issue 时如果方便，附上这三样能省一轮往返：**DSH 版本**（`dsh --version`）、**插件版本**
（`npm ls -g @cyberyui/dsh-workspace-isolate` 或插件管理页）、**复现步骤**（点哪几个按钮）。

## 许可

MIT

## English

**What it does.** DSH loads plugins per profile, so `disabled: true` in `cordis.patch.yml` turns a plugin off in every workspace. This plugin moves the switch down to the **workspace**: uncheck a plugin in one workspace and it stays loaded everywhere else — no `cordis.patch.yml` edit, no restart.

- **Sidebar panel** — pick a workspace, toggle plugins and skills, save and enable.
- **Session chip** — shows the gating state of the current session's workspace; click it for a compact console (gate, follow workspace, appearance, plugin list). No diagnostics, no long copy: it is a lightweight console, not a second panel.
- **Appearance** — a 0–100% opacity slider for the plugin's own glass surface. Self-contained: no wallpaper plugin, no `data-we-glass-page` hook.
- **Version pill** — the panel and popover titles show the installed plugin version, so you don't have to open the marketplace.
- **No jank while dragging** — the slider writes CSS variables only, coalesced per frame; the committed value (`--wg-raised-opacity`) updates on release.

**Install.**

```bash
dsh plugin add @cyberyui/dsh-workspace-isolate --profile desktop
```

**Requirements.** DSH `>=0.2.0-rc.1 <0.4.0-0`; no third-party dependencies (`@deepseek-ai/schemastery` is injected by the host). No build step.

**License.** MIT

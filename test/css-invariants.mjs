#!/usr/bin/env node
/**
 * workspace-isolate-css-test.mjs — 玻璃适配的样式回归
 *
 * 背景：2026-11-17 之前 client.js 把表面写死成 --dsw-static-neutral-bluish-*，
 * 于是 wallpaper 的玻璃配方对本插件完全无效（用户：「基本无效，有些过分强制」）。
 * 方案②（2026-11-17 上午）曾把基底换成 --we-panel-color 再按 --we-glass-alpha 染色，
 * 但 --we-glass-alpha 上限 0.25、乘 0.45 后着色最透也只有 ~11% ⇒ 用户看不到变化。
 * 方案 A（2026-11-17 下午）改为照抄玻璃插件页面级配方，实测面板只有 24% 不透明，
 * 用户报「chip 上的字在文字背景上看不清」，且调 wallpaper 任何旋钮都改不动。
 * 方案 C（2026-11-17 晚，现行）把不透明度收回到本插件手里：
 *   基色 = --we-panel-color（不透明的主题面）
 *   釉色 = --we-surface-tint-light/dark（用户在 wallpaper 里选的那一个玻璃色）
 *   浓度 = --wg-surface-opacity（本插件设置里的滑杆，0..1，默认 0.85）
 * 视觉上仍跟随用户的玻璃色与玻璃开关，因此与设置窗/侧栏同源，但可读性由自己兜住。
 *
 * 这个脚本守住不变量，防止以后有人（包括我）手滑改回去：
 *   1. 两个 CSS 数组都定义 --wg-bg / --wg-bg-raised / --wg-border
 *   2. 任何 background 声明都不再写死 neutral-bluish 表面色（状态色除外）
 *   3. 文字 color 一律走 --dsw-alias-label-*（状态色除外）
 *   4. 玻璃开（body[data-we-glass-page]）与深色玻璃两个变体都在
 *   5. 方案 C 的三件套齐备，且没有退回方案 A/B 的旧写法
 *   6. 文字配对：标题/正文/次要三档都在
 *   7. 滑杆与浓度持久化：CSS 类、helper、提交函数都在
*   8. 外观卡片里的实时预览：chip 压在示例正文上 + 真实的官方/社区卡片行
 *   9. 界面重排（2026-12-18）：外观收进 <details>、工作区改单行下拉、操作区不套卡片、预览 chip 可收缩
*
* 只读。退出码 0 = 通过。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const file = process.argv[2] || path.join(REPO, "client.js");

function extractArray(src, name) {
  const start = "const " + name + " = [";
  const i = src.indexOf(start);
  if (i < 0) throw new Error("找不到 " + name);
  const end = "].join('\\n')";
  const j = src.indexOf(end, i);
  if (j < 0) throw new Error("找不到 " + name + " 的结尾");
  const literal = src.slice(i + start.length, j);
  // 只在这一个文件自身的两个数组上求值；内容是我们自己写的 CSS 字符串。
  // eslint-disable-next-line no-new-func
  return new Function("return [" + literal + "]")();
}

const src = fs.readFileSync(file, "utf8");
const panel = extractArray(src, "PANEL_CSS").join("\n");
const chip = extractArray(src, "CHIP_CSS").join("\n");
const css = panel + "\n" + chip;

const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

// 1. 令牌齐全
for (const tok of ["--wg-bg", "--wg-bg-raised", "--wg-border"]) {
  ok(css.includes(tok + ":"), "缺少令牌声明 " + tok);
}

// 2. 表面不再写死中性色板
const bgDecls = [...css.matchAll(/background:([^;}]+)/g)].map((m) => m[1].trim());
const STATUS = /green|red|violet|static-(green|red|violet)/;
const hardBg = bgDecls.filter((d) => d.includes("--dsw-static-neutral-bluish-") && !STATUS.test(d));
ok(hardBg.length === 0, "仍有写死 neutral-bluish 的表面底: " + JSON.stringify(hardBg));

// 3. 文字走宿主标签墨
const colorDecls = [...css.matchAll(/(?:^|[;{])\s*color:([^;}]+)/g)].map((m) => m[1].trim());
const hardInk = colorDecls.filter((d) => d.includes("--dsw-static-neutral-bluish-") && !STATUS.test(d));
ok(hardInk.length === 0, "仍有写死 neutral-bluish 的文字色: " + JSON.stringify(hardInk));

// 4. 自包含：玻璃由本插件自己实现，不再依赖 wallpaper 插件
//    2026-12-18：wallpaper 插件已卸载、wallpaper engine 也被删（实测是崩溃源），
//    它打在 body 上的 data-we-glass-page 再也不会出现，--we-* 令牌同样消失。
//    旧配方整段挂在那个属性上，于是滑杆怎么拉都没反应。这里守住「不再回流」。
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
ok(!cssNoComments.includes("data-we-glass-page"),
   "又依赖 wallpaper 的 body[data-we-glass-page] 了（插件已卸载，这条永远不会命中 → 滑杆失效）");
ok(!/--we-/.test(cssNoComments), "又引用了 wallpaper 的 --we-* 令牌（插件已卸载，令牌不存在）");
ok(/\.wg-chip\{[^}]*backdrop-filter/.test(cssNoComments), "chip 缺少磨砂（backdrop-filter）");
ok(/\.wg-popover\{[^}]*backdrop-filter/.test(cssNoComments), "popover 缺少磨砂（backdrop-filter）");
ok(!/\.wg-panel\{[^}]*backdrop-filter/.test(cssNoComments),
   "侧栏 panel 不该加 backdrop-filter（背后是宿主不透明纯色，模糊无意义且费合成）");

// 5. 浓度公式（自包含）：宿主层色令牌做基色 + 本插件浓度 --wg-surface-opacity
ok(!css.includes("--wg-wash"), "旧方案②的 --wg-wash 又回来了（应改用 --wg-surface-opacity）");
ok(!css.includes("--we-readability-floor"), "方案 A 的 --we-readability-floor 又回来了（实测 24% 不透明，用户报字看不清）");
// 0% 也不是全透明：chip 留 15%、面板留 22% 底色，否则压在高对比的对话内容上文字看不清。
ok(/--wg-alpha:calc\(0\.15 \+ var\(--wg-surface-opacity/.test(cssNoComments),
   "chip 缺少 0.15 的可读性地板（0% 会变全透明，文字看不清）");
ok(/--wg-alpha:calc\(0\.22 \+ var\(--wg-surface-opacity/.test(cssNoComments),
   "面板缺少 0.22 的可读性地板（0% 会变全透明，文字看不清）");
ok(cssNoComments.includes("--wg-alpha-raised:calc(0.30 + var(--wg-raised-opacity, var(--wg-surface-opacity,.85)) * .70)"),
   "raised 表面缺少 0.30 的地板 / 未跟落盘值 --wg-raised-opacity 走");
ok(cssNoComments.includes("color-mix(in srgb") && cssNoComments.includes(",transparent)"),
   "表面没有用 color-mix 混透明（浓度必须真的作用到 background 上）");
const opacityRefs = (cssNoComments.match(/var\(--wg-(?:surface|raised)-opacity/g) || []).length;
ok(opacityRefs >= 8, "浓度令牌 --wg-surface-opacity / --wg-raised-opacity 出现次数过少，实际 " + opacityRefs);

// 6. 文字配对：标题/正文/次要三档都在
for (const tok of ["--dsw-alias-label-primary", "--dsw-alias-label-secondary", "--dsw-alias-label-tertiary"]) {
  ok(css.includes("var(" + tok), "文字未使用 " + tok);
}

// 7. 滑杆与浓度持久化
ok(css.includes(".wg-range{") && css.includes(".wg-range input{") && css.includes(".wg-range-val{"), "缺少滑杆样式");
ok(src.includes("const DEFAULT_SURFACE_OPACITY") && src.includes("const applySurfaceOpacity") && src.includes("const clampOpacity"),
   "缺少浓度 helper（DEFAULT_SURFACE_OPACITY / applySurfaceOpacity / clampOpacity）");
ok(src.includes("const commitOpacity") && src.includes("'/appearance'"), "缺少浓度落盘（commitOpacity → PUT /appearance）");
ok(src.includes("setOpacityVar('--wg-surface-opacity'") && src.includes("setOpacityVar('--wg-raised-opacity'"),
   "helper 未把浓度写到本插件根节点的两个变量上（surface 实时 / raised 落盘）");
ok(!src.includes("document.documentElement.style.setProperty('--wg-surface-opacity'"),
   "又往 documentElement 写浓度了（整份宿主 DOM 继承失效重算 → 拖杆掉帧）");

// 8. 外观卡片里的实时预览（滑杆效果要能在 chip 与卡片两类表面上同时看到）
for (const sel of [".wg-preview{", ".wg-preview-copy{", ".wg-preview-chipwrap{", ".wg-preview-rows{"]) {
  ok(css.includes(sel), "缺少预览样式 " + sel);
}
ok(src.includes("tt('appearance.preview.copy')") && src.includes("tt('appearance.preview.hint')"), "缺少预览文案 key");
ok(src.includes("const previewGroups") && src.includes("const previewOfficial") && src.includes("const previewCommunity"),
   "缺少预览数据（previewGroups / previewOfficial / previewCommunity）");
ok(src.includes("className: 'wg-chip', style: S.chip"), "预览里的 chip 未复用真实 chip 的 className/style");
// 9. 表面配方各写一遍：chip 一份、popover+panel 合并一份（改一处不会漏另一处）
ok((cssNoComments.match(/--wg-alpha:calc\(0\.15/g) || []).length === 1, "chip 的浓度配方应只有一份");
ok((cssNoComments.match(/\.wg-preview-chipwrap>\.wg-chip\{/g) || []).length === 1,
   "预览里的 chip 只应有一条布局规则（不能再复制一份表面配方）");
ok(cssNoComments.includes(".wg-popover,.wg-panel{"), "popover/panel 表面规则未合并成一条选择器列表");
ok((cssNoComments.match(/--wg-bg:color-mix/g) || []).length === 2,
   "--wg-bg 应在 chip 与 popover/panel 各声明一次，实际 " + (cssNoComments.match(/--wg-bg:color-mix/g) || []).length + " 份");
ok(!/\.wg-popover\{[^}]*--wg-bg:/.test(cssNoComments),
   "popover 又单独写了一份表面配方（应合并进逗号选择器列表）");

// 10. 界面重排：外观收起、工作区单行下拉、操作区不套卡片、预览 chip 可收缩
//     背景：外观卡片固定占 230px 把插件清单压到最底部；四个工作区各两行占 180px；
//     chip 绝对定位会盖住预览正文；操作区 .wg-card 套 .wg-card 出现双层边框。
for (const sel of [".wg-details{", ".wg-details>summary{", ".wg-details-body{", ".wg-ops{", ".wg-wsbar{", ".wg-wssel{", ".wg-preview-chipwrap>.wg-chip{"]) {
  ok(css.includes(sel), "缺少界面重排样式 " + sel);
}
ok(!css.includes(".wg-preview-chipwrap{position:absolute"), "预览 chip 又变回绝对定位了（会压住正文）");
ok(src.includes("h('details', { className: 'wg-details' }"), "外观块未包进 <details>");
ok(src.includes("className: 'wg-wssel'"), "工作区未使用单行下拉框");
ok(!src.includes("className: 'wg-card', style: { ...S.card, marginTop: 10 }"), "操作区又套回卡片了");
// 11. 面板里只允许有一个滚动容器：0.2.10 曾重复一行 h('div', { style: S.scroll },，
//     清单被嵌进两层 overflow:auto，高度与滚动条都算在了错误的那一层。
const nestedScroll = "h('div', { style: S.scroll },\n        h('div', { style: S.scroll },";
ok(!src.includes(nestedScroll), "面板里又出现连续两层 S.scroll 容器");
// 外观滑杆有两个宿主：侧栏完整面板 + 会话头部的 chip 浮层。只加一处就会出现
// 「用户天天用的浮层里找不到外观」（2026-12-18 实际发生过）。
const detailsHosts = src.split('className: \'wg-details\'').length - 1;
ok(detailsHosts === 2, "外观折叠块应同时出现在面板与 chip 浮层，实际 " + detailsHosts + " 处");
// 12. 纵向节奏只由 gap 决定。popover 曾长期没有 gap，靠子元素的 margin 拼间距，
//     于是「按钮行 → 外观块」是 0 而 GateBody 内部是 8 —— 用户报「外观条紧贴
//     停止门控/跟随工作区按钮，下面却很松」。侧栏面板用 S.root（gap 8），
//     popover 必须同样有 gap，否则两套表面永远对不齐。
const popoverDecl = src.slice(src.indexOf("popover: {"), src.indexOf("popHead:"));
ok(popoverDecl.includes("--wg-space-4"), "popover 容器缺少 gap（纵向节奏又会被子元素 margin 打散）");
ok(src.includes("popHead: { display: 'flex', flexDirection: 'column'") && src.indexOf("--wg-space-1, 2px") > 0, "标题+路径未包成 gap:2 的整体");
ok(!src.includes("popHeader: { display: 'flex', alignItems: 'center', gap: 8, marginBottom"), "popHeader 又自己加了 marginBottom（应由容器 gap 决定）");
ok(!src.includes("popPath: { fontFamily: C.mono, fontSize: 10, color: C.fgMuted, marginBottom"), "popPath 又自己加了 marginBottom（应由容器 gap 决定）");
// 13. 间距令牌。2026-12-18 之前 CSS 里 4/5/6/8/10 五种值混着写，改一处要满文件找。
//     现在统一 6 档 --wg-space-1..6，chip 与 popover/panel 两个表面各自声明一份。
ok(!/(?:^|[;{])\s*gap:\s*\d+px/.test(cssNoComments), "CSS 里又出现裸的 gap:Npx（应走 --wg-space-*）");
ok((cssNoComments.match(/--wg-space-4:8px/g) || []).length === 2, "间距令牌应同时定义在 chip 与 popover/panel 两个表面");

// 14. 2026-12-19 第五轮：卡片高度交还内容、瀑布流分栏（组卡不再独占整行）、
//     侧栏标题 / 工作区 / 外观 / 诊断都有分区外框。用户 m03284 的原话：
//     「为了保证卡片的一致高度，导致 chip 里面的卡片多出了空白内容，甚至有
//     『组』标记的插件由于高度必定比其他卡片高所以你直接让其占据一整行，
//     这种设计风格还是过于暴力；还有侧栏……其他按钮和内容没有外框包裹」。
const pluginCardRule = (cssNoComments.match(/\.wg-card--plugin\{[^}]*\}/) || [""])[0];
ok(!/(?:^|[;{])height\s*:/.test(pluginCardRule), "插件卡又写死了固定高度（chip 浮层里会多出空白）");
ok(!cssNoComments.includes("grid-column:1/-1"), "组卡又去独占整行了（应走瀑布流分栏）");
ok(!cssNoComments.includes(".wg-card .wg-card"), "又出现卡片套卡片的选择器");
for (const sel of [".wg-sec{", ".wg-hero{", ".wg-wscard{", ".wg-grid{", ".wg-col{"]) ok(css.includes(sel), "缺少分区外框 / 瀑布流分栏样式 " + sel);
ok(src.includes("useColumnCount") && src.includes("className: 'wg-col'"), "PluginCards 未走瀑布流分栏");
ok(src.includes("className: 'wg-sec wg-hero'") && src.includes("className: 'wg-sec wg-wscard'"), "侧栏标题区 / 工作区未包进分区卡");
// 外观 details 绝不能再次把 root 提前关掉：0.2.10–0.2.13 的侧栏因 `hint')))))` 多了一个
// `)`，return 变成了逗号表达式，只渲染出 S.scroll —— 标题、副标题和外观从未上屏
// （用户 m02162：「甚至找不到外观这个设置了」的真实原因）。
ok(src.includes("tt('appearance.preview.hint')))),") && !src.includes("tt('appearance.preview.hint'))))),"), "外观块的圆括号又失衡了（会让 root 提前闭合、整块外观不上屏）");
// 15. 2026-12-19 第六轮（用户 m03421）：chip 拖杆仍卡顿 → 浓度拆成两个变量，
//     实时值只写本插件根节点的 --wg-surface-opacity（主表面底色 + 预览区），
//     卡片底色与磨砂半径跟落盘值 --wg-raised-opacity（松手/失焦提交才变）。
ok((cssNoComments.match(/\.wg-chip\{[^}]*backdrop-filter:blur\(calc\(\(1 - var\(--wg-raised-opacity/g) || []).length >= 1,
   "chip 的磨砂半径未跟落盘值走（拖动时每帧重算整块模糊）");
ok(/\.wg-popover\{[^}]*backdrop-filter:blur\(calc\(\(1 - var\(--wg-raised-opacity/g.test(cssNoComments),
   "popover 的磨砂半径未跟落盘值走（拖动时每帧重算整块模糊）");
ok(cssNoComments.includes(".wg-preview{--wg-alpha-raised:calc(0.30 + var(--wg-surface-opacity,.85) * .70)"),
   "外观预览区未改回实时值（拖动时预览卡片看不到变透）");
ok((src.match(/useState\(initialSurfaceOpacity\)/g) || []).length === 2, "面板/浮层应各自用最近落盘值做 useState 初值");
ok(src.includes("}, [opacity, open])"), "浮层重开时未重新把落盘浓度写回根变量");
// chip 是轻量操作台：不带诊断块、不带长说明（诊断只留侧栏）。
ok(src.includes("const compact = Boolean(props.compact)"), "GateBody 缺少 compact 开关");
ok(src.includes("useSlotDiag(!compact)") && src.includes("function useSlotDiag(enabled)") && src.includes("if (enabled === false) return"),
   "chip 里仍会读 slot 表 / 上报 slot-diag（应在 compact 时不挂这个 hook 的副作用）");
ok(src.includes("compact ? null : h(DiagBlock, { info: diag })"), "诊断块未在 compact 下隐藏");
ok(src.includes("compact ? null : h('div', { className: 'wg-hint wg-hint--row'"), "长说明行未在 compact 下隐藏");
ok(src.includes("compact: true,"), "HeaderChip 调 GateBody 时没有传 compact: true");
// 版本号：host 从 package.json 读入 /state.pluginVersion，面板与浮层标题各显示一颗药丸。
ok(css.includes(".wg-ver{"), "缺少版本药丸样式 .wg-ver");
ok((src.match(/className: 'wg-ver'/g) || []).length === 2, "版本药丸应同时出现在面板标题与 chip 浮层标题，实际 " + (src.match(/className: 'wg-ver'/g) || []).length + " 处");
ok((src.match(/state\.pluginVersion/g) || []).length >= 2, "标题未读取 state.pluginVersion");
// 16. 2026-12-19：卡片右上角的「组」角标曾把中文写死在 CSS 里（content:"组"），英文界面
//     照样显示「组」。改为 CSS 只读 data-badge，文案走 i18n 字典。
ok(cssNoComments.includes(".wg-card--group::before{content:attr(data-badge)"), "组角标未改为读 data-badge");
ok(!/content:"[^"]*[\u4e00-\u9fa5]/.test(cssNoComments), "CSS 的 content 里又写死了中文（英文界面会露出来）");
ok(src.includes("'data-badge': tt('badge.group')"), "组卡没有挂 data-badge 文案");
ok((src.match(/'badge\.group':/g) || []).length === 2, "badge.group 应同时出现在 en / zh 两本字典");
if (fails.length) {
  console.log("FAIL " + fails.length + " 项：");
  for (const f of fails) console.log("  - " + f);
  process.exit(1);
}
console.log("PASS 玻璃适配样式回归（16 组不变量） — " + path.basename(file));

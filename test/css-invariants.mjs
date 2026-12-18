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
ok(/--wg-alpha-raised:calc\(0\.30 \+ var\(--wg-surface-opacity/.test(cssNoComments),
   "raised 表面缺少 0.30 的可读性地板");
ok(cssNoComments.includes("color-mix(in srgb") && cssNoComments.includes(",transparent)"),
   "表面没有用 color-mix 混透明（浓度必须真的作用到 background 上）");
const opacityRefs = (cssNoComments.match(/var\(--wg-surface-opacity/g) || []).length;
ok(opacityRefs >= 6, "浓度令牌 --wg-surface-opacity 出现次数过少（chip 的 alpha/磨砂 + 面板的 alpha/raised/popover 磨砂都要用），实际 " + opacityRefs);

// 6. 文字配对：标题/正文/次要三档都在
for (const tok of ["--dsw-alias-label-primary", "--dsw-alias-label-secondary", "--dsw-alias-label-tertiary"]) {
  ok(css.includes("var(" + tok), "文字未使用 " + tok);
}

// 7. 滑杆与浓度持久化
ok(css.includes(".wg-range{") && css.includes(".wg-range input{") && css.includes(".wg-range-val{"), "缺少滑杆样式");
ok(src.includes("const DEFAULT_SURFACE_OPACITY") && src.includes("const applySurfaceOpacity") && src.includes("const clampOpacity"),
   "缺少浓度 helper（DEFAULT_SURFACE_OPACITY / applySurfaceOpacity / clampOpacity）");
ok(src.includes("const commitOpacity") && src.includes("'/appearance'"), "缺少浓度落盘（commitOpacity → PUT /appearance）");
ok(src.includes("--wg-surface-opacity"), "helper 未把浓度写到 documentElement 的 --wg-surface-opacity");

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

if (fails.length) {
  console.log("FAIL " + fails.length + " 项：");
  for (const f of fails) console.log("  - " + f);
  process.exit(1);
}
console.log("PASS 玻璃适配样式回归（11 组不变量） — " + path.basename(file));

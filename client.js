/**
 * dsh-workspace-isolate - client half.
 *
 * Two surfaces over the same inventory:
 *  - a sidebar panel: pick ANY workspace, see its plugins and skills, switch
 *    plugins off for it;
 *  - a chip in the conversation header: the CURRENT workspace only, opening a
 *    popover with the same switches. This is the per-workspace surface; the
 *    sidebar stays the cross-workspace management view.
 *
 * Plugins are grouped by npm package (loader rows may point at a subpath export
 * such as '@deepseek-ai/dsh-plugin-manager/tools') and split into the official
 * '@deepseek-ai/*' runtime bundles and everything community-built, because the
 * raw loader has ~230 rows while the user only installed ~20 plugins.
 *
 * The chip also offers "follow": when it is on, changing the current workspace
 * re-asserts that workspace's policy. The host refuses while any agent is
 * running, because the loader is process-wide.
 *
 * No build step: this is the browser artefact directly, loaded by the harness
 * module loader under the package id below.
 */
window.__ModuleLoader__.load({
  id: '@cyberyui/dsh-workspace-isolate',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const createElement = React.createElement

    // ── chip / popover surface (#chip-readability) ─────────────────────────
    // The conversation page is repainted by the wallpaper glass sheet when a
    // wallpaper is active: on body[data-we-glass-page] it remaps
    // --dsw-alias-bg-layer-1/2/3 and --dsw-alias-border-l1/l2/l3 to translucent
    // color-mix() recipes. This chip is a third-party surface that recipe does
    // not know, so borrowing those tokens left it as a clear patch with muted
    // gray text straight on the wallpaper. Pin an opaque surface of our own
    // instead. The static palette is theme-invariant, so the dark variant is
    // selected by the host's own body[data-ds-dark-theme] marker; both values
    // match what the host uses for the same theme's layer-1 / layer-2.
    // chip 与它的 popover 都 portal 到 body，拿不到 .wg-panel 上的 --wg-*，
    // 所以同一套玻璃令牌（方案 A 的地板 + 釉层配方）在这里各定义一次。
    const CHIP_CSS = [
      // 表面配方（2026-11-17 晚·方案 C）：
      //   基色 = --we-panel-color（不透明的主题面）
      //   釉色 = --we-surface-tint-light/dark（用户在 wallpaper 里选的那一个玻璃色）
      //   浓度 = --wg-surface-opacity（本插件自己的设置，面板里的滑杆，0..1）
      // 端点语义：0% = 完全透明（表面消失），100% = 完全不透明（纯色面）。
      // 釉色占比随浓度一起缩放（0.3 / 0.38），所以两端都不会出现另一种颜色的实底。
      // 与方案 A 的区别：A 直接照抄玻璃插件的页面级配方，透明度由
      // --we-readability-floor × --we-glass-alpha 决定，本机实测只有 24% 不透明，
      // 用户报「chip 上的字在文字背景上看不清」。C 把不透明度收回到本插件手里，
      // 同时仍然跟随用户的玻璃色与玻璃开关，因此视觉上依然和设置窗/侧栏同源。
      // 2026-12-18 重写：旧配方整段挂在 body[data-we-glass-page] 上，那是
      // wallpaper 插件打的属性。插件已卸载（wallpaper engine 本身也被删，
      // 实测是崩溃源），这条选择器再也不会命中 —— 于是滑杆怎么拉都没反应。
      // 现在只用宿主自己的层色令牌，玻璃效果由本插件自己实现。
      '.wg-chip{',
      '  --wg-base:var(--dsw-alias-bg-layer-2,#f6f8fa);',
      // 间距令牌：全插件只允许这 6 档。2026-12-18 之前 CSS 里 4/5/6/8/10 五种值
      // 混用，改一处间距要满文件找；现在改档位只动这里。
      '  --wg-space-1:2px;',
      '  --wg-space-2:4px;',
      '  --wg-space-3:6px;',
      '  --wg-space-4:8px;',
      '  --wg-space-5:10px;',
      '  --wg-space-6:12px;',
      // 0% 也不是全透明：留 15% 底色，否则压在高对比的对话内容上文字看不清。
      // 这是原设计 --we-readability-floor 的本意，只是不再依赖那个插件。
      '  --wg-alpha:calc(0.15 + var(--wg-surface-opacity,0.85) * 0.85);',
      '  --wg-bg:color-mix(in srgb,var(--wg-base) calc(var(--wg-alpha) * 100%),transparent);',
      '  background:var(--wg-bg);',
      '  border:1px solid var(--wg-border);',
      '  color:var(--dsw-alias-label-primary,#1b1b1c);',
      // 磨砂强度与浓度反比：越透越糊，100% 时 0px。写成 0px 而不是删规则，
      // 是为了避免滑到头时合成层突然消失造成的跳变。
      // 2026-12-19：磨砂半径跟「落盘值」--wg-raised-opacity 走，拖动期间不重算 blur（每帧重算整块磨砂是 chip 卡顿的头号开销）；没设过时退回实时值。
      '  -webkit-backdrop-filter:blur(calc((1 - var(--wg-raised-opacity, var(--wg-surface-opacity, 0.85))) * 22px)) saturate(125%);',
      '  backdrop-filter:blur(calc((1 - var(--wg-raised-opacity, var(--wg-surface-opacity, 0.85))) * 22px)) saturate(125%);',
      '}',
      // popover 的表面配方（方案 C）已并入下方 PANEL_CSS 的 .wg-popover,.wg-panel 规则，
      // 同一套颜色科学只写一遍；CHIP_CSS 与 PANEL_CSS 都在 apply 时无条件注入。
    ].join('\n')
    const ensureChipCss = () => {
      if (typeof document === 'undefined') return null
      const TAG = 'dsh-workspace-isolate/chip'
      let tag = document.querySelector('style[data-plugin-css=' + JSON.stringify(TAG) + ']')
      if (tag === null) {
        tag = document.createElement('style')
        tag.dataset.pluginCss = TAG
          ; (document.head || document.documentElement).appendChild(tag)
      }
      if (tag.textContent !== CHIP_CSS) tag.textContent = CHIP_CSS
      return tag
    }
    ensureChipCss()
    // ── panel surfaces (#panel-readability) ───────────────────────────────
    // Same reason as the chip, taken one level up: the workspace list, the
    // plugin/skill cards and the action bar all borrowed the host's
    // --dsw-alias-bg-layer-* / -border-* tokens, and the wallpaper glass sheet
    // rewrites exactly those into translucent recipes it has no reason to know
    // about this panel. Pin opaque surfaces of our own and mark the source of
    // each bundle with a coloured edge plus a text badge, so colour is never
    // the only signal. The static palette is theme-invariant; only the neutral
    // scale is re-picked per theme through the host's own dark marker.
    // ── 表面与文字：与设置窗/侧栏**同一张玻璃配方**（2026-11-17 方案 A） ─────
    // 前身（方案②）是「--we-panel-color 实底 + --we-glass-alpha×0.45 染一层墙纸色」，
    // 但 --we-glass-alpha 的上限是 0.25（glass-layer.js：0.25 − glassAlpha/100×0.15，
    // 下限 0.10），乘 0.45 之后最透也只有 ~11% 着色 ⇒ 用户报「开关玻璃都没变化」。
    // 现在直接照抄玻璃插件**页面级**那三档配方（body[data-we-glass-page] 上的
    // --dsw-alias-bg-layer-1/2/3，权重 0.9/1.0/1.1）：可读性地板
    // --we-readability-floor × --we-readability-base（按主题钳制后的用户玻璃色）
    // + 剩余权重给 --we-surface-tint-light/dark × --we-glass-alpha。
    // 于是「玻璃透明度 / 玻璃颜色 / 玻璃保真度」三个旋钮对本面板同样生效，
    // 且与设置窗、侧栏、对话气泡在同一套颜色科学下；文字仍走宿主
    // --dsw-alias-label-*，对比度由地板下限兜住。
    const PANEL_CSS = [
      // 表面配方见 CHIP_CSS 顶部注释（方案 C）：基色 --we-panel-color、
      // 釉色 --we-surface-tint-light/dark、浓度 --wg-surface-opacity（滑杆）。
      // popover 与 panel 共用同一套表面配方（方案 C）：同一条选择器列表只写一遍，
      // 长 color-mix 配方不再抄两份，改一处不会漏另一处。
      // popover 的表面规则也放在这里，因为 CHIP_CSS 与 PANEL_CSS 都在 apply 时无条件注入。
      // 面板在侧栏里，背后是宿主自己的不透明底色，模糊一块纯色没有意义，
      // 还白付合成开销 —— 所以 backdrop-filter 只给浮层（portal 到 body，
      // 背后是对话内容，那里才有真正的磨砂）。
      // ── 层次（2026-12-19 重做）──────────────────────────────────────────────
      // 之前面板是「近白底 + 近白卡片」：--wg-base 取 --dsw-alias-bg-layer-1
      // （#f9fafb），卡片是 #fff，两者只差 1.5%，于是卡片只剩一条发丝线可辨。
      // 用户原话：「像一张竹青色的纸上突兀地写了一堆字」。现在自己定一套中性
      // 梯度 —— 面板底比卡片底暗一档（#eef0f3 vs #fff），卡片才有「浮起来」的
      // 依据；深色主题另给一套，别把亮色梯度硬套进暗色。
      '.wg-popover,.wg-panel{',
      '  --wg-base:#eef0f3;',
      '  --wg-line:rgba(16,24,40,.17);',
      '  --wg-line-strong:rgba(16,24,40,.28);',
      '  --wg-sunk:rgba(16,24,32,.05);',
      '  --wg-space-1:2px;',
      '  --wg-space-2:4px;',
      '  --wg-space-3:6px;',
      '  --wg-space-4:8px;',
      '  --wg-space-5:10px;',
      '  --wg-space-6:12px;',
      '  --wg-base-raised:var(--dsw-alias-bg-layer-3,#ffffff);',
      '  --wg-border:var(--dsw-alias-border-l2,rgba(128,128,128,.34));',
      '  --wg-card-border:color-mix(in srgb,var(--wg-base-raised) 55%,var(--dsw-alias-label-tertiary,#8b9097));',
      '  --wg-alpha:calc(0.22 + var(--wg-surface-opacity,.85) * .78);',
      // 卡片 / 按钮等抬升表面与磨砂半径用落盘值；实时值只喂 --wg-alpha（主表面底色）。
      '  --wg-alpha-raised:calc(0.30 + var(--wg-raised-opacity, var(--wg-surface-opacity,.85)) * .70);',
      '  --wg-bg:color-mix(in srgb,var(--wg-base) calc(var(--wg-alpha) * 100%),transparent);',
      '  --wg-bg-raised:color-mix(in srgb,var(--wg-base-raised) calc(var(--wg-alpha-raised) * 100%),transparent);',
      '  background:var(--wg-bg);',
      '  border:1px solid var(--wg-border);',
      '}',
      '.wg-popover{--wg-border:var(--dsw-alias-border-l2,rgba(30,30,30,.16));-webkit-backdrop-filter:blur(calc((1 - var(--wg-raised-opacity, var(--wg-surface-opacity, 0.85))) * 18px)) saturate(130%);backdrop-filter:blur(calc((1 - var(--wg-raised-opacity, var(--wg-surface-opacity, 0.85))) * 18px)) saturate(130%)}',
      '.wg-panel{--wg-border:var(--dsw-alias-border-l2,rgba(128,128,128,.26));border-radius:10px}',
      'body[data-ds-dark-theme] .wg-popover,body[data-ds-dark-theme] .wg-panel{--wg-base:#15171b;--wg-line:rgba(255,255,255,.14);--wg-line-strong:rgba(255,255,255,.30);--wg-sunk:rgba(255,255,255,.06)}',
      '.wg-wslist{display:flex;flex-direction:column;gap:var(--wg-space-2)}',
      '.wg-ws{display:flex;align-items:center;gap:var(--wg-space-4);padding:5px var(--wg-space-4);border-radius:8px;border:1px solid transparent;background:transparent;cursor:pointer}',
      '.wg-ws:hover{background:color-mix(in srgb,var(--wg-bg) 76%,var(--dsw-alias-label-tertiary,#8b9097))}',
      '.wg-ws--on,.wg-ws--on:hover{background:color-mix(in srgb,var(--wg-bg) 56%,var(--dsw-alias-label-tertiary,#8b9097));border-color:var(--wg-border)}',
      // 2026-12-19 第五轮：分区卡（.wg-sec）是唯一的外框。标题区 / 工作区 /
      // 外观 / 工具栏各自成一张细边分区卡；工作区行不再自带第二层框。
      '.wg-wsbar{display:flex;align-items:center;gap:var(--wg-space-3);flex-shrink:0}',
      '.wg-wssel{flex:1 1 auto;min-width:0;font:inherit;font-size:13px;font-weight:600;padding:var(--wg-space-2) var(--wg-space-4);border-radius:8px;border:1px solid var(--wg-line);background:var(--wg-sunk);color:var(--dsw-alias-label-primary,#1b1b1c);cursor:pointer}',
      '.wg-wssel:hover{border-color:var(--wg-line-strong)}',
      '.wg-wssel:focus{outline:none;border-color:var(--dsw-alias-border-l3,rgba(127,127,177,.34))}',
      '.wg-details{background:var(--wg-bg-raised);border:1px solid var(--wg-line);border-radius:12px;padding:var(--wg-space-5) var(--wg-space-6);flex-shrink:0;box-sizing:border-box;box-shadow:0 1px 2px rgba(16,24,40,.05),0 10px 22px -18px rgba(16,24,40,.35)}',
      '.wg-details>summary{display:flex;align-items:center;gap:var(--wg-space-4);cursor:pointer;list-style:none;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#61666b)}',
      '.wg-details>summary::-webkit-details-marker{display:none}',
      '.wg-details>summary::before{content:"▸";font-size:10px;width:10px;flex-shrink:0;color:var(--dsw-alias-label-tertiary,#8b9097);transition:transform .12s ease} ',
      '.wg-details[open]>summary::before{transform:rotate(90deg)}',
      '.wg-details-body{padding-top:var(--wg-space-4)}',
      '.wg-ops{display:flex;flex-direction:column;flex-shrink:0}',
      // 分区卡 + 瀑布流分栏（2026-12-19 第五轮）。.wg-sec 给标题 / 工作区 / 外观 /
      // 工具栏统一的外框（白底、1px 细边、12px 圆角、一层很浅的投影）；名字里
      // 刻意避开 .wg-card，避免和条目卡互相套娃。
      '.wg-sec{background:var(--wg-bg-raised);border:1px solid var(--wg-line);border-radius:12px;padding:var(--wg-space-5) var(--wg-space-6);box-sizing:border-box;flex-shrink:0;box-shadow:0 1px 2px rgba(16,24,40,.05),0 10px 22px -18px rgba(16,24,40,.35)}',
      'body[data-ds-dark-theme] .wg-sec,body[data-ds-dark-theme] .wg-details{box-shadow:0 1px 2px rgba(0,0,0,.35),0 10px 22px -18px rgba(0,0,0,.6)}',
      '.wg-hero{display:flex;flex-direction:column;gap:var(--wg-space-1)}',
      '.wg-wscard{display:flex;flex-direction:column;gap:var(--wg-space-3);border-left:3px solid var(--wg-ws-accent,var(--wg-line-strong))}',
      '.wg-sec-head{display:flex;align-items:center;gap:var(--wg-space-3)}',
      '.wg-sec-title{font-size:11px;font-weight:600;letter-spacing:.04em;color:var(--dsw-alias-label-tertiary,#757a81)}',
      '.wg-grid{display:flex;align-items:flex-start;gap:var(--wg-space-4);width:100%;box-sizing:border-box}',
      '.wg-col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:var(--wg-space-4)}',
      // 2026-12-19 第三轮：上一版把左侧色条删了，理由是「没有边界时它是唯一可见的
      // 东西」。但删掉之后卡片彻底失去来源辨识度 —— 用户：「社区的还是官方的都用灰
      // 色底色，而且还没有卡片细框，是单个插件、技能还是说多个一组根本看不明白」。
      // 结论：色条要留，但必须和「真正的描边 + 投影」同时存在，否则它就是唯一线索。
      // 现在每张卡左边一条 3px 来源色条（社区紫 / 官方琥珀 / 内置蓝），配 1px 实边
      // 和一层投影；多条目组再叠一层同色淡洗，一眼看出「这是一组而不是一条」。
      '.wg-card{background:var(--wg-bg-raised);border:1px solid var(--wg-line);border-left:3px solid var(--wg-accent,var(--wg-line-strong));border-radius:10px;box-shadow:0 1px 2px rgba(16,24,40,.06),0 8px 18px -10px rgba(16,24,40,.30)}',
      // 2026-12-19 第五轮（用户 m03284）：第四轮的固定 116px 高度在 380px 的 chip
      // 浮层里把卡片撑出一截空白；展开的组卡又靠 grid-column:1/-1 独占整行。
      // 现在卡片高度交还给内容（描述仍固定两行），组卡展开只把所在的一列往
      // 下推 —— 见 PluginCards 的瀑布流分栏，不再牵连同排邻居、不再占整行。
      // 
      // 卡片本身仍保留 1px 描边 + 3px 来源色条 + 浅投影。
      '.wg-card--plugin{display:flex;flex-direction:column;transition:border-color .12s ease,box-shadow .12s ease}',
      '.wg-card--open{border-color:var(--wg-line-strong)}',
      '.wg-card--plugin:hover{border-color:var(--wg-line-strong);box-shadow:0 1px 2px rgba(16,24,40,.06),0 8px 20px -10px rgba(16,24,40,.28)}',
      '.wg-card--community{--wg-accent:#7c3aed}',
      '.wg-card--official{--wg-accent:#b45309}',
      '.wg-card--internal{--wg-accent:#2563eb}',
      'body[data-ds-dark-theme] .wg-card--community{--wg-accent:#a78bfa}',
      'body[data-ds-dark-theme] .wg-card--official{--wg-accent:#f0b45c}',
      'body[data-ds-dark-theme] .wg-card--internal{--wg-accent:#60a5fa}',
      'body[data-ds-dark-theme] .wg-card{box-shadow:0 1px 2px rgba(0,0,0,.4),0 6px 16px -8px rgba(0,0,0,.6)}',
      // 多条目组：右上角一枚实心来源色「组」角标 + 顶部同色淡洗。以前组卡和单条目卡
      // 只靠底部一枚「3 个条目」灰药丸区分，用户看不出来。角标是形状级差异，
      // 不用读字就能分辨。
      '.wg-card--group{position:relative;background-image:linear-gradient(180deg,color-mix(in srgb,var(--wg-accent) 9%,transparent),transparent 62%)}',
      '.wg-card--group::before{content:attr(data-badge);position:absolute;top:-1px;right:-1px;font-size:9px;line-height:1;padding:2px 5px;border-radius:0 9px 0 8px;background:var(--wg-accent);color:#fff;font-weight:600;letter-spacing:.04em}',
      'body[data-ds-dark-theme] .wg-card--group::before{color:#0d1117}',
      '.wg-src{font-size:10px;padding:1px var(--wg-space-3);border-radius:999px;white-space:nowrap;border:1px solid transparent;font-weight:500}',
      // 官方以前是绿色 —— 和「已加载」的绿色药丸撞色，两件事在图上分不出来。
      // 改成琥珀，和紫（社区）、蓝（内置）构成三段清晰的色相环。
      '.wg-src--official{color:#8a5a12;background:rgba(180,83,9,.13);border-color:rgba(180,83,9,.26)}',
      'body[data-ds-dark-theme] .wg-src--official{color:#f5c67a;background:rgba(180,83,9,.26);border-color:rgba(245,198,122,.24)}',
      '.wg-src--community{color:#6d28d9;background:rgba(124,58,237,.12);border-color:rgba(124,58,237,.26)}',
      'body[data-ds-dark-theme] .wg-src--community{color:#c4b5fd;background:rgba(124,58,237,.26);border-color:rgba(196,181,253,.24)}',
      '.wg-src--internal{color:#1d4ed8;background:rgba(37,99,235,.10);border-color:rgba(37,99,235,.24)}',
      'body[data-ds-dark-theme] .wg-src--internal{color:#93c5fd;background:rgba(37,99,235,.24);border-color:rgba(147,197,253,.22)}',
      '.wg-pill{font-size:10px;padding:1px var(--wg-space-3);border-radius:999px;white-space:nowrap;color:var(--dsw-alias-label-tertiary,#757a81);background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#8b9097) 18%,transparent);border:1px solid var(--wg-border)}',
      '.wg-pill--on{color:var(--dsw-static-green-900,#233c2c);background:var(--dsw-static-green-100,#e6faed);border-color:transparent}',
      '.wg-pill--src{max-width:110px;overflow:hidden;text-overflow:ellipsis;vertical-align:bottom}',
      'body[data-ds-dark-theme] .wg-pill--on{color:var(--dsw-static-green-400,#4ed17e);background:var(--dsw-static-green-900,#233c2c)}',
      '.wg-hint{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#757a81)}',
      '.wg-banner{font-size:12px;padding:var(--wg-space-3) var(--wg-space-4);border-radius:7px;flex-shrink:0;background:color-mix(in srgb,var(--wg-bg) 78%,var(--dsw-alias-label-tertiary,#8b9097));border:1px solid var(--wg-border)}',
      '.wg-banner--error{color:var(--dsw-static-red-600,#b43a3a);background:var(--dsw-static-red-100,#fdecec);border-color:rgba(180,58,58,.34)}',
      'body[data-ds-dark-theme] .wg-banner--error{color:var(--dsw-static-red-400,#f87171);background:var(--dsw-static-red-900,#3a1c1c);border-color:rgba(248,113,113,.34)}',
      '.wg-banner--ok{color:var(--dsw-static-green-900,#233c2c);background:var(--dsw-static-green-100,#e6faed);border-color:rgba(35,60,44,.34)}',
      'body[data-ds-dark-theme] .wg-banner--ok{color:var(--dsw-static-green-400,#4ed17e);background:var(--dsw-static-green-900,#233c2c)}',
      '.wg-seg{display:inline-flex;padding:var(--wg-space-1);gap:var(--wg-space-1);border-radius:8px;flex-shrink:0;background:color-mix(in srgb,var(--wg-bg) 72%,var(--dsw-alias-label-tertiary,#8b9097));border:1px solid var(--wg-border)}',
      '.wg-seg-btn{font-size:11px;padding:var(--wg-space-1) var(--wg-space-4);border-radius:6px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);cursor:pointer}',
      '.wg-seg-btn--on{background:var(--wg-bg-raised);color:var(--dsw-alias-label-primary,#1b1b1c);font-weight:500;box-shadow:0 1px 2px rgba(0,0,0,.14)}',
      '.wg-btn{font-size:12px;padding:var(--wg-space-2) var(--wg-space-5);border-radius:7px;cursor:pointer;flex-shrink:0;background:var(--wg-bg-raised);border:1px solid var(--wg-border);color:var(--dsw-alias-label-primary,#1b1b1c)}',
      '.wg-btn--primary{background:var(--dsw-static-green-500,#22c55e);border-color:transparent;color:#ffffff}',
      'body[data-ds-dark-theme] .wg-btn--primary{background:var(--dsw-static-green-500,#22c55e);color:#08130c}',
      // 按钮分级：以前一排 5 个按钮全是同一种「浅底 + 细边 + 主色文字」，
      // 「保存并应用」是唯一有后果的动作，却和「清空」长得一样。现在只有主
      // 动作是实心绿，其余退成幽灵按钮，破坏性的（停止门控）单独给红色文字。
      '.wg-btn:hover:not(:disabled){border-color:var(--wg-line-strong)}',
      '.wg-btn:disabled{opacity:.5;cursor:default}',
      '.wg-btn--ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary,#61666b)}',
      '.wg-btn--ghost:hover:not(:disabled){background:var(--wg-sunk);border-color:var(--wg-line)}',
      '.wg-btn--danger{color:var(--dsw-static-red-600,#dc2626)}',
      '.wg-name{font-weight:500;color:var(--dsw-alias-label-primary,#1b1b1c);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wg-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:11px;color:var(--dsw-alias-label-tertiary,#757a81);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wg-title{font-weight:600;font-size:15px;color:var(--dsw-alias-label-primary,#1b1b1c)}',
      '.wg-subtitle{color:var(--dsw-alias-label-secondary,#757a81);font-size:12px;line-height:1.5;flex-shrink:0}',
      // 2026-12-19：本插件自己的版本号（由 host 从 package.json 读入 /state.pluginVersion），面板标题与 chip 浮层标题共用。
      '.wg-ver{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:10px;font-weight:500;line-height:16px;padding:0 6px;border-radius:999px;white-space:nowrap;flex-shrink:0;color:var(--dsw-alias-label-secondary,#61666b);background:var(--wg-sunk);border:1px solid var(--wg-line)}',
      '.wg-section{font-size:12px;font-weight:600;margin:var(--wg-space-5) 0 var(--wg-space-2);flex-shrink:0;color:var(--dsw-alias-label-secondary,#61666b)}',
      '.wg-card-title{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:12px;font-weight:600;letter-spacing:-.01em;color:var(--dsw-alias-label-primary,#1b1b1c);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wg-card-desc{font-size:11.5px;line-height:1.5;height:34.5px;color:var(--dsw-alias-label-tertiary,#757a81);margin-top:var(--wg-space-2);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
      '.wg-card-head{display:flex;align-items:flex-start;gap:var(--wg-space-4)}',
      '.wg-card-head>input[type=checkbox]{margin:3px 0 0;accent-color:var(--dsw-static-green-500,#22c55e);width:14px;height:14px;flex-shrink:0;cursor:pointer}',
      // 标签行上方加一条发丝线，把「信息区」和「状态区」分开。以前卡片底部是
      // 一大块空白加一排小药丸，看起来像没写完（预览判读：「标题与描述集中在
      // 顶部、标签贴底，中间留白较大」）。
      '.wg-card-meta{display:flex;align-items:center;gap:var(--wg-space-2);margin-top:var(--wg-space-3);padding-top:var(--wg-space-2);border-top:1px solid var(--wg-line);flex-wrap:wrap}',
      // 类型标签：以前每张卡只有「来源 + 版本 + 状态」，读者得靠包名前缀猜这是
      // 插件还是技能。现在加一枚带边框的类型标签，和来源色、状态色并排。
      '.wg-tag{font-size:9.5px;line-height:1.4;padding:0 var(--wg-space-2);border-radius:4px;letter-spacing:.06em;text-transform:uppercase;font-weight:600;color:var(--dsw-alias-label-secondary,#61666b);background:transparent;border:1px solid var(--wg-line-strong)}',
      '.wg-entry{display:flex;align-items:center;gap:var(--wg-space-4);padding:var(--wg-space-3) 0 0}',
      '.wg-entry>input[type=checkbox]{accent-color:var(--dsw-static-green-500,#22c55e);width:13px;height:13px;flex-shrink:0;cursor:pointer}',
      '.wg-entry-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wg-chevron{font-size:10px;color:var(--dsw-alias-label-tertiary,#8b9097);width:12px;text-align:center;flex-shrink:0}',
      '.wg-grow{flex:1;min-width:0}',
      '.wg-switch{flex-shrink:0;margin-top:var(--wg-space-1);width:30px;height:16px;border-radius:8px;border:none;padding:0;cursor:pointer;background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#8b9097) 42%,transparent)}',
      '.wg-switch--on{background:var(--dsw-static-green-500,#22c55e)}',
      '.wg-switch__thumb{display:block;width:12px;height:12px;border-radius:6px;background:#ffffff;margin-left:var(--wg-space-1);transform:translateX(0);transition:transform .12s ease}',
      '.wg-switch--on .wg-switch__thumb{transform:translateX(14px)}',
      // 2026-12-18：去掉这里自带的 margin-top:10px。容器已统一用 gap，
      // 留着会让「诊断信息」这一行的上间距变成 8+10=18，比周围都大 —— 正是用户
      // 说的「纵向间距不统一」。间距只由父容器的 gap 决定。
      '.wg-diag{align-self:flex-start;flex-shrink:0;border:1px solid var(--wg-line);border-radius:8px;padding:var(--wg-space-2) var(--wg-space-4);background:var(--wg-sunk)}',
      '.wg-diag-body{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:10px;color:var(--dsw-alias-label-tertiary,#757a81);white-space:pre-wrap;word-break:break-word;margin-top:var(--wg-space-2)}',
      '.wg-range{display:flex;align-items:center;gap:var(--wg-space-4);margin-top:var(--wg-space-4)}',
      '.wg-range input{flex:1;min-width:0;cursor:pointer;accent-color:var(--dsw-static-green-500,#22c55e)}',
      '.wg-range-val{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:11px;color:var(--dsw-alias-label-secondary,#61666b);min-width:40px;text-align:right;font-variant-numeric:tabular-nums}',
      // 2026-12-18：预览改成 flex 换行，chip 不再绝对定位压在正文上（长工作区名会盖住文字）。
      // 外观卡里的预览区是唯一「拖动中也要看到卡片变透」的地方：把 raised 的 alpha 改回实时值（只在预览区这一小块重绘）。
      '.wg-preview{--wg-alpha-raised:calc(0.30 + var(--wg-surface-opacity,.85) * .70);display:flex;flex-wrap:wrap;align-items:flex-start;gap:var(--wg-space-3) var(--wg-space-5);margin-top:var(--wg-space-4);padding:var(--wg-space-4) var(--wg-space-5);border-radius:8px;border:1px dashed var(--wg-border);background:color-mix(in srgb,var(--wg-bg) 58%,var(--dsw-alias-label-tertiary,#8b9097))}',
      '.wg-preview-copy{flex:1 1 150px;min-width:0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary,#757a81)}',
      '.wg-preview-copy p{margin:var(--wg-space-1) 0}',
      // chip 在 S.chip 里写死 maxWidth:280（内联样式，类选择器盖不掉），窄面板下会溢出，
      // 所以这里给 chip 补 min-width:0 让 flex 收缩，文字交给 chipText 的省略号。
      '.wg-preview-chipwrap{display:flex;flex:1 1 auto;min-width:0;max-width:100%}',
      '.wg-preview-chipwrap>.wg-chip{min-width:0;flex:0 1 auto}',
      '.wg-preview-rows{flex:1 1 100%;display:flex;flex-direction:column;gap:var(--wg-space-2);margin-top:var(--wg-space-1)}',
      '.wg-search{flex:1 1 140px;min-width:0;box-sizing:border-box;font:inherit;font-size:12px;line-height:1.4;padding:3px var(--wg-space-4);border-radius:7px;border:1px solid var(--wg-border);background:var(--wg-bg-raised);color:inherit;outline:none}',
      '.wg-search:focus{border-color:var(--dsw-alias-border-l3,rgba(127,127,177,.34))}',
      '.wg-search::placeholder{color:var(--dsw-alias-label-tertiary,#8b9097)}',
      // 控件带：页签 / 搜索 / 筛选过去直接摆在白底上，和下面的说明文字、上面的
      // 标题同级同重，读者分不清哪一行是「能点的东西」。给它们一条下沉的浅色
      // 底 + 细边，控件就自成一区，说明文字才退回背景。
      '.wg-toolbar{display:flex;align-items:center;gap:var(--wg-space-3);flex-wrap:wrap;padding:var(--wg-space-2) var(--wg-space-3);border-radius:10px;background:var(--wg-sunk);border:1px solid var(--wg-line)}',
      '.wg-hint--row{display:flex;flex-wrap:wrap;gap:var(--wg-space-2);align-items:baseline}',
      '.wg-hint--row>span+span::before{content:"·";margin-right:var(--wg-space-2);opacity:.6}',
    ].join('\n')
    const ensurePanelCss = () => {
      if (typeof document === 'undefined') return null
      const TAG = 'dsh-workspace-isolate/panel'
      let tag = document.querySelector('style[data-plugin-css=' + JSON.stringify(TAG) + ']')
      if (tag === null) {
        tag = document.createElement('style')
        tag.dataset.pluginCss = TAG
          ; (document.head || document.documentElement).appendChild(tag)
      }
      if (tag.textContent !== PANEL_CSS) tag.textContent = PANEL_CSS
      return tag
    }
    ensurePanelCss()
    // ── 外观：表面不透明度（方案 C 的唯一旋钮）─────────────────────────────
    // 写在 <html> 上，面板与 portal 到 body 的 chip / popover 都能继承；
    // CSS 里写的是 var(--wg-surface-opacity, 0.85)，未设置过时也有可用默认值。
    const DEFAULT_SURFACE_OPACITY = 85
    const clampOpacity = (value) => {
      const n = Number(value)
      if (!Number.isFinite(n)) return DEFAULT_SURFACE_OPACITY
      return Math.min(100, Math.max(0, Math.round(n)))
    }
    // 2026-12-19 第六轮（chip 拖杆仍卡顿）。以前每个 input 事件都写
    // document.documentElement 的 --wg-surface-opacity：整份宿主 DOM 的自定义属性
    // 继承失效重算；同时 .wg-popover 的 backdrop-filter 半径跟着浓度变（每帧重新
    // 磨砂整块浮层），20 多张卡片的底色也跟着变 —— 三件最贵的事每帧一起做。
    // 现在拆成两个变量，而且只写到本插件自己的根节点上（不再碰 documentElement）：
    //   --wg-surface-opacity  实时值：只驱动浮层/面板自己的底色 α 与预览区
    //   --wg-raised-opacity   落盘值：驱动卡片等抬升表面的底色 α 与磨砂半径，
    //                         拖动期间保持不动，松手/失焦提交时才更新
    const OPACITY_ROOTS = '.wg-chip, .wg-popover, .wg-panel'
    const setOpacityVar = (name, value) => {
      if (typeof document === 'undefined') return
      const roots = document.querySelectorAll(OPACITY_ROOTS)
      for (let i = 0; i < roots.length; i += 1) {
        if (roots[i].style.getPropertyValue(name) !== value) roots[i].style.setProperty(name, value)
      }
    }
    const writeOpacityLabels = (n) => {
      if (typeof document === 'undefined') return
      const nodes = document.querySelectorAll('[data-wg-op]')
      for (let i = 0; i < nodes.length; i += 1) nodes[i].textContent = String(n) + '%'
    }
    // 最近一次落盘的浓度。新挂载的面板/浮层用它做 useState 初值，避免闪一下 85%。
    let committedOpacity = DEFAULT_SURFACE_OPACITY
    let previewFrame = 0
    let previewPending = null
    const initialSurfaceOpacity = () => committedOpacity
    // 提交态：两个变量一起写（新开的浮层/面板挂载后由 effect 调一次）。
    const applySurfaceOpacity = (value) => {
      const n = clampOpacity(value)
      committedOpacity = n
      previewPending = null
      if (previewFrame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(previewFrame)
      previewFrame = 0
      setOpacityVar('--wg-surface-opacity', String(n / 100))
      setOpacityVar('--wg-raised-opacity', String(n / 100))
      writeOpacityLabels(n)
      return n
    }
    // 拖动预览态：只改主表面的 α；卡片（--wg-raised-opacity）与磨砂半径都不动。
    const applyPreviewOpacity = (value) => {
      const n = clampOpacity(value)
      setOpacityVar('--wg-surface-opacity', String(n / 100))
      return n
    }
    // 拖杆时只写 CSS 变量 + 标签文本，不碰 React state；同一帧内的多次 input 合并成一次。
    const paintOpacity = (value) => {
      const n = clampOpacity(value)
      previewPending = n
      if (typeof document === 'undefined') return n
      if (typeof requestAnimationFrame !== 'function') {
        applyPreviewOpacity(n)
        writeOpacityLabels(n)
        return n
      }
      if (!previewFrame) {
        previewFrame = requestAnimationFrame(function () {
          previewFrame = 0
          if (previewPending === null) return
          const next = previewPending
          previewPending = null
          applyPreviewOpacity(next)
          writeOpacityLabels(next)
        })
      }
      return n
    }
    // React throws #31 ("Objects are not valid as a React child") when a plain
    // object reaches the child list. Every field below comes from host JSON, so
    // one unexpected object would blank the whole panel. This wrapper keeps
    // rendering by substituting a readable placeholder, and records the first
    // offending child so the cause is visible in the diagnostics log.
    const h = function (type, props) {
      const children = Array.prototype.slice.call(arguments, 2)
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i]
        if (child === null || child === undefined || typeof child !== 'object') continue
        if (Array.isArray(child) || child.$$typeof !== undefined) continue
        if (child.type !== undefined && child.props !== undefined) continue
        try {
          const bug = {
            type: typeof type === 'string' ? type : ((type && type.name) || 'component'),
            ctor: (child.constructor && child.constructor.name) || typeof child,
            keys: Object.keys(child).slice(0, 24),
            json: safeString(JSON.stringify(child)).slice(0, 600),
            at: new Date().toISOString(),
          }
          window.__workspaceIsolateChildBug = bug
          postDiag({ kind: 'child-bug', bug: bug })
        } catch { /* diagnostics must never break rendering */ }
        children[i] = '[object ' + ((child.constructor && child.constructor.name) || 'Object') + ']'
      }
      return createElement.apply(React, [type, props].concat(children))
    }
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-workspace-isolate'
    // Portals need react-dom, which the DSH client module loader registers just
    // like react. Detected rather than assumed so a host without it degrades to
    // the in-header popover instead of failing to load.
    let createPortal = null
    try {
      const ReactDOM = require('react-dom')
      if (ReactDOM && typeof ReactDOM.createPortal === 'function') createPortal = ReactDOM.createPortal
    } catch { createPortal = null }
    const PANEL_ID = 'workspace-isolate'
    const PANEL_ORDER = 95
    const CHIP_ID = 'workspace-isolate-chip'
    const CHIP_ORDER = 5
    const HEADER_SLOT = 'conversation.session.header.utilities'
    const ROUTE = 'api/dsh-workspace-isolate'

    const DICT = {
      en: {
        'meta.title': 'Workspace Isolate',
        'meta.description': 'Per-workspace plugin and skill inventory.',
        'entry.label': 'Workspace Isolate',
        'title': 'Workspace Isolate',
        'subtitle': 'Every workspace lists its own plugins and skills, in the sidebar panel and in the chip.',
        'workspace': 'Workspace',
        'path': 'Path',
        'status': 'Status',
        'armed': 'Gated',
        'unarmed': 'Not gated',
        'tab.plugins': 'Plugins',
        'kind.plugin': 'Plugin',
        'tab.skills': 'Skills',
        'filter.all': 'All',
        'filter.community': 'Community',
        'filter.official': 'Official',
        'search.placeholder': 'Search plugins and skills',
        'search.clear': 'Clear',
        'search.noResults': 'No plugin or skill matches.',
        'hint.live': 'Gating switches apply immediately; no DSH restart is needed.',
        'hint.restart.profile': 'Entries turned off in cordis.patch.yml need a DSH restart after you edit them.',
        'hint.skills.explorer': 'Skill toggles are written through dsh-skill-explorer when that plugin is loaded. A running session may not reload them at once - start a new session if nothing changes.',
        'badge.official': 'official',
        'badge.community': 'community',
        'badge.internal': 'internal',
        'badge.group': 'group',
        'col.name': 'Name',
        'col.state': 'State',
        'col.entries': 'Entries',
        'col.source': 'Source',
        'col.description': 'Description',
        'action.save': 'Save and apply',
        'action.capture': 'Capture current',
        'action.clear': 'Clear',
        'action.refresh': 'Refresh',
        'action.apply': 'Re-apply',
        'action.arm': 'Gate this workspace',
        'action.unarm': 'Stop gating',
        'action.all.on': 'Enable all',
        'appearance': 'Appearance',
        'appearance.opacity': 'Surface opacity',
        'appearance.opacity.hint':
          'How opaque the panel, chip and popover sit over the wallpaper, with a frosted-glass effect of their own. Lower values let the wallpaper show through, and the text then competes with the DSH content behind it; 100 is fully opaque.',
        'appearance.preview': 'Preview',
        'appearance.preview.copy':
          'The chip sits in the conversation header, right on top of the message text. Drag the slider to see how far the surface can go while this line stays readable.',
        'appearance.preview.hint': 'Everything above is a preview: plugins from different sources render differently, and the cards shown are plugin cards as an example.',
        'action.all.off': 'Disable all',
        'state.loaded': 'loaded',
        'state.disabled': 'off',
        'state.protected': 'protected',
        'state.group': 'group',
        'state.required': 'required',
        'state.profileOff': 'off (profile)',
        'state.idle': 'idle',
        'state.entries': 'entries',
        'notice.saved': 'Saved.',
        'notice.captured': 'Captured the current loader state.',
        'notice.cleared': 'Cleared.',
        'notice.armed': 'Gating this workspace.',
        'notice.unarmed': 'Gating released.',
        'notice.applied': 'Applied.',
        'error.load': 'Could not load state.',
        'error.save': 'Could not save.',
        'error.agentActive': 'An agent is running; the loader is process-wide, so the change waits for it to finish.',
        'warn.stale': '{n} saved switch(es) match no plugin any more. Remove and save again to clear them.',
        'warn.write': 'Could not write the plugin data file: {error}',
        'empty.workspaces': 'No workspace registered yet.',
        'empty.skills': 'No skill visible from this workspace directory.',
        'empty.plugins': 'No plugin entry loaded.',
        'empty.filter': 'Nothing in this group.',
        'hint.gating':
          'Unticking a plugin switches it off for this workspace only. The mapping is stored in the plugin data file, never in cordis.patch.yml.',
        'hint.protected': 'Core entries cannot be switched off.',
        'hint.required': 'Entries that other loaded entries inject cannot be switched off.',
        'hint.filter': 'Official = the @deepseek-ai/* runtime bundles. Community = everything you installed.',
        'checking': 'Checking...',
        'chip.title': 'Plugins and skills visible in this workspace',
        'chip.close': 'Close',
        'chip.follow.off': 'Follow workspace',
        'chip.follow.on': 'Following',
        'chip.follow.on.done': 'Following the current workspace.',
        'chip.follow.off.done': 'Follow stopped.',
        'chip.follow.hint': 'Applies this workspace switches whenever the current workspace changes.',
        'diag.title': 'Diagnostics',
        'diag.doctor': 'Self-check',
        'diag.doctor.ok': 'No disagreement between state file, held switches and loader.',
        'diag.doctor.armed': 'armed workspace',
        'diag.doctor.policy': 'policy',
        'diag.doctor.applied': 'held',
        'diag.doctor.entries': 'loader entries',
        'diag.main': 'main slot rows',
        'diag.live': 'live rows',
        'diag.crash': 'last crash',
        'diag.none': 'no crash reported',
        'diag.panelCrash': 'panel rendering crashed',
        'explorer.loading': 'Reading the skill explorer...',
        'explorer.empty': 'No skill in this workspace directory.',
        'explorer.enabled': 'enabled',
        'explorer.disabled': 'disabled',
        'explorer.on': 'Model may invoke this skill',
        'explorer.off': 'Model may not invoke this skill',
        'explorer.locked': 'read-only',
        'explorer.when': 'When to use',
        'explorer.state.editable': 'editable',
        'explorer.state.provider-file': 'provider file',
        'explorer.state.virtual': 'virtual',
      },
      zh: {
        'meta.title': '工作区隔离',
        'meta.description': '按工作区查看插件与技能，并可按工作区关闭插件。',
        'entry.label': '工作区隔离',
        'title': '工作区隔离',
        'subtitle': '每个工作区均能在侧边栏界面或chip中看到对应的插件与技能。',
        'workspace': '工作区',
        'path': '路径',
        'status': '状态',
        'armed': '门控中',
        'unarmed': '未门控',
        'tab.plugins': '插件',
        'kind.plugin': '插件',
        'tab.skills': '技能',
        'filter.all': '全部',
        'filter.community': '社区',
        'filter.official': '官方',
        'search.placeholder': '搜索插件与技能',
        'search.clear': '清除',
        'search.noResults': '没有匹配的插件或技能。',
        'hint.live': '门控开关实时生效，无需重启 DSH。',
        'hint.restart.profile': '在 cordis.patch.yml 里关闭的条目，改完需要重启 DSH。',
        'hint.skills.explorer': '技能开关经由 dsh-skill-explorer 写入（该插件需已加载）。正在进行的会话不一定立刻重新加载技能；没有变化就新开会话。',
        'badge.official': '官方',
        'badge.community': '社区',
        'badge.internal': '内部',
        'badge.group': '组',
        'col.name': '名称',
        'col.state': '状态',
        'col.entries': '条目',
        'col.source': '来源',
        'col.description': '说明',
        'action.save': '保存并应用',
        'action.capture': '捕获当前状态',
        'action.clear': '清空',
        'action.refresh': '刷新',
        'action.apply': '重新应用',
        'action.arm': '对本工作区启用门控',
        'action.unarm': '停止门控',
        'action.all.on': '全部开启',
        'appearance': '外观',
        'appearance.opacity': '表面不透明度',
        'appearance.opacity.hint': '插件面板、chip 与浮层压在壁纸上，并适配一个磨砂玻璃效果，防止拉低会透出壁纸，文字与DSH内容抢显示；100%为完全不透明。',
        'appearance.preview': '预览',
        'appearance.preview.copy':
          'Chip位于对话头部，直接压在消息正文上。你可以通过拖动滑杆看效果程度，这一行字应该清晰可读。',
        'appearance.preview.hint': '以上内容为预览效果，不同来源的插件会显示出不同的样式，当前展示以插件卡片为例',
        'action.all.off': '全部关闭',
        'state.loaded': '已加载',
        'state.disabled': '已关闭',
        'state.protected': '受保护',
        'state.group': '分组',
        'state.required': '被依赖',
        'state.profileOff': '已关闭（配置）',
        'state.idle': '未加载',
        'state.entries': '个条目',
        'notice.saved': '已保存。',
        'notice.captured': '已捕获当前 loader 状态。',
        'notice.cleared': '已清空。',
        'notice.armed': '已对本工作区启用门控。',
        'notice.unarmed': '已停止门控。',
        'notice.applied': '已应用。',
        'error.load': '无法读取状态。',
        'error.save': '保存失败。',
        'error.agentActive': '有对话正在运行；loader 是进程级的，这次切换会等它结束后再生效。',
        'warn.stale': '有 {n} 个已保存的开关已经找不到对应插件。清空后重新保存即可移除。',
        'warn.write': '写入插件数据文件失败：{error}',
        'empty.workspaces': '还没有登记任何工作区。',
        'empty.skills': '该工作区目录下看不到技能。',
        'empty.plugins': '没有已加载的插件条目。',
        'empty.filter': '该分组下没有内容。',
        'hint.gating': '取消勾选只对当前工作区关闭该插件。映射存在插件自己的数据文件里，不会写 cordis.patch.yml。',
        'hint.protected': '核心条目不可关闭。',
        'hint.required': '被其他已加载条目依赖的条目不可关闭。',
        'hint.filter': '官方 = @deepseek-ai/* 运行时自带插件；社区 = 你自己安装的插件。',
        'checking': '正在检查...',
        'chip.title': '当前工作区可见的插件与技能',
        'chip.close': '关闭',
        'chip.follow.off': '跟随工作区',
        'chip.follow.on': '跟随中',
        'chip.follow.on.done': '已开启跟随：切换工作区时自动套用门控。',
        'chip.follow.off.done': '已停止跟随。',
        'chip.follow.hint': '切换工作区时自动套用该工作区的插件开关。',
        'diag.title': '诊断信息',
        'diag.doctor': '自检',
        'diag.doctor.ok': '状态文件、已持有的开关与 loader 三者一致。',
        'diag.doctor.armed': '门控工作区',
        'diag.doctor.policy': '策略',
        'diag.doctor.applied': '已持有',
        'diag.doctor.entries': 'loader 条目',
        'diag.main': 'main 槽位条目',
        'diag.live': '生效条目',
        'diag.crash': '最近崩溃',
        'diag.none': '未报告崩溃',
        'diag.panelCrash': '面板渲染崩溃',
        'explorer.loading': '正在读取技能中心...',
        'explorer.empty': '该工作区目录下没有技能。',
        'explorer.enabled': '已启用',
        'explorer.disabled': '已停用',
        'explorer.on': '模型可调用该技能',
        'explorer.off': '模型不可调用该技能',
        'explorer.locked': '只读',
        'explorer.when': '何时使用',
        'explorer.state.editable': '可编辑',
        'explorer.state.provider-file': '提供者文件',
        'explorer.state.virtual': '虚拟',
      },
    }

    let tt = function (key) { return key }

    // The routes answer rejections with machine codes ('agent-active'). Show the
    // reader-facing sentence instead of leaking the raw code into the banner.
    function describeError(error, tt) {
      const raw = String((error && error.message) || error || '')
      if (raw === 'agent-active' || raw.indexOf('agent-active') !== -1) return tt('error.agentActive')
      return raw
    }

    // Host theme tokens. DSH defines this alias set on `body` (light) and on
    // `body[data-ds-dark-theme]` (dark), so a value that resolves through them
    // follows the reader's chosen theme with no media query of our own. Each
    // comma fallback is only for a host older than the token, and is written to
    // read correctly in either theme.
    const C = {
      fg: 'var(--dsw-alias-label-primary,#1f2328)',
      fg2: 'var(--dsw-alias-label-secondary,#57606a)',
      fgMuted: 'var(--dsw-alias-label-tertiary,#57606a)',
      fgFaint: 'var(--dsw-alias-label-dimmed,#8b949e)',
      border: 'var(--dsw-alias-border-l2,rgba(127,127,177,.22))',
      borderStrong: 'var(--dsw-alias-border-l3,rgba(127,127,177,.34))',
      bg: 'var(--dsw-alias-bg-layer-1,#ffffff)',
      bg2: 'var(--dsw-alias-bg-layer-2,#f6f8fa)',
      bgHover: 'var(--dsw-alias-interactive-bg-hover,rgba(127,127,177,.08))',
      bgSolid: 'var(--dsw-alias-interactive-bg-hover-solid,#e6e9ee)',
      accent: 'var(--dsw-alias-state-business-primary,#1f6feb)',
      accentSoft: 'var(--dsw-alias-interactive-bg-hover-accent,rgba(31,111,235,.14))',
      onAccent: 'var(--dsw-alias-label-primary-foreground,#ffffff)',
      danger: 'var(--dsw-alias-state-error-primary,#cf222e)',
      success: 'var(--dsw-alias-state-success-primary,#1a7f37)',
      thumb: 'var(--dsw-alias-switch-thumb,#ffffff)',
      mono: 'ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace',
    }

    const S = {
      root: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0, gap: 'var(--wg-space-4, 8px)', padding: 12, boxSizing: 'border-box', fontSize: 13, color: C.fg, overflow: 'hidden' },
      header: { display: 'flex', alignItems: 'center', gap: 'var(--wg-space-4, 8px)', flexShrink: 0 },
      title: { fontWeight: 600, fontSize: 15 },
      grow: { flex: 1, minWidth: 0 },
      subtitle: { color: C.fgMuted, fontSize: 12, lineHeight: 1.5, flexShrink: 0 },
      card: { borderRadius: 10, padding: 10 },
      row: { display: 'flex', alignItems: 'center', gap: 'var(--wg-space-4, 8px)', padding: '5px 0', borderBottom: '1px solid ' + C.border },
      rowLast: { display: 'flex', alignItems: 'center', gap: 'var(--wg-space-4, 8px)', padding: '5px 0' },
      name: { fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      mono: { fontFamily: C.mono, fontSize: 11, color: C.fgMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      pill: { fontSize: 10, padding: '1px 6px', borderRadius: 999, whiteSpace: 'nowrap' },
      pillOn: { fontSize: 10, padding: '1px 6px', borderRadius: 999, whiteSpace: 'nowrap' },
      btn: { fontSize: 12, padding: '4px 10px', borderRadius: 7, cursor: 'pointer', flexShrink: 0 },
      btnPrimary: { fontSize: 12, padding: '4px 10px', borderRadius: 7, cursor: 'pointer', flexShrink: 0 },
      seg: { display: 'inline-flex', padding: 2, gap: 'var(--wg-space-1, 2px)', borderRadius: 8, flexShrink: 0 },
      segBtn: { fontSize: 11, padding: '2px 8px', borderRadius: 6, cursor: 'pointer' },
      segBtnOn: { fontSize: 11, padding: '2px 8px', borderRadius: 6, cursor: 'pointer', fontWeight: 500 },
      actions: { display: 'flex', gap: 'var(--wg-space-3, 6px)', flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 },
      search: { flex: '1 1 140px', minWidth: 0 },
      banner: { fontSize: 12, padding: '6px 8px', borderRadius: 7, flexShrink: 0 },
      error: {},
      notice: {},
      hint: { fontSize: 11, lineHeight: 1.5 },
      table: { width: '100%', borderCollapse: 'collapse' },
      th: { textAlign: 'left', fontSize: 11, color: C.fgMuted, fontWeight: 500, padding: '3px 6px 3px 0' },
      td: { padding: '3px 6px 3px 0', verticalAlign: 'top' },
      scroll: { overflow: 'auto', flex: 1, minHeight: 0, minWidth: 0 },
      section: { fontSize: 12, fontWeight: 600, margin: '10px 0 4px', flexShrink: 0 },
      cardHead: { display: 'flex', alignItems: 'center', gap: 8 },
      cardTitle: { fontFamily: C.mono, fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      cardDesc: { fontSize: 11, lineHeight: 1.35, marginTop: 2, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' },
      cardVer: { fontSize: 10, color: C.fgMuted, fontFamily: C.mono },
      skillTh: { textAlign: 'left', fontSize: 11, color: C.fgMuted, fontWeight: 500, padding: '2px 6px 2px 0' },
      skillTd: { padding: '2px 6px 2px 0', verticalAlign: 'top', fontSize: 11, lineHeight: 1.35 },
      skillDesc: { padding: '2px 6px 2px 0', verticalAlign: 'top', fontSize: 11, lineHeight: 1.35, color: C.fgMuted },
      cardMeta: { display: 'flex', alignItems: 'center', gap: 'var(--wg-space-3, 6px)', marginTop: 3, flexWrap: 'wrap' },
      entryRow: { display: 'flex', alignItems: 'center', gap: 'var(--wg-space-4, 8px)', padding: '4px 0' },
      entryName: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      chevron: { fontSize: 10, width: 12, textAlign: 'center', flexShrink: 0 },
      // Surface colours for the chip and its popover live in CHIP_CSS at
      // the top of this factory: the wallpaper glass sheet remaps the
      // --dsw-alias-bg-layer-* / -border-* tokens to translucent recipes, and
      // these two surfaces are not ones that recipe knows about.
      chip: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, lineHeight: '18px', padding: '1px 8px', borderRadius: 999, cursor: 'pointer', maxWidth: 280 },
      chipText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 130 },
      chipMeta: { whiteSpace: 'nowrap' },
      // 2026-12-18：这个容器此前**没有 gap**，靠 popHeader.marginBottom(2) 与
      // popPath.marginBottom(6) 拼间距 —— 于是「按钮行 → 外观块」是 0，
      // 而 GateBody 内部是 8，视觉上就成了「外观条紧贴按钮、下面却很松」。
      // 现在统一由 gap 决定，子元素不再各自加 margin。
      popover: { position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: 360, maxWidth: '80vw', maxHeight: '72vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 'var(--wg-space-4, 8px)', borderRadius: 12, boxShadow: '0 12px 32px rgba(0,0,0,.30), 0 2px 8px rgba(0,0,0,.16)', zIndex: 60, padding: 12, textAlign: 'left' },
      // 标题 + 路径是一个整体（副标题紧贴标题 2px），所以包一层自己带 gap。
      popHead: { display: 'flex', flexDirection: 'column', gap: 'var(--wg-space-1, 2px)', flexShrink: 0 },
      popHeader: { display: 'flex', alignItems: 'center', gap: 'var(--wg-space-4, 8px)', flexShrink: 0 },
      popTitle: { fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 230 },
      popPath: { fontFamily: C.mono, fontSize: 10, color: C.fgMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 },
      diag: { flexShrink: 0 },
      diagBody: { fontFamily: C.mono, fontSize: 10, whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginTop: 4 },
    }

    function PanelIcon(props) {
      const size = props && props.size || 18
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M3 21V8l9-5 9 5v13' }),
        h('path', { d: 'M9 21v-6h6v6' }),
        h('path', { d: 'M3 21h18' }))
    }

    // ---------------------------------------------------------------- helpers

    /** '@scope/pkg/sub/path' -> '@scope/pkg'; 'pkg/sub' -> 'pkg'. */
    function pkgOf(name) {
      if (!name) return ''
      const parts = String(name).split('/')
      return String(name).charAt(0) === '@' ? parts.slice(0, 2).join('/') : parts[0]
    }

    /** Official runtime bundles are '@deepseek-ai/*'; everything else is community. */
    function kindOf(name) {
      if (!name) return 'internal'
      return String(name).indexOf('@deepseek-ai/') === 0 ? 'official' : 'community'
    }

    function kindOfSkill(skill) {
      const source = String((skill && (skill.provider || skill.source)) || '')
      if (!source) return 'community'
      return source.indexOf('@deepseek-ai/') === 0 ? 'official' : 'community'
    }

    // Source of a bundle group / skill, mapped to the surface class and the
    // badge text. Colour is never the only signal: the badge also says the
    // source in words.
    function cardClass(kind) {
      if (kind === 'official') return 'wg-card wg-card--official'
      if (kind === 'community') return 'wg-card wg-card--community'
      return 'wg-card wg-card--internal'
    }

    function srcClass(kind) {
      if (kind === 'official') return 'wg-src wg-src--official'
      if (kind === 'community') return 'wg-src wg-src--community'
      return 'wg-src wg-src--internal'
    }

    function srcLabel(kind) {
      if (kind === 'official') return tt('badge.official')
      if (kind === 'community') return tt('badge.community')
      return tt('badge.internal')
    }

    function groupPackages(entries) {
      const groups = new Map()
      for (const entry of entries) {
        const name = (entry && entry.name) || ''
        const pkg = (entry && entry.pkg) || pkgOf(name)
        const key = pkg || '(internal)'
        if (!groups.has(key)) {
          groups.set(key, {
            pkg: key,
            kind: (entry && entry.kind) || (pkg ? kindOf(name) : 'internal'),
            description: (entry && entry.description) || '',
            version: (entry && entry.version) || '',
            entries: [],
          })
        }
        const group = groups.get(key)
        if (!group.description && entry && entry.description) group.description = entry.description
        if (!group.version && entry && entry.version) group.version = entry.version
        group.entries.push(entry)
      }
      return Array.from(groups.values()).sort(function (a, b) {
        if (a.kind !== b.kind) return a.kind === 'community' ? -1 : 1
        return a.pkg < b.pkg ? -1 : a.pkg > b.pkg ? 1 : 0
      })
    }

    function normalizeText(value) {
      try { return String(value == null ? '' : value).trim().toLowerCase() } catch { return '' }
    }

    /** A plugin entry matches on id / name / package / description. */
    function entryMatches(entry, query) {
      const q = normalizeText(query)
      if (!q) return true
      if (!entry) return false
      return [entry.id, entry.name, entry.pkg, entry.description].some(function (field) {
        return normalizeText(field).indexOf(q) !== -1
      })
    }

    /**
     * A group matches as a whole when its own package name or description hits;
     * otherwise only the matching entries survive. Otherwise a search would leave
     * half-empty groups that look identical to a broken list.
     */
    function groupMatches(group, query) {
      const q = normalizeText(query)
      if (!q) return group
      const groupHit = [group.pkg, group.description].some(function (field) {
        return normalizeText(field).indexOf(q) !== -1
      })
      if (groupHit) return group
      const entries = (group.entries || []).filter(function (entry) { return entryMatches(entry, query) })
      if (entries.length === 0) return null
      return { ...group, entries: entries }
    }

    function skillMatches(skill, query) {
      const q = normalizeText(query)
      if (!q) return true
      if (!skill) return false
      return [skill.name, skill.description, skill.provider, skill.source, skill.whenToUse].some(function (field) {
        return normalizeText(field).indexOf(q) !== -1
      })
    }

    /**
     * A range input that does not fight React. `value` is pushed into the DOM
     * only when the saved value actually changes; while the reader drags, the
     * DOM keeps whatever the pointer produced. With `value={opacity}` and an
     * onChange that deliberately does not setState, any unrelated re-render —
     * the 10s poll, a notice timeout, one checkbox — wrote the old value back
     * into the input and the thumb jumped out from under the reader's finger.
     */
    function useRangeValue(saved) {
      const ref = useRef(null)
      const dragging = useRef(false)
      useEffect(function () {
        const node = ref.current
        if (!node || dragging.current) return
        const next = String(saved)
        if (node.value !== next) node.value = next
      }, [saved])
      return {
        ref: ref,
        grab: function () { dragging.current = true },
        drop: function () { dragging.current = false },
      }
    }

    function safeString(value) {
      try { return String(value) } catch { return '<unprintable>' }
    }

    function safeError(error) {
      // window.onerror's `event.error` is null for a number of native errors,
      // and unhandledrejection's `reason` is a plain string as often as an
      // Error. Reading .name/.message off a string yields undefined, which
      // safeString() prints as the literal "undefined" — the diag.log line
      // that tells us nothing about what broke.
      if (typeof error === 'string') return { name: 'Error', message: error, stack: '' }
      if (!error || typeof error !== 'object') return { name: 'Error', message: safeString(error), stack: '' }
      return {
        name: error.name ? safeString(error.name) : 'Error',
        message: error.message ? safeString(error.message) : safeString(error),
        stack: error.stack ? safeString(error.stack).slice(0, 2000) : '',
      }
    }

    async function send(relative, method, body) {
      const url = new URL(relative, document.baseURI).toString()
      const init = { method: method, headers: {} }
      if (body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(body)
      }
      const response = await fetch(url, init)
      let payload = {}
      try {
        payload = await response.json()
      } catch (error) {
        payload = {}
      }
      if (!response.ok || payload.ok === false) {
        throw new Error(payload.error || payload.message || 'HTTP ' + response.status)
      }
      return payload
    }

    /** Best-effort: diagnostics must never break rendering. */
    async function postDiag(payload) {
      try {
        const url = new URL(ROUTE + '/diag', document.baseURI).toString()
        await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      } catch { /* ignore */ }
    }

    /**
     * The session the shell is currently showing. uiWorkspace.selection is the
     * host's persisted "current session" store. ctx.get is defensive because a
     * host without that service must still render the rest of the panel.
     */
    function useCurrentSessionId(ctx, injectedSessionId) {
      const [sessionId, setSessionId] = useState(injectedSessionId)
      useEffect(function () {
        let alive = true
        function read() {
          let next = undefined
          try {
            const service = ctx.get('uiWorkspace')
            const selection = service && service.selection
            const snapshot = selection && typeof selection.getSnapshot === 'function'
              ? selection.getSnapshot()
              : undefined
            next = snapshot ? snapshot.sessionId : undefined
          } catch {
            next = undefined
          }
          if (alive) setSessionId(next === undefined ? null : next)
        }
        read()
        let unsubscribe = function () { }
        try {
          const service = ctx.get('uiWorkspace')
          const selection = service && service.selection
          if (selection && typeof selection.subscribe === 'function') {
            unsubscribe = selection.subscribe(read)
          }
        } catch { /* optional service */ }
        // subscribe() is the channel: the store announces every change. The
        // 1s poll this used to run meant one extra React state update per second
        // for the life of the panel on a host that already pushes.
        return function () {
          alive = false
          try { unsubscribe() } catch { /* ignore */ }
        }
      }, [ctx])
      return sessionId
    }

    /** Workspace rows from the host workspace feed, including sessionIds. */
    function useWorkspaceItems(ctx) {
      const [snapshot, setSnapshot] = useState(undefined)
      useEffect(function () {
        let alive = true
        function read() {
          let next
          try {
            const service = ctx.get('workspaces')
            const store = service && service.list
            next = store && typeof store.getSnapshot === 'function' ? store.getSnapshot() : undefined
          } catch {
            next = undefined
          }
          if (alive) setSnapshot(next)
        }
        read()
        let unsubscribe = function () { }
        try {
          const service = ctx.get('workspaces')
          const store = service && service.list
          if (store && typeof store.subscribe === 'function') unsubscribe = store.subscribe(read)
        } catch { /* optional service */ }
        return function () { alive = false; try { unsubscribe() } catch { /* ignore */ } }
      }, [ctx])
      return snapshot
    }

    function useSkills(workspaceId) {
      const [skills, setSkills] = useState(undefined)
      useEffect(function () {
        if (!workspaceId) {
          setSkills(null)
          return
        }
        let alive = true
        setSkills(undefined)
        send(ROUTE + '/skills?workspaceId=' + encodeURIComponent(workspaceId), 'GET')
          .then(function (payload) { if (alive) setSkills(payload.skills || []) })
          .catch(function () { if (alive) setSkills([]) })
        return function () { alive = false }
      }, [workspaceId])
      return skills
    }

    /**
     * The skill explorer is a separate plugin with a richer per-workspace skill
     * model (bundled / project / user / runtime sources, frontmatter toggles).
     * It exposes a loopback-only HTTP API, so the panel can talk to it directly
     * instead of duplicating its registry. Three states: `undefined` while the
     * request is in flight, `null` when the plugin is absent or refused the
     * request (caller falls back to the plain list), otherwise the payload.
     */
    function useSkillExplorer(explorerPath, nonce) {
      const [payload, setPayload] = useState(undefined)
      useEffect(function () {
        if (!explorerPath) { setPayload(null); return }
        let alive = true
        setPayload(undefined)
        fetch(new URL('api/dsh-skill-explorer/list?cwd=' + encodeURIComponent(explorerPath), document.baseURI).toString())
          .then(function (response) { return response.ok ? response.json() : null })
          .then(function (body) {
            if (!alive) return
            setPayload(body && Array.isArray(body.groups) ? body : null)
          })
          .catch(function () { if (alive) setPayload(null) })
        return function () { alive = false }
      }, [explorerPath, nonce])
      return payload
    }

    // ------------------------------------------------------------- plug-in list

    function isLocked(entry) {
      if (entry.group) return true
      if (entry.protected) return true
      if ((entry.blockers || []).length > 0) return true
      return false
    }

    function entryState(entry, off) {
      if (entry.group) return { key: 'state.group', locked: true }
      if (entry.protected) return { key: 'state.protected', locked: true }
      if ((entry.blockers || []).length > 0) {
        return { key: 'state.required', locked: true, count: entry.blockers.length }
      }
      if (off.indexOf(entry.id) !== -1) return { key: 'state.disabled', locked: false }
      // The host says which switch it is. Without the flag every disabled row
      // read "off (profile)", including rows this plugin had turned off.
      if (entry.profileOff) return { key: 'state.profileOff', locked: true }
      if (entry.disabled) return { key: 'state.disabled', locked: false }
      if (entry.loaded) return { key: 'state.loaded', locked: false }
      return { key: 'state.idle', locked: false }
    }

    // A protected entry can still sit in the disabled list (a stale value, or one
    // written straight through the API); gating refuses it, so report that instead
    // of a plain success the user cannot act on.
    function saveMessage(state, off) {
      const entries = (state && state.entries) || []
      const offIds = off || []
      // Both refusal reasons the host enforces: a protected entry, and an entry
      // whose service another loaded entry injects. Reporting a plain success
      // for either would tell the user a switch happened when it did not.
      const protectedHit = entries.some(function (entry) {
        return entry.protected && offIds.indexOf(entry.id) !== -1
      })
      if (protectedHit) return tt('hint.protected')
      const requiredHit = entries.some(function (entry) {
        return !entry.protected && (entry.blockers || []).length > 0 && offIds.indexOf(entry.id) !== -1
      })
      if (requiredHit) return tt('hint.required')
      return tt('notice.saved')
    }

    function StatePill(props) {
      const state = props.state
      const label = state.count > 1 ? tt(state.key) + ' x' + state.count : tt(state.key)
      return h('span', { className: state.key === 'state.loaded' ? 'wg-pill wg-pill--on' : 'wg-pill', style: state.key === 'state.loaded' ? S.pillOn : S.pill }, label)
    }

    function PluginCard(props) {
      const group = props.group
      const off = props.off || []
      const onSetDisabled = props.onSetDisabled
      const collapsed = props.collapsed
      const onToggleCollapsed = props.onToggleCollapsed
      const entries = group.entries || []
      const switchable = entries.filter(function (entry) { return !isLocked(entry) })
      const offCount = switchable.filter(function (entry) { return off.indexOf(entry.id) !== -1 }).length
      const allOn = switchable.length === 0 || offCount === 0
      const title = group.pkg || '(internal)'
      // 只有一个条目的包：标题行就是那个条目本身。原来这里把同一个包名写两遍
      // （标题一次、条目行一次）、勾选框也出现两次，用户看到的是「两个控件 +
      // 两行同名文字」。合并成一行，状态 pill 直接挂在 meta 上。
      const single = entries.length === 1 ? entries[0] : null
      const singleState = single ? entryState(single, off) : null
      const isOpen = !single && !collapsed
      return h('div', { className: cardClass(group.kind) + ' wg-card--plugin' + (single ? '' : ' wg-card--group') + (isOpen ? ' wg-card--open' : ''), style: S.card, 'data-badge': tt('badge.group') },
        h('div', { className: 'wg-card-head', style: { ...S.cardHead, alignItems: 'flex-start' } },
          h('input', {
            type: 'checkbox',
            checked: allOn,
            disabled: switchable.length === 0,
            title: allOn ? tt('action.all.off') : tt('action.all.on'),
            onChange: function () {
              const next = off.slice()
              for (const entry of switchable) {
                const index = next.indexOf(entry.id)
                if (allOn) {
                  if (index === -1) next.push(entry.id)
                } else if (index !== -1) {
                  next.splice(index, 1)
                }
              }
              onSetDisabled(next)
            },
          }),
          h('div', { className: 'wg-grow', style: { ...S.grow, minWidth: 0 } },
            h('div', { className: 'wg-card-title', title: title }, title),
            group.description ? h('div', { className: 'wg-card-desc', title: group.description }, group.description) : null,
            h('div', { className: 'wg-card-meta', style: S.cardMeta },
              h('span', { className: srcClass(group.kind) }, srcLabel(group.kind)),
              h('span', { className: 'wg-tag' }, tt('kind.plugin')),
              group.version ? h('span', { className: 'wg-pill', style: { fontFamily: C.mono } }, group.version) : null,
              single ? h(StatePill, { state: singleState }) : h('span', { className: 'wg-pill' }, entries.length + ' ' + tt('state.entries')),
              !single && offCount > 0 ? h('span', { className: 'wg-pill wg-pill--on' }, offCount + ' ' + tt('state.disabled')) : null)),
          single
            ? null
            : h('button', {
              className: 'wg-btn',
              style: S.btn,
              title: collapsed ? '+' : '-',
              onClick: function () { onToggleCollapsed(group.pkg) },
            }, h('span', { className: 'wg-chevron' }, collapsed ? '+' : '-'))),
        collapsed || single
          ? null
          : h('div', { style: { marginTop: 6 } }, entries.map(function (entry) {
            const state = entryState(entry, off)
            return h('div', { key: entry.id, className: 'wg-entry', style: S.entryRow },
              h('input', {
                type: 'checkbox',
                checked: off.indexOf(entry.id) === -1,
                disabled: state.locked,
                onChange: function () {
                  const next = off.slice()
                  const index = next.indexOf(entry.id)
                  if (index === -1) next.push(entry.id)
                  else next.splice(index, 1)
                  onSetDisabled(next)
                },
              }),
              h('span', { className: 'wg-entry-name', style: { ...S.entryName, ...S.mono, fontSize: 11 } }, entry.name || entry.id),
              h(StatePill, { state: state }))
          })),
        entries.some(function (entry) { return entry.protected })
          ? h('div', { className: 'wg-hint' }, tt('hint.protected'))
          : entries.some(function (entry) { return !entry.protected && (entry.blockers || []).length > 0 })
            ? h('div', { className: 'wg-hint' }, tt('hint.required'))
            : null)
    }

    // 瀑布流分栏（2026-12-19 第五轮）。用户 m03284：固定高度在 chip 浮层里多出空白，
    // 组卡展开又靠 grid-column:1/-1 独占整行 —— 「这种设计风格还是过于暴力」。
    // 这里按容器实际宽度算列数（268px 一列，8px 间隔），把卡片按「行优先」轮转
    // 分到各列：每列是一个独立的纵向 flex，卡片高度随内容、展开只把本列往下推，
    // 不再把同排的邻居拉到同高。窄的 chip 浮层自然只有一列。
    function useColumnCount(ref, minColumn, gap) {
      const [count, setCount] = useState(1)
      useEffect(function () {
        const node = ref.current
        if (!node) return
        function measure() {
          const width = node.clientWidth || 0
          if (width <= 0) return
          const next = Math.max(1, Math.floor((width + gap) / (minColumn + gap)))
          setCount(function (prev) { return prev === next ? prev : next })
        }
        measure()
        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(measure)
        observer.observe(node)
        return function () { observer.disconnect() }
      }, [minColumn, gap])
      return count
    }

    function PluginCards(props) {
      const groups = props.groups || []
      const query = props.query || ''
      const boxRef = useRef(null)
      const columnCount = useColumnCount(boxRef, 268, 8)
      // 空态也保留 .wg-grid 容器：ref 一直在，ResizeObserver 不会因搜索结果清空而丢。
      if (groups.length === 0) {
        return h('div', { ref: boxRef, className: 'wg-grid' }, h('div', { className: 'wg-hint' }, normalizeText(query) ? tt('search.noResults') : tt('empty.filter')))
      }
      // 轮转分列：第 i 张去第 i % 列，阅读顺序仍是先横后竖（和原来的网格一致）。
      // 展开 / 收起不改变任何卡片的列归属，只让所在列自然变长。
      const columns = []
      for (let c = 0; c < columnCount; c += 1) columns.push([])
      groups.forEach(function (group, index) { columns[index % columnCount].push(group) })
      return h('div', { ref: boxRef, className: 'wg-grid' },
        columns.map(function (column, columnIndex) {
          return h('div', { key: 'wg-col-' + columnIndex, className: 'wg-col' },
            column.map(function (group) {
              return h(PluginCard, {
                key: group.pkg,
                group: group,
                off: props.off,
                collapsed: props.collapsed.indexOf(group.pkg) !== -1,
                onToggleCollapsed: props.onToggleCollapsed,
                onSetDisabled: props.onSetDisabled,
              })
            }))
        }))
    }

    function SkillsCard(props) {
      const skills = props.skills
      const query = props.query || ''
      if (skills === null || skills === undefined) return h('div', { className: 'wg-hint' }, tt('checking'))
      const matched = normalizeText(query) ? skills.filter(function (skill) { return skillMatches(skill, query) }) : skills
      if (matched.length === 0) {
        return h('div', { className: 'wg-hint' }, normalizeText(query) ? tt('search.noResults') : tt('empty.skills'))
      }
      const official = matched.filter(function (skill) { return kindOfSkill(skill) === 'official' })
      const community = matched.filter(function (skill) { return kindOfSkill(skill) !== 'official' })
      // 卡片 + 行布局，与插件列表、资源管理器技能一致：描述换行显示在名字下面。
      // 不用四列表格 —— 弹窗只有 360px 宽，表格会把描述挤进最右侧一栏。
      const renderRow = function (skill) {
        const kind = kindOfSkill(skill)
        const source = skill.provider || skill.source || ''
        return h('div', { key: skill.name + ':' + source, className: 'wg-entry', style: { ...S.entryRow, alignItems: 'flex-start' } },
          h('div', { className: 'wg-grow', style: { ...S.grow, minWidth: 0 } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' } },
              h('span', { style: { fontWeight: 500, fontSize: 12 } }, skill.name),
              // 2026-12-18：来源 pill 以前是 white-space:nowrap 且没有宽度上限，
              // 长包名（@anysearch/anysearch-dsh）会把 360px 的浮层顶出横向滚动。
              // 现在限宽 + 省略号，完整名字放 title 里。
              source ? h('span', { className: 'wg-pill wg-pill--src', style: { ...S.pill, ...S.mono }, title: source }, source) : null,
              h('span', { className: srcClass(kind), style: { marginLeft: 2 } }, srcLabel(kind))),
            skill.description ? h('div', { className: 'wg-card-desc', style: { ...S.skillDesc, padding: 0 }, title: skill.description }, skill.description) : null))
      }
      const renderGroup = function (kind, rows) {
        if (rows.length === 0) return null
        return h('div', { key: kind, className: cardClass(kind), style: S.card },
          h('div', { className: 'wg-card-head', style: S.cardHead },
            h('span', { className: 'wg-card-title', style: { ...S.cardTitle, fontSize: 12 } }, srcLabel(kind)),
            h('span', { className: 'wg-pill', style: { fontSize: 10 } }, String(rows.length))),
          h('div', { style: { marginTop: 4 } }, rows.map(renderRow)))
      }
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
        renderGroup('community', community),
        renderGroup('official', official))
    }

    /**
     * Rich per-workspace skill list backed by the skill explorer plugin's API.
     * The card owns its fetch so the tab body can stay mounted while hidden and
     * still report a fresh count.
     */
    function ExplorerSkillsCard(props) {
      const explorerPath = props.path
      const [reloadKey, setReloadKey] = useState(0)
      const payload = useSkillExplorer(explorerPath, reloadKey)
      const [collapsed, setCollapsed] = useState({})
      const [busy, setBusy] = useState('')
      const [notice, setNotice] = useState('')
      const [error, setError] = useState('')

      const groups = (payload && Array.isArray(payload.groups)) ? payload.groups : []
      const query = props.query || ''
      const total = groups.reduce(function (sum, group) {
        return sum + (Array.isArray(group.skills) ? group.skills.length : 0)
      }, 0)
      // 计数保持未过滤（搜索时数字不跳动）；列表按查询过滤，整组无命中就整组消失。
      const visibleGroups = normalizeText(query)
        ? groups.map(function (group) {
          const skills = (Array.isArray(group.skills) ? group.skills : []).filter(function (skill) { return skillMatches(skill, query) })
          return skills.length ? { ...group, skills: skills } : null
        }).filter(function (group) { return group !== null })
        : groups

      useEffect(function () {
        if (props.onCount) props.onCount(payload === null ? null : total)
      }, [total, payload])

      if (payload === null) return h(SkillsCard, { skills: props.fallback, query: props.query })
      if (payload === undefined) return h('div', { className: 'wg-hint' }, tt('explorer.loading'))
      if (!visibleGroups.length) return h('div', { className: 'wg-hint' }, normalizeText(query) ? tt('search.noResults') : tt('explorer.empty'))

      const hasPath = function (skill) { return typeof skill.path === 'string' && skill.path.length > 0 }
      const isEnabled = function (skill) {
        return skill.modelInvocable !== false && skill.userInvocable !== false
      }
      const toggle = function (skill, enabled) {
        const providerOnly = !hasPath(skill) && skill.fileState === 'provider-file'
        setBusy(skill.name)
        setError('')
        setNotice('')
        send(
          providerOnly ? 'api/dsh-skill-explorer/set-provider-enabled' : 'api/dsh-skill-explorer/set-enabled',
          'POST',
          providerOnly
            ? { name: skill.name, provider: skill.provider, enabled: enabled }
            : { name: skill.name, path: skill.path, enabled: enabled }
        ).then(function () {
          setNotice(skill.name + (enabled ? ' ' + tt('explorer.enabled') : ' ' + tt('explorer.disabled')))
          setReloadKey(function (value) { return value + 1 })
        }).catch(function (err) {
          setError(describeError(err, tt))
        }).finally(function () { setBusy('') })
      }

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
        notice ? h('div', { className: 'wg-hint', style: { ...S.hint, color: C.success } }, notice) : null,
        error ? h('div', { className: 'wg-hint', style: { ...S.hint, color: C.danger } }, error) : null,
        visibleGroups.map(function (group) {
          const key = group.key || group.title || 'group'
          const skills = Array.isArray(group.skills) ? group.skills : []
          const isCollapsed = !!collapsed[key]
          return h('div', { key: key, className: cardClass(group.kind), style: S.card },
            h('div', {
              className: 'wg-card-head',
              style: { ...S.cardHead, cursor: 'pointer' },
              onClick: function () {
                setCollapsed(function (prev) {
                  const next = {}
                  for (const name in prev) next[name] = prev[name]
                  next[key] = !prev[key]
                  return next
                })
              },
            },
              h('span', { className: 'wg-chevron' }, isCollapsed ? '+' : '-'),
              h('span', { className: 'wg-card-title', style: { ...S.cardTitle, fontSize: 12 } }, group.title || key),
              h('span', { className: 'wg-pill', style: { fontSize: 10 } }, String(skills.length)),
              h('span', { className: 'wg-grow', style: S.grow }),
              h('span', { className: srcClass(group.kind), style: { marginLeft: 4 } }, srcLabel(group.kind)),
              group.hint
                ? h('span', { className: 'wg-hint', style: { ...S.hint, fontSize: 10, flexShrink: 0, maxWidth: '42%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, group.hint)
                : null),
            isCollapsed
              ? null
              : h('div', { style: { marginTop: 4 } }, skills.map(function (skill) {
                const enabled = isEnabled(skill)
                const togglable = hasPath(skill) || skill.fileState === 'provider-file'
                return h('div', { key: skill.name + ':' + (skill.provider || skill.source || ''), className: 'wg-entry', style: { ...S.entryRow, alignItems: 'flex-start' } },
                  h('div', { className: 'wg-grow', style: { ...S.grow, minWidth: 0 } },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' } },
                      h('span', { style: { fontWeight: 500, fontSize: 12 } }, skill.name),
                      skill.fileState ? h('span', { className: 'wg-pill', style: { fontSize: 10 } }, tt('explorer.state.' + skill.fileState)) : null,
                      skill.provider ? h('span', { className: 'wg-pill', style: { fontSize: 10 } }, skill.provider) : null,
                      h('span', { className: srcClass(kindOfSkill(skill)), style: { marginLeft: 2 } }, srcLabel(kindOfSkill(skill)))),
                    skill.description ? h('div', { className: 'wg-card-desc', style: { ...S.skillDesc, marginTop: 2 }, title: skill.description }, skill.description) : null,
                    skill.whenToUse ? h('div', { className: 'wg-hint', style: { ...S.hint, fontSize: 10, marginTop: 1 } }, tt('explorer.when') + ': ' + skill.whenToUse) : null),
                  togglable
                    ? h('button', {
                      role: 'switch',
                      'aria-checked': enabled ? 'true' : 'false',
                      disabled: busy === skill.name,
                      title: enabled ? tt('explorer.on') : tt('explorer.off'),
                      onClick: function () { if (!busy) toggle(skill, !enabled) },
                      className: 'wg-switch' + (enabled ? ' wg-switch--on' : ''),
                      style: { cursor: busy === skill.name ? 'default' : 'pointer' },
                    }, h('span', { className: 'wg-switch__thumb' }))
                    : h('span', { className: 'wg-pill', style: { fontSize: 10, flexShrink: 0 } }, tt('explorer.locked')))
              })))
        }))
    }

    /**
     * The tabbed body shared by the sidebar panel and the header popover.
     * Tab and filter state is local to the surface, so opening the popover does
     * not disturb the sidebar panel and vice versa.
     */
    function GateBody(props) {
      const state = props.state
      // chip 浮层传 compact: true —— 轻量操作台只保留「门控操作 + 搜索/筛选 + 卡片列表」。
      const compact = Boolean(props.compact)
      const off = props.off || []
      const skills = props.skills
      const [explorerCount, setExplorerCount] = useState(null)
      const [tab, setTab] = useState('plugins')
      const [filter, setFilter] = useState('community')
      const [query, setQuery] = useState('')
      // Official runtime bundles start collapsed: they are the host's own
      // machinery, and the community plugins are what the user came to see.
      const [collapsed, setCollapsed] = useState(function () {
        const entries = (props.state && Array.isArray(props.state.entries)) ? props.state.entries : []
        return groupPackages(entries)
          .filter(function (group) { return group.kind === 'official' })
          .map(function (group) { return group.pkg })
      })
      const diag = useSlotDiag(!compact)

      const entries = (state && Array.isArray(state.entries)) ? state.entries : []
      const groups = useMemo(function () { return groupPackages(entries) }, [entries])
      const visible = useMemo(function () {
        const byKind = filter === 'all' ? groups : groups.filter(function (group) { return group.kind === filter })
        if (!normalizeText(query)) return byKind
        return byKind.map(function (group) { return groupMatches(group, query) }).filter(Boolean)
      }, [groups, filter, query])

      const officialCount = useMemo(function () {
        return groups.filter(function (group) { return group.kind === 'official' }).length
      }, [groups])
      const communityCount = groups.length - officialCount

      const onToggleCollapsed = function (pkg) {
        setCollapsed(function (prev) {
          return prev.indexOf(pkg) === -1 ? prev.concat([pkg]) : prev.filter(function (item) { return item !== pkg })
        })
      }

      // When the skill explorer answers, its count is authoritative (it sees
      // bundled / user / runtime sources the plain host route does not);
      // otherwise fall back to the host's own list.
      const skillCount = explorerCount !== null
        ? explorerCount
        : (skills === null || skills === undefined ? null : skills.length)

      // 三行灰字过去字重颜色几乎一样，读起来像同一段话说了三遍。现在合成
      // 一行、用「·」分隔，只留一条说明带。
      const hintParts = [tt('hint.filter')]
      if (tab === 'plugins') {
        hintParts.push(entries.some(function (entry) { return entry.profileOff }) ? tt('hint.restart.profile') : tt('hint.live'))
      } else {
        hintParts.push(tt('hint.skills.explorer'))
      }

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 'var(--wg-space-4, 8px)', minHeight: 0, flex: 1 } },
        compact ? null : h(DiagBlock, { info: diag }),
        h('div', { className: 'wg-toolbar', style: S.actions },
          h('div', { className: 'wg-seg', style: S.seg },
            h('button', { className: 'wg-seg-btn' + (tab === 'plugins' ? ' wg-seg-btn--on' : ''), style: tab === 'plugins' ? S.segBtnOn : S.segBtn, onClick: function () { setTab('plugins') } },
              tt('tab.plugins') + (groups.length ? ' ' + groups.length : '')),
            h('button', { className: 'wg-seg-btn' + (tab === 'skills' ? ' wg-seg-btn--on' : ''), style: tab === 'skills' ? S.segBtnOn : S.segBtn, onClick: function () { setTab('skills') } },
              tt('tab.skills') + (skillCount === null ? '' : ' ' + skillCount))),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 'var(--wg-space-3, 6px)', flex: '1 1 150px', minWidth: 0 } },
            h('input', {
              type: 'search',
              className: 'wg-search',
              style: S.search,
              value: query,
              placeholder: tt('search.placeholder'),
              'aria-label': tt('search.placeholder'),
              onChange: function (event) { setQuery(event.target.value) },
            }),
            normalizeText(query)
              ? h('button', { className: 'wg-btn', style: S.btn, onClick: function () { setQuery('') } }, tt('search.clear'))
              : null),
          h('span', { style: S.grow }),
          tab === 'plugins'
            ? h('div', { className: 'wg-seg', style: S.seg },
              h('button', { className: 'wg-seg-btn' + (filter === 'all' ? ' wg-seg-btn--on' : ''), style: filter === 'all' ? S.segBtnOn : S.segBtn, onClick: function () { setFilter('all') } }, tt('filter.all')),
              h('button', { className: 'wg-seg-btn' + (filter === 'community' ? ' wg-seg-btn--on' : ''), style: filter === 'community' ? S.segBtnOn : S.segBtn, onClick: function () { setFilter('community') } }, tt('filter.community') + ' ' + communityCount),
              h('button', { className: 'wg-seg-btn' + (filter === 'official' ? ' wg-seg-btn--on' : ''), style: filter === 'official' ? S.segBtnOn : S.segBtn, onClick: function () { setFilter('official') } }, tt('filter.official') + ' ' + officialCount))
            : null),
        compact ? null : h('div', { className: 'wg-hint wg-hint--row', style: { ...S.hint, flexShrink: 0 } },
          hintParts.map(function (part) { return h('span', { key: part }, part) })),
        h('div', { style: S.scroll },
          // Both bodies stay mounted: the hidden one keeps its data warm so the
          // tab badge and the explorer's toggles are current the moment the
          // user switches tabs.
          h('div', { style: { display: tab === 'plugins' ? 'block' : 'none' } },
            h(PluginCards, {
              groups: visible,
              query: query,
              off: off,
              collapsed: collapsed,
              onToggleCollapsed: onToggleCollapsed,
              onSetDisabled: props.onSetDisabled,
            })),
          h('div', { style: { display: tab === 'skills' ? 'block' : 'none' } },
            props.explorerPath
              ? h(ExplorerSkillsCard, {
                path: props.explorerPath,
                fallback: skills,
                query: query,
                onCount: setExplorerCount,
              })
              : h('div', { className: 'wg-card', style: S.card }, h(SkillsCard, { skills: skills, query: query })))))
    }

    // ------------------------------------------------------------- diagnostics

    /**
     * The sidebar panel used to open blank. Two candidates: the 'main' entry was
     * never registered, or it registered and was then abdicated after a render
     * crash. This boundary plus the host's diag seam tells them apart.
     */
    const PANEL_SLOT_KEY = 'main'

    /**
     * 自检的入口。插件坏掉的几种方式都是静默的：策略里有一条 loader 已经不认识
     * 的 id、某条开关记在 applied 里但 loader 说它是开的、cordis.patch.yml 关掉
     * 的插件面板还在给开关 —— 都不会抛错、不会写日志，读者看到的只是「面板和
     * 实际状态对不上」。这里把三份真相（状态文件 / applied / loader）比一遍，
     * 并把不一致写成句子。
     *
     * 按需拉取：这块默认收起，展开才请求一次，不参与 10s 轮询。
     */
    function DiagBlock(props) {
      const info = props.info
      const [open, setOpen] = useState(false)
      const [report, setReport] = useState(undefined)
      const asked = useRef(false)
      useEffect(function () {
        if (!open || asked.current) return
        asked.current = true
        let alive = true
        send(ROUTE + '/doctor', 'GET')
          .then(function (payload) { if (alive) setReport(payload) })
          .catch(function () {
            if (!alive) return
            setReport({ ok: false, issues: [{ level: 'error', id: '', message: 'doctor request failed' }] })
          })
        return function () { alive = false }
      }, [open])

      const lines = []
      if (info) {
        lines.push(tt('diag.main') + ': ' + (info.rawCount === undefined ? '?' : info.rawCount) +
          (info.liveCount === undefined ? '' : ' / ' + tt('diag.live') + ': ' + info.liveCount))
        if (info.keys && info.keys.length) lines.push('  ' + info.keys.join(', '))
        lines.push(tt('diag.crash') + ': ' + (info.crash ? (info.crash.name + ': ' + info.crash.message) : tt('diag.none')))
      }
      if (report) {
        if (lines.length) lines.push('')
        lines.push(tt('diag.doctor') + ' — ' + tt('diag.doctor.armed') + ': ' + (report.armed || '-') +
          ' / ' + tt('diag.doctor.policy') + ': ' + report.policy +
          ' / ' + tt('diag.doctor.applied') + ': ' + report.applied +
          ' / ' + tt('diag.doctor.entries') + ': ' + report.entries)
        if (!report.issues || !report.issues.length) lines.push(tt('diag.doctor.ok'))
        for (const issue of report.issues || []) {
          lines.push((issue.level === 'error' ? '\u2717 ' : '! ') + issue.message + (issue.id ? '  [' + issue.id + ']' : ''))
        }
      }
      if (!lines.length) return null
      const count = (report && report.issues) ? report.issues.length : 0
      return h('details', { className: 'wg-diag', style: S.diag, open: open, onToggle: function (event) { setOpen(event.currentTarget.open) } },
        h('summary', { style: { fontSize: 11, color: C.fgMuted, cursor: 'pointer' } },
          tt('diag.title') + (count ? ' (' + count + ')' : '')),
        h('div', { className: 'wg-diag-body', style: S.diagBody }, lines.join('\n')))
    }

    // ---------------------------------------------------------------- surfaces

    /**
     * Reads the shell's own view of the 'main' slot. When the sidebar panel comes
     * up blank the chip popover still renders, so this block is the one place
     * that can say whether the entry was abdicated after a render crash.
     */
    // enabled=false（chip 浮层）时完全不读 slot 表、也不上报 slot-diag。
    function useSlotDiag(enabled) {
      const [info, setInfo] = useState(null)
      useEffect(function () {
        if (enabled === false) return
        let alive = true
        Promise.resolve().then(function () {
          if (!alive) return
          let settled
          try {
            const slots = window.__workspaceIsolateSlots
            const raw = slots && typeof slots.entries === 'function' ? slots.entries(PANEL_SLOT_KEY) : []
            const live = slots && typeof slots.entriesOfSlot === 'function' ? slots.entriesOfSlot(PANEL_SLOT_KEY) : []
            settled = {
              rawCount: Array.isArray(raw) ? raw.length : undefined,
              liveCount: Array.isArray(live) ? live.length : undefined,
              keys: (Array.isArray(raw) ? raw : []).map(function (entry) {
                return (entry && entry.options && entry.options.key) || '?'
              }),
              liveKeys: (Array.isArray(live) ? live : []).map(function (entry) {
                return (entry && entry.options && entry.options.key) || '?'
              }),
              crash: window.__workspaceIsolateCrash || null,
            }
          } catch (error) {
            settled = { rawCount: undefined, liveCount: undefined, keys: [], liveKeys: [], crash: safeError(error) }
          }
          setInfo(settled)
          // The sidebar panel renders nothing at all when its entry is gone, so
          // the chip popover is the only surface that can still report this.
          postDiag({ kind: 'slot-diag', diag: settled })
        })
        return function () { alive = false }
      }, [enabled])
      return info
    }

    /**
     * The shell abdicates a 'main' entry as soon as its render throws, which
     * leaves a completely empty panel. Catching it here keeps the surface
     * visible, shows the real error, and reports it to the host diag log.
     */
    class PanelBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      componentDidCatch(error) {
        const crash = safeError(error) || { name: 'Error', message: 'unknown' }
        crash.at = new Date().toISOString()
        try { window.__workspaceIsolateCrash = crash } catch { /* ignore */ }
        postDiag({ kind: 'panel-crash', crash: crash })
      }
      render() {
        const error = this.state && this.state.error
        if (error) {
          return h('div', { className: 'wg-panel', style: S.root },
            h('div', { style: S.header }, h(PanelIcon, { size: 18 }), h('span', { className: 'wg-title', style: S.title }, tt('title'))),
            h('div', { style: { ...S.banner, ...S.error } },
              tt('diag.panelCrash') + ': ' + (error.message || String(error))),
            h(DiagBlock, { info: { rawCount: undefined, liveCount: undefined, keys: [], crash: safeError(error) } }))
        }
        return this.props.children
      }
    }

    function PanelRoot(props) {
      return h(PanelBoundary, null, h(Panel, { ctx: props && props.ctx }))
    }

    function Panel(props) {
      const ctx = props && props.ctx
      const [state, setState] = useState(null)
      const [selected, setSelected] = useState('')
      const [disabled, setDisabled] = useState([])
      const [skills, setSkills] = useState(null)
      const [notice, setNotice] = useState('')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(false)
      const [opacity, setOpacity] = useState(initialSurfaceOpacity)

      const load = useCallback(async function () {
        try {
          const payload = await send(ROUTE + '/state', 'GET')
          setState(payload)
          if (payload && typeof payload.surfaceOpacity === 'number') {
            setOpacity(payload.surfaceOpacity)
            applySurfaceOpacity(payload.surfaceOpacity)
          }
          setSelected(function (prev) {
            const workspaces = (payload && Array.isArray(payload.workspaces)) ? payload.workspaces : []
            if (prev && workspaces.some(function (row) { return row.workspaceId === prev })) return prev
            // The panel is opened from a workspace, so start on that one; only
            // fall back to the gated workspace and then to the first row.
            return currentWorkspaceId || (payload && payload.activeWorkspaceId) || (workspaces[0] && workspaces[0].workspaceId) || ''
          })
          setError('')
        } catch (err) {
          setError(describeError(err, tt))
        }
      }, [])

      useEffect(function () { load() }, [load])
      useEffect(function () { applySurfaceOpacity(opacity) }, [opacity])
      // 拖杆：onChange 只写 CSS 变量与标签文本（不 setState），松手/回车/失焦才落盘。
      const opacityRef = useRef(opacity)
      useEffect(function () { opacityRef.current = opacity }, [opacity])
      const onOpacityInput = function (event) {
        opacityRef.current = paintOpacity(event.target.value)
      }
      const commitOpacity = useCallback(function () {
        const next = opacityRef.current
        setOpacity(next)
        send(ROUTE + '/appearance', 'PUT', { surfaceOpacity: next })
          .catch(function (err) { setError(describeError(err, tt)) })
      }, [tt])

      // 滑杆的 DOM 值由 ref 持有：拖动期间 React 不回写（见 useRangeValue）。
      const range = useRangeValue(opacity)

      // The workspace the shell is showing right now. uiWorkspace.selection is
      // the host's persisted current-session store and workspaces.list maps
      // sessions to workspaces; both are optional, so an absent service leaves
      // currentWorkspaceId empty and the load() fallback above still applies.
      const sessionId = useCurrentSessionId(ctx, undefined)
      const workspaceItems = useWorkspaceItems(ctx)
      const currentWorkspaceId = useMemo(function () {
        if (!sessionId) return ''
        const items = (workspaceItems && Array.isArray(workspaceItems.items)) ? workspaceItems.items : []
        for (let i = 0; i < items.length; i += 1) {
          const row = items[i]
          if (row && Array.isArray(row.sessionIds) && row.sessionIds.indexOf(sessionId) !== -1) {
            return row.workspaceId || ''
          }
        }
        return ''
      }, [sessionId, workspaceItems])

      // Set once the reader picks a row by hand; after that the panel stays on
      // their choice even if the shell moves to another workspace.
      const userPicked = useRef(false)
      useEffect(function () {
        if (userPicked.current || !currentWorkspaceId) return
        setSelected(currentWorkspaceId)
      }, [currentWorkspaceId])

      const selectedRow = useMemo(function () {
        const rows = (state && Array.isArray(state.workspaces)) ? state.workspaces : []
        return rows.find(function (item) { return item.workspaceId === selected }) || null
      }, [state, selected])
      const selectedPath = selectedRow && typeof selectedRow.path === 'string' ? selectedRow.path : ''

      useEffect(function () {
        if (!selected) {
          setDisabled([])
          setSkills(null)
          return
        }
        const row = state && Array.isArray(state.workspaces)
          ? state.workspaces.find(function (item) { return item.workspaceId === selected })
          : null
        setDisabled(row && Array.isArray(row.disabled) ? row.disabled.slice() : [])
        setSkills(undefined)
        // 慢响应会覆盖新工作区：从 A 快速切到 B，A 的响应后到，setSkills(A)
        // 把 B 的技能列表顶掉，而面板显示的是 B 的路径。useSkills 与 HeaderChip
        // 的 effect 都有 alive 守卫，这里漏了。
        let alive = true
        send(ROUTE + '/skills?workspaceId=' + encodeURIComponent(selected), 'GET')
          .then(function (payload) {
            if (!alive) return
            if (payload && payload.workspaceId && payload.workspaceId !== selected) return
            setSkills(payload.skills || [])
          })
          .catch(function () { if (alive) setSkills([]) })
        return function () { alive = false }
      }, [selected, state])

      useEffect(function () {
        if (!notice) return
        const timer = setTimeout(function () { setNotice('') }, 4000)
        return function () { clearTimeout(timer) }
      }, [notice])

      if (!state) {
        return h('div', { className: 'wg-panel', style: S.root },
          h('div', { style: S.header }, h(PanelIcon, { size: 18 }), h('span', { className: 'wg-title', style: S.title }, tt('title'))),
          error ? h('div', { className: 'wg-banner wg-banner--error', style: { ...S.banner, ...S.error } }, String(error)) : h('div', { className: 'wg-hint' }, tt('checking')))
      }

      const workspaces = Array.isArray(state.workspaces) ? state.workspaces : []
      const activeWorkspace = workspaces.find(function (row) { return row.workspaceId === state.activeWorkspaceId })
      const run = async function (task, message) {
        setBusy(true)
        setError('')
        try {
          const payload = await task()
          if (payload && payload.deferred === 'agent-active') {
            setError(tt('error.agentActive'))
          } else if (message) {
            setNotice(message)
          }
          await load()
          return payload
        } catch (err) {
          setError(describeError(err, tt))
        } finally {
          setBusy(false)
        }
      }



      // 外观卡片里的实时预览：chip 直接压在示例正文上（和对话头部同一场景），
      // 下面两行分别取当前真实 loader 里的第一个官方 / 社区插件组，让滑杆的效果
      // 在「chip + 卡片」两类表面上同时可见。纯计算，不是 hook。
      const previewGroups = groupPackages(Array.isArray(state.entries) ? state.entries : [])
      const previewOfficial = previewGroups.filter(function (group) { return group.kind === 'official' })[0]
      const previewCommunity = previewGroups.filter(function (group) { return group.kind === 'community' })[0]
      const previewWorkspace = (workspaces[0] && (workspaces[0].title || workspaces[0].workspaceId)) || tt('title')

      return h('div', { className: 'wg-panel', style: S.root },
        // 分区卡 1：标题区（图标 + 标题 + 刷新 + 说明）。
        h('div', { className: 'wg-sec wg-hero' },
          h('div', { style: S.header },
            h(PanelIcon, { size: 18 }),
            h('span', { className: 'wg-title', style: S.title }, tt('title')),
            state && state.pluginVersion ? h('span', { className: 'wg-ver', title: tt('title') + ' v' + state.pluginVersion }, 'v' + state.pluginVersion) : null,
            h('span', { style: S.grow }),
            h('button', { style: S.btn, onClick: function () { load() } }, tt('action.refresh'))),
          h('div', { className: 'wg-subtitle', style: S.subtitle }, tt('subtitle'))),
        error ? h('div', { className: 'wg-banner wg-banner--error', style: { ...S.banner, ...S.error } }, String(error)) : null,
        notice ? h('div', { className: 'wg-banner wg-banner--ok', style: { ...S.banner, ...S.notice } }, String(notice)) : null,
        h('div', { style: S.scroll },
          // 分区卡 2：工作区 —— 外框由 .wg-sec 提供，左侧色条显示门控状态（绿=门控中 /
          // 灰=未门控），顶部一行小标题 + 状态药丸，下面是下拉、「保存并应用」等操作和说明。
          h('div', { className: 'wg-sec wg-wscard', style: { '--wg-ws-accent': (selectedRow && selectedRow.armed) ? '#16a34a' : 'var(--wg-line-strong)' } },
            h('div', { className: 'wg-sec-head' },
              h('span', { className: 'wg-sec-title' }, tt('workspace')),
              h('span', { style: S.grow }),
              selectedRow
                ? h('span', { className: selectedRow.armed ? 'wg-pill wg-pill--on' : 'wg-pill', style: { flexShrink: 0 } },
                  selectedRow.armed ? tt('armed') : tt('unarmed'))
                : null),
            workspaces.length === 0
              ? h('div', { className: 'wg-hint' }, tt('empty.workspaces'))
              : h('div', { className: 'wg-wsbar' },
                h('select', {
                  className: 'wg-wssel',
                  'aria-label': tt('workspace'),
                  value: selected,
                  onChange: function (event) { userPicked.current = true; setSelected(event.target.value) },
                },
                  workspaces.map(function (row) {
                    return h('option', { key: row.workspaceId, value: row.workspaceId },
                      (row.title || row.workspaceId) + (row.armed ? ' · ' + tt('armed') : ''))
                  }))),
            selectedPath ? h('div', { className: 'wg-mono', style: { marginTop: 3 } }, selectedPath) : null,
            h('div', { className: 'wg-ops' },
              h('div', { style: S.actions },
                h('button', {
                  className: 'wg-btn wg-btn--primary', style: S.btnPrimary, disabled: busy, onClick: function () {
                    run(function () {
                      return send(ROUTE + '/disabled', 'PUT', { workspaceId: selected, ids: disabled })
                        .then(function () {
                          const row = state.workspaces.find(function (item) { return item.workspaceId === selected })
                          if (!row || !row.armed) return send(ROUTE + '/arm', 'POST', { workspaceId: selected, armed: true })
                        })
                    }, saveMessage(state, disabled))
                  }
                }, tt('action.save')),
                h('button', {
                  className: 'wg-btn', style: S.btn, disabled: busy, onClick: function () {
                    run(function () { return send(ROUTE + '/capture', 'POST', { workspaceId: selected }) }, tt('notice.captured'))
                  }
                }, tt('action.capture')),
                h('button', {
                  className: 'wg-btn wg-btn--ghost', style: S.btn, disabled: busy, onClick: function () {
                    run(function () { return send(ROUTE + '/disabled', 'PUT', { workspaceId: selected, ids: [] }) }, tt('notice.cleared'))
                  }
                }, tt('action.clear')),
                activeWorkspace && activeWorkspace.workspaceId === selected
                  ? h('button', {
                    className: 'wg-btn wg-btn--ghost wg-btn--danger', style: S.btn, disabled: busy, onClick: function () {
                      run(function () { return send(ROUTE + '/arm', 'POST', { workspaceId: selected, armed: false }) }, tt('notice.unarmed'))
                    }
                  }, tt('action.unarm'))
                  : null,
                h('span', { className: 'wg-grow', style: S.grow }),
                h('button', {
                  className: 'wg-btn wg-btn--ghost', style: S.btn, disabled: busy, onClick: function () {
                    run(function () { return send(ROUTE + '/apply', 'POST') }, tt('notice.applied'))
                  }
                }, tt('action.apply'))),
              h('div', { className: 'wg-hint', style: { ...S.hint, margin: '6px 0' } }, tt('hint.gating')),
              state && state.policyStale
                ? h('div', { className: 'wg-banner wg-banner--error', style: { ...S.banner, ...S.error } },
                  tt('warn.stale').replace('{n}', String(state.policyStale)))
                : null,
              state && state.lastWriteError
                ? h('div', { className: 'wg-banner wg-banner--error', style: { ...S.banner, ...S.error } },
                  tt('warn.write').replace('{error}', String(state.lastWriteError)))
                : null)),
          // 分区卡 3 + 4：外观（details 自带外框）与 GateBody（诊断 / 控件带 / 卡片清单）。
          // 修复：这里的 details 以前少了一层归属 —— 它前面多写了一个 `)`，把 root 提前
          // 关掉了，后面的 S.scroll 变成逗号表达式的第二项 —— 侧栏实际只渲染了滚动区，
          // 标题、副标题、外观从来没上过屏（用户：「找不到外观这个设置了」）。
          // 2026-12-18：外观整块默认收起 —— 滑杆 + 预览 + 提示原本固定占 230px，
          // 把插件清单压到面板最底部（用户：「界面长条布局不友好」）。
          // 2026-12-19：外观默认展开。上一轮为了「把清单顶上移」把它折成一行，
          // 结果用户再也找不到自己参与设计过的滑杆和示例项（「外观条和示例项全都
          // 消失了」）。折叠仍然保留，但默认是打开的。
          h('details', { className: 'wg-details', open: true },
            h('summary', null,
              h('span', { className: 'wg-grow', style: S.grow }, tt('appearance')),
              h('span', { className: 'wg-range-val', 'data-wg-op': '1' }, String(opacity) + '%')),
            h('div', { className: 'wg-details-body' },
              h('div', { className: 'wg-range' },
                // 不受控滑杆：拖动中 DOM 持有指针产生的值（见 useRangeValue）。
                h('input', {
                  ref: range.ref,
                  type: 'range', min: '0', max: '100', step: '1',
                  defaultValue: opacity,
                  onPointerDown: range.grab,
                  onKeyDown: range.grab,
                  onChange: onOpacityInput,
                  onPointerUp: function (event) { range.drop(); commitOpacity(event) },
                  onKeyUp: function (event) { commitOpacity(event); range.drop() },
                  onBlur: commitOpacity,
                  'aria-label': tt('appearance.opacity'),
                }),
                h('span', { className: 'wg-range-val', 'data-wg-op': '1' }, String(opacity) + '%')),
              h('div', { className: 'wg-preview' },
                h('div', { className: 'wg-preview-copy' },
                  h('p', null, tt('appearance.preview.copy'))),
                h('div', { className: 'wg-preview-chipwrap' },
                  h('div', { className: 'wg-chip', style: S.chip, title: tt('chip.title') },
                    h(PanelIcon, { size: 13 }),
                    h('span', { style: S.chipText }, previewWorkspace),
                    h('span', { style: S.chipMeta }, tt('skills') + ' 7 / ' + tt('plugins') + ' 23'),
                    h('span', { className: 'wg-pill wg-pill--on' }, tt('armed'))))),
              h('div', { className: 'wg-preview-rows' },
                [previewOfficial, previewCommunity].filter(Boolean).map(function (group) {
                  return h('div', { key: group.pkg, className: cardClass(group.kind), style: { ...S.card, padding: '5px 8px' } },
                    h('div', { className: 'wg-card-head', style: S.cardHead },
                      h('div', { className: 'wg-grow', style: { ...S.grow, minWidth: 0 } },
                        h('div', { className: 'wg-card-title', style: { fontSize: 12, fontFamily: C.mono } }, group.pkg),
                        h('div', { className: 'wg-card-desc', style: { ...S.skillDesc, marginTop: 2 } }, group.description || srcLabel(group.kind))),
                      h('span', { className: srcClass(group.kind) }, srcLabel(group.kind))))
                })),
              h('div', { className: 'wg-hint', style: { ...S.hint, marginTop: 6 } }, tt('appearance.preview.hint')))),
          h(GateBody, {
            state: state,
            off: disabled,
            skills: skills,
            explorerPath: selectedPath,
            onSetDisabled: setDisabled,
          })))
    }

    /**
     * The per-workspace surface: one chip in the conversation header, scoped to
     * the session being viewed. Opens a popover with the switches; the sidebar
     * panel remains the cross-workspace management view.
     */
    function HeaderChip(props) {
      const ctx = props && props.ctx
      const [state, setState] = useState(null)
      const [open, setOpen] = useState(false)
      const [disabled, setDisabled] = useState([])
      const [notice, setNotice] = useState('')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(false)
      const [opacity, setOpacity] = useState(initialSurfaceOpacity)

      const injectedSessionId = props && props.sessionId
      const sessionId = useCurrentSessionId(ctx, injectedSessionId)
      const workspaceSnapshot = useWorkspaceItems(ctx)
      const items = workspaceSnapshot && Array.isArray(workspaceSnapshot.items) ? workspaceSnapshot.items : []
      const workspaceId = !sessionId
        ? ''
        : (items.find(function (item) {
          return Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId)
        }) || {}).workspaceId || ''
      const skills = useSkills(workspaceId)
      const workspacePath = useMemo(function () {
        const rows = (state && Array.isArray(state.workspaces)) ? state.workspaces : []
        const row = rows.find(function (item) { return item.workspaceId === workspaceId })
        return row && typeof row.path === 'string' ? row.path : ''
      }, [state, workspaceId])

      const load = useCallback(async function () {
        try {
          const payload = await send(ROUTE + '/state', 'GET')
          setState(payload)
          if (payload && typeof payload.surfaceOpacity === 'number') {
            setOpacity(payload.surfaceOpacity)
            applySurfaceOpacity(payload.surfaceOpacity)
          }
          setError('')
          return payload
        } catch (err) {
          setError(describeError(err, tt))
          return null
        }
      }, [])

      useEffect(function () { load() }, [load])
      useEffect(function () { applySurfaceOpacity(opacity) }, [opacity, open])
      // 与侧栏面板同一套语义：onChange 只写 CSS 变量与标签文本（不 setState），
      // 松手/回车/失焦才落盘。
      const opacityRef = useRef(opacity)
      useEffect(function () { opacityRef.current = opacity }, [opacity])
      // 不受控滑杆的 DOM 句柄：拖动期间 React 不回写，否则 10s 轮询会把
      // 滑块弹回旧值。Panel 与这里各持一份，两者共用 /appearance。
      const range = useRangeValue(opacity)
      const onOpacityInput = function (event) {
        opacityRef.current = paintOpacity(event.target.value)
      }
      const commitOpacity = useCallback(function () {
        const next = opacityRef.current
        setOpacity(next)
        send(ROUTE + '/appearance', 'PUT', { surfaceOpacity: next })
          .catch(function (err) { setError(describeError(err, tt)) })
      }, [tt])

      // Adopt the saved policy when the workspace changes. Deliberately NOT
      // keyed on `state`: the 10s poll and the post-save reload both replace
      // `state`, and re-deriving `disabled` from it would throw away edits
      // the user has just made in the open popover.
      // 这份 disabled 属于哪个工作区。从切换到 /state 响应回来之间，disabled 里
      // 还是上一个工作区的开关，而 /disabled 只校验 id 是否存在于 loader、
      // 从不校验它是否属于被写入的工作区 —— 在这个窗口里点保存，会把 A 的策略
      // 静默写到 B 上。所以响应没回来之前不允许保存。
      const [policyFor, setPolicyFor] = useState('')
      useEffect(function () {
        setDisabled([])
        setPolicyFor('')
        if (!workspaceId) return
        let alive = true
        send(ROUTE + '/state', 'GET')
          .then(function (payload) {
            if (!alive) return
            const row = (((payload && payload.workspaces) || [])).find(function (item) { return item.workspaceId === workspaceId })
            setDisabled(row && Array.isArray(row.disabled) ? row.disabled.slice() : [])
            setPolicyFor(workspaceId)
          })
          .catch(function (err) {
            // 以前这里是空 catch：请求失败时 disabled 永远停在旧值，浮层照样能
            // 保存，于是把旧工作区的列表写进新工作区，而且没有任何提示。
            if (!alive) return
            setError(describeError(err, tt))
            setPolicyFor('')
          })
        return function () { alive = false }
      }, [workspaceId])

      // 后台标签页不轮询：Electron 里隐藏窗口的定时器照样跑，而每次 load()
      // 都会 setState 整棵树。回到前台立刻补一次，避免看到过期数据。
      useEffect(function () {
        function tick() { if (!document.hidden) load() }
        function onVisible() { if (!document.hidden) load() }
        const timer = setInterval(tick, 10000)
        document.addEventListener('visibilitychange', onVisible)
        return function () {
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [load])

      const autoFollow = Boolean(state && state.autoFollow)
      useEffect(function () {
        if (!autoFollow || !workspaceId) return
        const timer = setTimeout(function () {
          send(ROUTE + '/follow', 'POST', { workspaceId: workspaceId })
            .then(function () { load() })
            .catch(function () { })
        }, 400)
        return function () { clearTimeout(timer) }
      }, [autoFollow, workspaceId, load])

      useEffect(function () {
        if (!notice) return
        const timer = setTimeout(function () { setNotice('') }, 4000)
        return function () { clearTimeout(timer) }
      }, [notice])

      const anchorRef = useRef(null)
      const popRef = useRef(null)
      const [pos, setPos] = useState(null)

      // The conversation root is overflow:hidden while a session is active, so a
      // popover absolutely positioned inside the header would be clipped. Portalled
      // to <body> with fixed coordinates it escapes every ancestor clip.
      useEffect(function () {
        if (!open) {
          setPos(null)
          return
        }
        const anchor = anchorRef.current
        if (!anchor) return
        // 浮层里挂着整份插件清单。原先每个 scroll 事件都 setPos 一次，
        // 于是滚动对话 = 每帧重渲染 20+ 张卡片 —— 这是最明显的一处掉帧。
        // 现在用 rAF 合并，且位置没变就不 setState。
        let frame = 0
        let last = ''
        function measure() {
          const rect = anchor.getBoundingClientRect()
          const width = Math.min(360, window.innerWidth - 16)
          const minLeft = 8
          const maxLeft = Math.max(minLeft, window.innerWidth - width - 8)
          let left = rect.right - width
          if (left < minLeft) left = minLeft
          if (left > maxLeft) left = maxLeft
          const next = { left: left, top: rect.bottom + 8, width: width }
          const key = next.left + ':' + next.top + ':' + next.width
          if (key === last) return
          last = key
          setPos(next)
        }
        function place() {
          if (frame !== 0) return
          frame = window.requestAnimationFrame(function () { frame = 0; measure() })
        }
        measure()
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return function () {
          if (frame !== 0) window.cancelAnimationFrame(frame)
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [open])

      useEffect(function () {
        if (!open) return
        function onDown(event) {
          const anchor = anchorRef.current
          const pop = popRef.current
          if (anchor && anchor.contains(event.target)) return
          if (pop && pop.contains(event.target)) return
          setOpen(false)
        }
        function onKey(event) {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return function () {
          document.removeEventListener('mousedown', onDown)
          document.removeEventListener('keydown', onKey)
        }
      }, [open])
      if (!workspaceId) return null

      const workspaces = (state && state.workspaces) || []
      const row = workspaces.find(function (item) { return item.workspaceId === workspaceId })
      const entries = (state && Array.isArray(state.entries)) ? state.entries : []
      const off = disabled || []
      const visibleCount = entries.filter(function (entry) {
        return !entry.group && !entry.disabled && off.indexOf(entry.id) === -1
      }).length
      const armed = Boolean(row && row.armed)
      const followOn = Boolean(state && state.autoFollow)

      const run = async function (task, message) {
        setBusy(true)
        setError('')
        try {
          const payload = await task()
          if (payload && payload.deferred === 'agent-active') {
            setError(tt('error.agentActive'))
          } else if (message) {
            setNotice(message)
          }
          await load()
        } catch (err) {
          setError(describeError(err, tt))
        } finally {
          setBusy(false)
        }
      }

      const popover = h('div', {
        className: 'wg-popover',
        ref: popRef,
        style: createPortal && pos
          ? { ...S.popover, position: 'fixed', left: pos.left, top: pos.top, right: 'auto', width: pos.width, maxWidth: 'none' }
          : S.popover,
      },
        h('div', { style: S.popHead },
          h('div', { style: S.popHeader },
            h('span', { className: 'wg-title', style: S.popTitle }, (row && row.title) || workspaceId),
            state && state.pluginVersion ? h('span', { className: 'wg-ver' }, 'v' + state.pluginVersion) : null,
            h('span', { style: S.grow }),
            h('button', { className: 'wg-btn', style: S.btn, onClick: function () { setOpen(false) } }, tt('chip.close'))),
          h('div', { className: 'wg-mono', style: S.popPath }, workspaceId)),
        error ? h('div', { className: 'wg-banner wg-banner--error', style: { ...S.banner, ...S.error } }, String(error)) : null,
        notice ? h('div', { className: 'wg-banner wg-banner--ok', style: { ...S.banner, ...S.notice } }, String(notice)) : null,
        h('div', { style: S.actions },
          h('button', {
            className: armed ? 'wg-btn' : 'wg-btn wg-btn--primary',
            style: armed ? S.btn : S.btnPrimary,
            disabled: busy,
            onClick: function () {
              run(function () {
                return send(ROUTE + '/arm', 'POST', { workspaceId: workspaceId, armed: !armed })
              }, armed ? tt('notice.unarmed') : tt('notice.armed'))
            },
          }, armed ? tt('action.unarm') : tt('action.arm')),
          h('button', {
            className: 'wg-btn',
            style: S.btn,
            disabled: busy,
            title: tt('chip.follow.hint'),
            onClick: function () {
              run(function () {
                return send(ROUTE + '/follow', 'POST', { enable: !followOn, workspaceId: workspaceId })
              }, followOn ? tt('chip.follow.off.done') : tt('chip.follow.on.done'))
            },
          }, followOn ? tt('chip.follow.on') : tt('chip.follow.off')),
          h('span', { style: S.grow }),
          h('button', {
            className: 'wg-btn wg-btn--primary',
            style: S.btnPrimary,
            // 策略还没加载完（或加载失败）时禁止保存：见 policyFor 的 effect。
            disabled: busy || policyFor !== workspaceId,
            onClick: function () {
              run(function () {
                return send(ROUTE + '/disabled', 'PUT', { workspaceId: workspaceId, ids: off })
                  .then(function () {
                    const current = ((state && state.workspaces) || []).find(function (item) { return item.workspaceId === workspaceId })
                    if (!current || !current.armed) {
                      return send(ROUTE + '/arm', 'POST', { workspaceId: workspaceId, armed: true })
                    }
                  })
              }, saveMessage(state, off))
            },
          }, tt('action.save'))),
        // 2026-12-18：外观滑杆此前只加在侧栏面板上，而用户天天打开的是这个
        // 360px 的 chip 浮层 —— 于是「找不到外观」。两处都要有，且共用同一个
        // /appearance 接口与同一份 CSS 变量。
        h('details', { className: 'wg-details' },
          h('summary', null,
            h('span', { className: 'wg-grow', style: S.grow }, tt('appearance')),
            h('span', { className: 'wg-range-val', 'data-wg-op': '1' }, String(opacity) + '%')),
          h('div', { className: 'wg-details-body' },
            h('div', { className: 'wg-range' },
              // 不受控滑杆：拖动中 DOM 持有指针产生的值（见 useRangeValue）。
              h('input', {
                ref: range.ref,
                type: 'range', min: '0', max: '100', step: '1',
                defaultValue: opacity,
                onPointerDown: range.grab,
                onKeyDown: range.grab,
                onChange: onOpacityInput,
                onPointerUp: function (event) { range.drop(); commitOpacity(event) },
                onKeyUp: function (event) { commitOpacity(event); range.drop() },
                onBlur: commitOpacity,
                'aria-label': tt('appearance.opacity'),
              }),
              h('span', { className: 'wg-range-val', 'data-wg-op': '1' }, String(opacity) + '%')),
            h('div', { className: 'wg-hint', style: { ...S.hint, marginTop: 6 } }, tt('appearance.opacity.hint')))),
        state
          ? h(GateBody, {
            state: state,
            off: off,
            skills: skills,
            explorerPath: workspacePath,
            onSetDisabled: setDisabled,
            // 2026-12-19：chip 是轻量操作台 —— 不带诊断块、不带长说明行。
            compact: true,
          })
          : h('div', { className: 'wg-hint' }, tt('checking'))
      )

      return h('div', { ref: anchorRef, style: { position: 'relative', display: 'inline-flex', alignItems: 'center' } },
        h('button', {
          className: 'wg-chip',
          style: S.chip,
          title: tt('chip.title'),
          onClick: function () { setOpen(function (value) { return !value }) },
        },
          h(PanelIcon, { size: 13 }),
          h('span', { style: S.chipText }, (row && row.title) || workspaceId),
          h('span', { style: S.chipMeta }, tt('skills') + ' ' + (skills === undefined || skills === null ? '...' : skills.length) + ' / ' + tt('plugins') + ' ' + visibleCount),
          armed ? h('span', { className: 'wg-pill wg-pill--on' }, tt('armed')) : null),
        open ? (createPortal ? createPortal(popover, document.body) : popover) : null)
    }

    const inject = ['slots', 'locale', 'layout']

    function apply(ctx) {
      ctx.effect(
        () => {
          try {
            return ctx.locale.register(NS, DICT)
          } catch (error) {
            console.warn('[workspace-isolate] locale registration failed:', error)
            return () => { }
          }
        },
        'workspace-isolate: dictionaries',
      )

      try {
        const bound = ctx.locale.bind(NS)
        tt = (key) => bound(key)
      } catch (error) {
        console.warn('[workspace-isolate] locale bind failed:', error)
      }

      try {
        const slots = ctx.get && ctx.get('slots') ? ctx.get('slots') : ctx.slots
        if (!slots) {
          console.warn('[workspace-isolate] slots service unavailable; surfaces not registered')
          return
        }

        // Expose the registry for the panel's diagnostics block, and record the
        // first entry crash the shell reports. Both are best-effort.
        try { window.__workspaceIsolateSlots = slots } catch { /* ignore */ }
        try {
          ctx.effect(function () {
            if (typeof slots.onEntryError !== 'function') return function () { }
            return slots.onEntryError(function (slotKey, entry, error, info) {
              const crash = {
                slotKey: safeString(slotKey),
                entryKey: entry && entry.options && entry.options.key,
                entryId: entry && entry.options && entry.id,
                abdicated: Boolean(info && info.abdicated),
                error: safeError(error),
                at: new Date().toISOString(),
              }
              try { window.__workspaceIsolateCrash = crash } catch { /* ignore */ }
              postDiag({ kind: 'entry-error', crash: crash })
            })
          }, 'workspace-isolate: entry errors')
        } catch (error) {
          console.warn('[workspace-isolate] entry-error hook unavailable:', error)
        }

        slots.inject('sidebar.panellist', () =>
          slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: PANEL_ORDER, label: () => tt('entry.label') },
            PanelIcon,
          ),
        )
        slots.inject('main', () =>
          slots.register({ name: 'main', key: PANEL_ID, inject: () => ({ ctx }) }, PanelRoot),
        )
        // The per-workspace surface. list + session scope means it renders in the
        // header of every conversation, and several plugins may share it.
        slots.inject(HEADER_SLOT, () =>
          slots.register(
            {
              name: HEADER_SLOT,
              id: CHIP_ID,
              order: CHIP_ORDER,
              label: () => tt('title'),
              inject: (sessionId) => ({ ctx, sessionId }),
            },
            HeaderChip,
          ),
        )
        // Last-resort capture: an inject() callback that throws is rethrown by
        // the shell inside a microtask, so window.onerror never sees it.
        try {
          window.addEventListener('error', function (event) {
            postDiag({ kind: 'window-error', crash: safeError((event && event.error) || (event && event.message) || event) })
          })
          window.addEventListener('unhandledrejection', function (event) {
            postDiag({ kind: 'unhandled-rejection', crash: safeError(event && event.reason) })
          })
        } catch { /* ignore */ }
        // Report the main-slot state after the shell has registered and
        // rendered. This is the only report that survives a blank panel, where
        // neither the panel nor the chip popover may ever mount.
        try {
          const reportSlots = function () {
            try {
              const raw = typeof slots.entries === 'function' ? slots.entries('main') : []
              const live = typeof slots.entriesOfSlot === 'function' ? slots.entriesOfSlot('main') : []
              postDiag({
                kind: 'slot-diag',
                diag: {
                  rawCount: Array.isArray(raw) ? raw.length : undefined,
                  liveCount: Array.isArray(live) ? live.length : undefined,
                  keys: (Array.isArray(raw) ? raw : []).map(function (entry) {
                    return (entry && entry.options && entry.options.key) || '?'
                  }),
                  liveKeys: (Array.isArray(live) ? live : []).map(function (entry) {
                    return (entry && entry.options && entry.options.key) || '?'
                  }),
                  crash: window.__workspaceIsolateCrash || null,
                },
              })
            } catch (error) {
              postDiag({ kind: 'slot-diag', diag: { crash: safeError(error) } })
            }
          }
          setTimeout(reportSlots, 4000)
          setTimeout(reportSlots, 15000)
        } catch { /* ignore */ }
        postDiag({ kind: 'apply', surfaces: ['sidebar.panellist', 'main', HEADER_SLOT] })
      } catch (error) {
        console.warn('[workspace-isolate] surface registration failed:', error)
        postDiag({ kind: 'apply-failed', crash: safeError(error) })
      }
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})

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
      // 0% 也不是全透明：留 15% 底色，否则压在高对比的对话内容上文字看不清。
      // 这是原设计 --we-readability-floor 的本意，只是不再依赖那个插件。
      '  --wg-alpha:calc(0.15 + var(--wg-surface-opacity,0.85) * 0.85);',
      '  --wg-bg:color-mix(in srgb,var(--wg-base) calc(var(--wg-alpha) * 100%),transparent);',
      '  background:var(--wg-bg);',
      '  border:1px solid var(--wg-border);',
      '  color:var(--dsw-alias-label-primary,#1b1b1c);',
      // 磨砂强度与浓度反比：越透越糊，100% 时 0px。写成 0px 而不是删规则，
      // 是为了避免滑到头时合成层突然消失造成的跳变。
      '  -webkit-backdrop-filter:blur(calc((1 - var(--wg-surface-opacity, 0.85)) * 22px)) saturate(125%);',
      '  backdrop-filter:blur(calc((1 - var(--wg-surface-opacity, 0.85)) * 22px)) saturate(125%);',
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
        ;(document.head || document.documentElement).appendChild(tag)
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
      '.wg-popover,.wg-panel{',
      '  --wg-base:var(--dsw-alias-bg-layer-1,#f9fafb);',
      '  --wg-base-raised:var(--dsw-alias-bg-layer-3,#ffffff);',
      '  --wg-border:var(--dsw-alias-border-l2,rgba(128,128,128,.34));',
      '  --wg-alpha:calc(0.22 + var(--wg-surface-opacity,.85) * .78);',
      '  --wg-alpha-raised:calc(0.30 + var(--wg-surface-opacity,.85) * .70);',
      '  --wg-bg:color-mix(in srgb,var(--wg-base) calc(var(--wg-alpha) * 100%),transparent);',
      '  --wg-bg-raised:color-mix(in srgb,var(--wg-base-raised) calc(var(--wg-alpha-raised) * 100%),transparent);',
      '  background:var(--wg-bg);',
      '  border:1px solid var(--wg-border);',
      '}',
      '.wg-popover{--wg-border:var(--dsw-alias-border-l2,rgba(30,30,30,.16));-webkit-backdrop-filter:blur(calc((1 - var(--wg-surface-opacity, 0.85)) * 18px)) saturate(130%);backdrop-filter:blur(calc((1 - var(--wg-surface-opacity, 0.85)) * 18px)) saturate(130%)}',
      '.wg-panel{--wg-border:var(--dsw-alias-border-l2,rgba(128,128,128,.26));border-radius:10px}',
      '.wg-wslist{display:flex;flex-direction:column;gap:4px}',
      '.wg-ws{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:8px;border:1px solid transparent;background:transparent;cursor:pointer}',
      '.wg-ws:hover{background:color-mix(in srgb,var(--wg-bg) 76%,var(--dsw-alias-label-tertiary,#8b9097))}',
      '.wg-ws--on,.wg-ws--on:hover{background:color-mix(in srgb,var(--wg-bg) 56%,var(--dsw-alias-label-tertiary,#8b9097));border-color:var(--wg-border)}',
      '.wg-wsbar{display:flex;align-items:center;gap:6px;flex-shrink:0}',
      '.wg-wssel{flex:1 1 auto;min-width:0;font:inherit;font-size:12px;padding:4px 8px;border-radius:7px;border:1px solid var(--wg-border);background:var(--wg-bg-raised);color:var(--dsw-alias-label-primary,#1b1b1c);cursor:pointer}',
      '.wg-wssel:focus{outline:none;border-color:var(--dsw-alias-border-l3,rgba(127,127,177,.34))}',
      '.wg-details{background:var(--wg-bg-raised);border:1px solid var(--wg-border);border-left:3px solid rgba(128,128,128,.42);border-radius:9px;padding:6px 8px;flex-shrink:0}',
      '.wg-details>summary{display:flex;align-items:center;gap:8px;cursor:pointer;list-style:none;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#61666b)}',
      '.wg-details>summary::-webkit-details-marker{display:none}',
      '.wg-details>summary::before{content:"▸";font-size:10px;width:10px;flex-shrink:0;color:var(--dsw-alias-label-tertiary,#8b9097);transition:transform .12s ease} ',
      '.wg-details[open]>summary::before{transform:rotate(90deg)}',
      '.wg-details-body{padding-top:6px}',
      '.wg-ops{display:flex;flex-direction:column;flex-shrink:0}',
      '.wg-card{background:var(--wg-bg-raised);border:1px solid var(--wg-border);border-left:3px solid rgba(128,128,128,.42);border-radius:9px}',
      '.wg-card--official{border-left-color:var(--dsw-static-green-500,#22c55e)}',
      '.wg-card--community{border-left-color:var(--dsw-static-violet-600,#7c3aed)}',
      '.wg-card--internal{border-left-color:rgba(128,128,128,.42)}',
      'body[data-ds-dark-theme] .wg-card--official{border-left-color:var(--dsw-static-green-500,#22c55e)}',
      'body[data-ds-dark-theme] .wg-card--community{border-left-color:var(--dsw-static-violet-600,#7c3aed)}',
      'body[data-ds-dark-theme] .wg-card--internal{border-left-color:rgba(255,255,255,.30)}',
      '.wg-src{font-size:10px;padding:1px 6px;border-radius:999px;white-space:nowrap;border:1px solid transparent}',
      '.wg-src--official{color:var(--dsw-static-green-900,#233c2c);background:var(--dsw-static-green-100,#e6faed)}',
      'body[data-ds-dark-theme] .wg-src--official{color:var(--dsw-static-green-400,#4ed17e);background:var(--dsw-static-green-900,#233c2c)}',
      '.wg-src--community{color:var(--dsw-static-violet-600,#7c3aed);background:rgba(124,58,237,.10)}',
      'body[data-ds-dark-theme] .wg-src--community{color:var(--dsw-static-violet-400,#a78bfa);background:rgba(124,58,237,.22)}',
      '.wg-src--internal{color:var(--dsw-alias-label-tertiary,#757a81);background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#8b9097) 18%,transparent)}',
      '.wg-pill{font-size:10px;padding:1px 6px;border-radius:999px;white-space:nowrap;color:var(--dsw-alias-label-tertiary,#757a81);background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#8b9097) 18%,transparent);border:1px solid var(--wg-border)}',
      '.wg-pill--on{color:var(--dsw-static-green-900,#233c2c);background:var(--dsw-static-green-100,#e6faed);border-color:transparent}',
      'body[data-ds-dark-theme] .wg-pill--on{color:var(--dsw-static-green-400,#4ed17e);background:var(--dsw-static-green-900,#233c2c)}',
      '.wg-hint{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#757a81)}',
      '.wg-banner{font-size:12px;padding:6px 8px;border-radius:7px;flex-shrink:0;background:color-mix(in srgb,var(--wg-bg) 78%,var(--dsw-alias-label-tertiary,#8b9097));border:1px solid var(--wg-border)}',
      '.wg-banner--error{color:var(--dsw-static-red-600,#b43a3a);background:var(--dsw-static-red-100,#fdecec);border-color:rgba(180,58,58,.34)}',
      'body[data-ds-dark-theme] .wg-banner--error{color:var(--dsw-static-red-400,#f87171);background:var(--dsw-static-red-900,#3a1c1c);border-color:rgba(248,113,113,.34)}',
      '.wg-banner--ok{color:var(--dsw-static-green-900,#233c2c);background:var(--dsw-static-green-100,#e6faed);border-color:rgba(35,60,44,.34)}',
      'body[data-ds-dark-theme] .wg-banner--ok{color:var(--dsw-static-green-400,#4ed17e);background:var(--dsw-static-green-900,#233c2c)}',
      '.wg-seg{display:inline-flex;padding:2px;gap:2px;border-radius:8px;flex-shrink:0;background:color-mix(in srgb,var(--wg-bg) 72%,var(--dsw-alias-label-tertiary,#8b9097));border:1px solid var(--wg-border)}',
      '.wg-seg-btn{font-size:11px;padding:2px 8px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);cursor:pointer}',
      '.wg-seg-btn--on{background:var(--wg-bg-raised);color:var(--dsw-alias-label-primary,#1b1b1c);font-weight:500;box-shadow:0 1px 2px rgba(0,0,0,.14)}',
      '.wg-btn{font-size:12px;padding:4px 10px;border-radius:7px;cursor:pointer;flex-shrink:0;background:var(--wg-bg-raised);border:1px solid var(--wg-border);color:var(--dsw-alias-label-primary,#1b1b1c)}',
      '.wg-btn--primary{background:var(--dsw-static-green-500,#22c55e);border-color:transparent;color:#ffffff}',
      'body[data-ds-dark-theme] .wg-btn--primary{background:var(--dsw-static-green-500,#22c55e);color:#08130c}',
      '.wg-name{font-weight:500;color:var(--dsw-alias-label-primary,#1b1b1c);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wg-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:11px;color:var(--dsw-alias-label-tertiary,#757a81);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wg-title{font-weight:600;font-size:15px;color:var(--dsw-alias-label-primary,#1b1b1c)}',
      '.wg-subtitle{color:var(--dsw-alias-label-secondary,#757a81);font-size:12px;line-height:1.5;flex-shrink:0}',
      '.wg-section{font-size:12px;font-weight:600;margin:10px 0 4px;flex-shrink:0;color:var(--dsw-alias-label-secondary,#61666b)}',
      '.wg-card-title{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,#1b1b1c);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wg-card-desc{font-size:11px;line-height:1.35;color:var(--dsw-alias-label-tertiary,#757a81);margin-top:2px}',
      '.wg-card-head{display:flex;align-items:center;gap:8px}',
      '.wg-card-meta{display:flex;align-items:center;gap:6px;margin-top:3px;flex-wrap:wrap}',
      '.wg-entry{display:flex;align-items:center;gap:8px;padding:4px 0;border-top:1px solid var(--wg-border)}',
      '.wg-entry-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wg-chevron{font-size:10px;color:var(--dsw-alias-label-tertiary,#8b9097);width:12px;text-align:center;flex-shrink:0}',
      '.wg-grow{flex:1;min-width:0}',
      '.wg-switch{flex-shrink:0;margin-top:2px;width:30px;height:16px;border-radius:8px;border:none;padding:0;cursor:pointer;background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#8b9097) 42%,transparent)}',
      '.wg-switch--on{background:var(--dsw-static-green-500,#22c55e)}',
      '.wg-switch__thumb{display:block;width:12px;height:12px;border-radius:6px;background:#ffffff;margin-left:2px;transform:translateX(0);transition:transform .12s ease}',
      '.wg-switch--on .wg-switch__thumb{transform:translateX(14px)}',
      '.wg-diag{margin-top:10px;flex-shrink:0}',
      '.wg-diag-body{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:10px;color:var(--dsw-alias-label-tertiary,#757a81);white-space:pre-wrap;word-break:break-word;margin-top:4px}',
      '.wg-range{display:flex;align-items:center;gap:8px;margin-top:8px}',
      '.wg-range input{flex:1;min-width:0;cursor:pointer;accent-color:var(--dsw-static-green-500,#22c55e)}',
      '.wg-range-val{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:11px;color:var(--dsw-alias-label-secondary,#61666b);min-width:40px;text-align:right;font-variant-numeric:tabular-nums}',
      // 2026-12-18：预览改成 flex 换行，chip 不再绝对定位压在正文上（长工作区名会盖住文字）。
      '.wg-preview{display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px 10px;margin-top:8px;padding:8px 10px;border-radius:8px;border:1px dashed var(--wg-border);background:color-mix(in srgb,var(--wg-bg) 58%,var(--dsw-alias-label-tertiary,#8b9097))}',
      '.wg-preview-copy{flex:1 1 150px;min-width:0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary,#757a81)}',
      '.wg-preview-copy p{margin:2px 0}',
      // chip 在 S.chip 里写死 maxWidth:280（内联样式，类选择器盖不掉），窄面板下会溢出，
      // 所以这里给 chip 补 min-width:0 让 flex 收缩，文字交给 chipText 的省略号。
      '.wg-preview-chipwrap{display:flex;flex:1 1 auto;min-width:0;max-width:100%}',
      '.wg-preview-chipwrap>.wg-chip{min-width:0;flex:0 1 auto}',
      '.wg-preview-rows{flex:1 1 100%;display:flex;flex-direction:column;gap:4px;margin-top:2px}',
      '.wg-search{flex:1 1 140px;min-width:0;box-sizing:border-box;font:inherit;font-size:12px;line-height:1.4;padding:3px 8px;border-radius:7px;border:1px solid var(--wg-border);background:var(--wg-bg-raised);color:inherit;outline:none}',
      '.wg-search:focus{border-color:var(--dsw-alias-border-l3,rgba(127,127,177,.34))}',
      '.wg-search::placeholder{color:var(--dsw-alias-label-tertiary,#8b9097)}',
    ].join('\n')
    const ensurePanelCss = () => {
      if (typeof document === 'undefined') return null
      const TAG = 'dsh-workspace-isolate/panel'
      let tag = document.querySelector('style[data-plugin-css=' + JSON.stringify(TAG) + ']')
      if (tag === null) {
        tag = document.createElement('style')
        tag.dataset.pluginCss = TAG
        ;(document.head || document.documentElement).appendChild(tag)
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
    const applySurfaceOpacity = (value) => {
      if (typeof document === 'undefined') return
      document.documentElement.style.setProperty('--wg-surface-opacity', String(clampOpacity(value) / 100))
    }
    // 拖杆时只写 CSS 变量 + 标签文本，不碰 React state。
    // 面板里挂着 20+ 张卡片，setState 一次就是整棵树 reconciliation；
    // 一次拖动会连发几十个 input 事件 —— 这是「拉滑杆掉帧」的主因。
    // 标签统一用 data-wg-op 标记，侧栏面板与 chip 浮层两处一起更新。
    const paintOpacity = (value) => {
      const n = clampOpacity(value)
      applySurfaceOpacity(n)
      if (typeof document === 'undefined') return n
      const nodes = document.querySelectorAll('[data-wg-op]')
      for (let i = 0; i < nodes.length; i += 1) nodes[i].textContent = String(n) + '%'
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
        'subtitle': 'Plugins and skills visible to each workspace.',
        'workspace': 'Workspace',
        'path': 'Path',
        'status': 'Status',
        'armed': 'Gated',
        'tab.plugins': 'Plugins',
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
          'How opaque the panel, chip and popover sit over the wallpaper glass. Lower values let the wallpaper show through, and the text then competes with whatever is behind it; 100 is fully solid.',
        'appearance.preview': 'Preview',
        'appearance.preview.copy':
          'The chip lives in the conversation header, directly on top of the message text. Drag the slider and see how far the surface can go before this label stops being readable.',
        'appearance.preview.hint': 'Below the slider: the chip over sample text, then the first official and community plugin cards as they really render.',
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
        'subtitle': '每个工作区能看到哪些插件与技能。',
        'workspace': '工作区',
        'path': '路径',
        'status': '状态',
        'armed': '门控中',
        'tab.plugins': '插件',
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
        'appearance.opacity.hint': '本插件的面板、chip 与浮层压在壁纸玻璃上的不透明度。拉低会透出壁纸，文字就要和背后的内容抢对比度；100 为完全不透。',
        'appearance.preview': '预览',
        'appearance.preview.copy':
          'chip 位于对话头部，直接压在消息正文上。拖动滑杆，看表面能透到什么程度而这一行字仍然可读。',
        'appearance.preview.hint': '滑杆下方：chip 压在示例正文上，以及当前真实 loader 里的第一个官方 / 社区插件卡片。',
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
      root: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0, gap: 8, padding: 12, boxSizing: 'border-box', fontSize: 13, color: C.fg, overflow: 'hidden' },
      header: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 },
      title: { fontWeight: 600, fontSize: 15 },
      grow: { flex: 1, minWidth: 0 },
      subtitle: { color: C.fgMuted, fontSize: 12, lineHeight: 1.5, flexShrink: 0 },
      card: { borderRadius: 10, padding: 10 },
      row: { display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderBottom: '1px solid ' + C.border },
      rowLast: { display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' },
      name: { fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      mono: { fontFamily: C.mono, fontSize: 11, color: C.fgMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      pill: { fontSize: 10, padding: '1px 6px', borderRadius: 999, whiteSpace: 'nowrap' },
      pillOn: { fontSize: 10, padding: '1px 6px', borderRadius: 999, whiteSpace: 'nowrap' },
      btn: { fontSize: 12, padding: '4px 10px', borderRadius: 7, cursor: 'pointer', flexShrink: 0 },
      btnPrimary: { fontSize: 12, padding: '4px 10px', borderRadius: 7, cursor: 'pointer', flexShrink: 0 },
      seg: { display: 'inline-flex', padding: 2, gap: 2, borderRadius: 8, flexShrink: 0 },
      segBtn: { fontSize: 11, padding: '2px 8px', borderRadius: 6, cursor: 'pointer' },
      segBtnOn: { fontSize: 11, padding: '2px 8px', borderRadius: 6, cursor: 'pointer', fontWeight: 500 },
      actions: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 },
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
      cardMeta: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' },
      entryRow: { display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' },
      entryName: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      chevron: { fontSize: 10, width: 12, textAlign: 'center', flexShrink: 0 },
      // Surface colours for the chip and its popover live in CHIP_CSS at
      // the top of this factory: the wallpaper glass sheet remaps the
      // --dsw-alias-bg-layer-* / -border-* tokens to translucent recipes, and
      // these two surfaces are not ones that recipe knows about.
      chip: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, lineHeight: '18px', padding: '1px 8px', borderRadius: 999, cursor: 'pointer', maxWidth: 280 },
      chipText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 130 },
      chipMeta: { whiteSpace: 'nowrap' },
      popover: { position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: 360, maxWidth: '80vw', maxHeight: '72vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRadius: 12, boxShadow: '0 12px 32px rgba(0,0,0,.30), 0 2px 8px rgba(0,0,0,.16)', zIndex: 60, padding: 12, textAlign: 'left' },
      popHeader: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2, flexShrink: 0 },
      popTitle: { fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 230 },
      popPath: { fontFamily: C.mono, fontSize: 10, color: C.fgMuted, marginBottom: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 },
      diag: { marginTop: 10, flexShrink: 0 },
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

    function safeString(value) {
      try { return String(value) } catch { return '<unprintable>' }
    }

    function safeError(error) {
      if (!error) return null
      return {
        name: safeString(error.name),
        message: safeString(error.message),
        stack: safeString(error.stack).slice(0, 2000),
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
        let unsubscribe = function () {}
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
        let unsubscribe = function () {}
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
      return h('div', { className: cardClass(group.kind), style: S.card },
        h('div', { className: 'wg-card-head', style: S.cardHead },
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
              group.version ? h('span', { className: 'wg-pill', style: { fontFamily: C.mono } }, group.version) : null,
              h('span', { className: 'wg-pill' }, entries.length + ' ' + tt('state.entries')),
              offCount > 0 ? h('span', { className: 'wg-pill wg-pill--on' }, offCount + ' ' + tt('state.disabled')) : null)),
          h('button', {
            className: 'wg-btn',
            style: S.btn,
            title: collapsed ? '+' : '-',
            onClick: function () { onToggleCollapsed(group.pkg) },
          }, h('span', { className: 'wg-chevron' }, collapsed ? '+' : '-'))),
        collapsed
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

    function PluginCards(props) {
      const groups = props.groups || []
      const query = props.query || ''
      if (groups.length === 0) {
        return h('div', { className: 'wg-hint' }, normalizeText(query) ? tt('search.noResults') : tt('empty.filter'))
      }
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
        groups.map(function (group) {
          return h(PluginCard, {
            key: group.pkg,
            group: group,
            off: props.off,
            collapsed: props.collapsed.indexOf(group.pkg) !== -1,
            onToggleCollapsed: props.onToggleCollapsed,
            onSetDisabled: props.onSetDisabled,
          })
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
              source ? h('span', { className: 'wg-pill', style: { ...S.pill, ...S.mono } }, source) : null,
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
      const diag = useSlotDiag()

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

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0, flex: 1 } },
        h(DiagBlock, { info: diag }),
        h('div', { style: S.actions },
          h('div', { className: 'wg-seg', style: S.seg },
            h('button', { className: 'wg-seg-btn' + (tab === 'plugins' ? ' wg-seg-btn--on' : ''), style: tab === 'plugins' ? S.segBtnOn : S.segBtn, onClick: function () { setTab('plugins') } },
              tt('tab.plugins') + (groups.length ? ' ' + groups.length : '')),
            h('button', { className: 'wg-seg-btn' + (tab === 'skills' ? ' wg-seg-btn--on' : ''), style: tab === 'skills' ? S.segBtnOn : S.segBtn, onClick: function () { setTab('skills') } },
              tt('tab.skills') + (skillCount === null ? '' : ' ' + skillCount))),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 150px', minWidth: 0 } },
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
        h('div', { className: 'wg-hint', style: { ...S.hint, flexShrink: 0 } }, tt('hint.filter')),
        tab === 'plugins'
          ? h('div', { className: 'wg-hint', style: { ...S.hint, flexShrink: 0 } },
              entries.some(function (entry) { return entry.profileOff })
                ? tt('hint.restart.profile')
                : tt('hint.live'))
          : h('div', { className: 'wg-hint', style: { ...S.hint, flexShrink: 0 } }, tt('hint.skills.explorer')),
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

    function DiagBlock(props) {
      const info = props.info
      if (!info) return null
      const lines = [
        tt('diag.main') + ': ' + (info.rawCount === undefined ? '?' : info.rawCount) +
          (info.liveCount === undefined ? '' : ' / ' + tt('diag.live') + ': ' + info.liveCount),
      ]
      if (info.keys && info.keys.length) lines.push('  ' + info.keys.join(', '))
      lines.push(tt('diag.crash') + ': ' + (info.crash ? (info.crash.name + ': ' + info.crash.message) : tt('diag.none')))
      return h('details', { className: 'wg-diag', style: S.diag },
        h('summary', { style: { fontSize: 11, color: C.fgMuted, cursor: 'pointer' } }, tt('diag.title')),
        h('div', { className: 'wg-diag-body', style: S.diagBody }, lines.join('\n')))
    }

    // ---------------------------------------------------------------- surfaces

    /**
     * Reads the shell's own view of the 'main' slot. When the sidebar panel comes
     * up blank the chip popover still renders, so this block is the one place
     * that can say whether the entry was abdicated after a render crash.
     */
    function useSlotDiag() {
      const [info, setInfo] = useState(null)
      useEffect(function () {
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
      }, [])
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
      const [opacity, setOpacity] = useState(DEFAULT_SURFACE_OPACITY)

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

      const selectedPath = useMemo(function () {
        const rows = (state && Array.isArray(state.workspaces)) ? state.workspaces : []
        const row = rows.find(function (item) { return item.workspaceId === selected })
        return row && typeof row.path === 'string' ? row.path : ''
      }, [state, selected])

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
        send(ROUTE + '/skills?workspaceId=' + encodeURIComponent(selected), 'GET')
          .then(function (payload) { setSkills(payload.skills || []) })
          .catch(function () { setSkills([]) })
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
        h('div', { style: S.header },
          h(PanelIcon, { size: 18 }),
          h('span', { className: 'wg-title', style: S.title }, tt('title')),
          h('span', { style: S.grow }),
          h('button', { style: S.btn, onClick: function () { load() } }, tt('action.refresh'))),
        h('div', { className: 'wg-subtitle', style: S.subtitle }, tt('subtitle')),
        error ? h('div', { className: 'wg-banner wg-banner--error', style: { ...S.banner, ...S.error } }, String(error)) : null,
        notice ? h('div', { className: 'wg-banner wg-banner--ok', style: { ...S.banner, ...S.notice } }, String(notice)) : null,
        // 2026-12-18：外观整块默认收起 —— 滑杆 + 预览 + 提示原本固定占 230px，
        // 把插件清单压到面板最底部（用户：「界面长条布局不友好」）。
        h('details', { className: 'wg-details' },
          h('summary', null,
            h('span', { className: 'wg-grow', style: S.grow }, tt('appearance')),
            h('span', { className: 'wg-range-val', 'data-wg-op': '1' }, String(opacity) + '%')),
          h('div', { className: 'wg-details-body' },
            h('div', { className: 'wg-range' },
              h('input', {
                type: 'range', min: 0, max: 100, step: 1, value: opacity,
                'aria-label': tt('appearance.opacity'),
                onChange: onOpacityInput,
                onPointerUp: commitOpacity,
                onKeyUp: commitOpacity,
                onBlur: commitOpacity,
              }),
              h('span', { className: 'wg-range-val', 'data-wg-op': '1' }, String(opacity) + '%')),
            h('div', { className: 'wg-preview' },
              h('div', { className: 'wg-preview-copy' },
                h('p', null, tt('appearance.preview.copy')),
                h('p', null, tt('subtitle'))),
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
            h('div', { className: 'wg-hint', style: { ...S.hint, marginTop: 6 } }, tt('appearance.preview.hint'))))),
        h('div', { style: S.scroll },
          // 2026-12-18：工作区从「每行一条两行文本」改成单行下拉 + 一行当前路径。
          // 四个工作区 × 两行 ≈ 180px 的长条消失，清单整体上移。
          h('div', { className: 'wg-wsbar' },
            workspaces.length === 0
              ? h('div', { className: 'wg-hint' }, tt('empty.workspaces'))
              : h('select', {
                  className: 'wg-wssel',
                  'aria-label': tt('workspace'),
                  value: selected,
                  onChange: function (event) { userPicked.current = true; setSelected(event.target.value) },
                },
                  workspaces.map(function (row) {
                    return h('option', { key: row.workspaceId, value: row.workspaceId },
                      (row.title || row.workspaceId) + (row.armed ? ' · ' + tt('armed') : ''))
                  })),
            h('button', { className: 'wg-btn', style: S.btn, disabled: busy, onClick: function () { load() } }, tt('action.refresh'))),
          selectedPath ? h('div', { className: 'wg-mono', style: { marginTop: 3 } }, selectedPath) : null,
          h('div', { className: 'wg-ops', style: { marginTop: 8 } },
            h('div', { style: S.actions },
              h('button', { className: 'wg-btn wg-btn--primary', style: S.btnPrimary, disabled: busy, onClick: function () {
                  run(function () {
                    return send(ROUTE + '/disabled', 'PUT', { workspaceId: selected, ids: disabled })
                      .then(function () {
                        const row = state.workspaces.find(function (item) { return item.workspaceId === selected })
                        if (!row || !row.armed) return send(ROUTE + '/arm', 'POST', { workspaceId: selected, armed: true })
                      })
                  }, saveMessage(state, disabled))
                } }, tt('action.save')),
              h('button', { className: 'wg-btn', style: S.btn, disabled: busy, onClick: function () {
                  run(function () { return send(ROUTE + '/capture', 'POST', { workspaceId: selected }) }, tt('notice.captured'))
                } }, tt('action.capture')),
              h('button', { className: 'wg-btn', style: S.btn, disabled: busy, onClick: function () {
                  run(function () { return send(ROUTE + '/disabled', 'PUT', { workspaceId: selected, ids: [] }) }, tt('notice.cleared'))
                } }, tt('action.clear')),
              activeWorkspace && activeWorkspace.workspaceId === selected
                ? h('button', { className: 'wg-btn', style: S.btn, disabled: busy, onClick: function () {
                    run(function () { return send(ROUTE + '/arm', 'POST', { workspaceId: selected, armed: false }) }, tt('notice.unarmed'))
                  } }, tt('action.unarm'))
                : null,
              h('span', { className: 'wg-grow', style: S.grow }),
              h('button', { className: 'wg-btn', style: S.btn, disabled: busy, onClick: function () {
                  run(function () { return send(ROUTE + '/apply', 'POST') }, tt('notice.applied'))
                } }, tt('action.apply'))),
            h('div', { className: 'wg-hint', style: { ...S.hint, margin: '6px 0' } }, tt('hint.gating')),
            state && state.policyStale
              ? h('div', { className: 'wg-banner wg-banner--error', style: { ...S.banner, ...S.error } },
                  tt('warn.stale').replace('{n}', String(state.policyStale)))
              : null,
            state && state.lastWriteError
              ? h('div', { className: 'wg-banner wg-banner--error', style: { ...S.banner, ...S.error } },
                  tt('warn.write').replace('{error}', String(state.lastWriteError)))
              : null,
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
      const [opacity, setOpacity] = useState(DEFAULT_SURFACE_OPACITY)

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
      useEffect(function () { applySurfaceOpacity(opacity) }, [opacity])
      // 与侧栏面板同一套语义：onChange 只写 CSS 变量与标签文本（不 setState），
      // 松手/回车/失焦才落盘。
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

      // Adopt the saved policy when the workspace changes. Deliberately NOT
      // keyed on `state`: the 10s poll and the post-save reload both replace
      // `state`, and re-deriving `disabled` from it would throw away edits
      // the user has just made in the open popover.
      useEffect(function () {
        if (!workspaceId) {
          setDisabled([])
          return
        }
        let alive = true
        send(ROUTE + '/state', 'GET')
          .then(function (payload) {
            if (!alive) return
            const row = (((payload && payload.workspaces) || [])).find(function (item) { return item.workspaceId === workspaceId })
            setDisabled(row && Array.isArray(row.disabled) ? row.disabled.slice() : [])
          })
          .catch(function () {})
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
            .catch(function () {})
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
      h('div', { style: S.popHeader },
        h('span', { className: 'wg-title', style: S.popTitle }, (row && row.title) || workspaceId),
        h('span', { style: S.grow }),
        h('button', { className: 'wg-btn', style: S.btn, onClick: function () { setOpen(false) } }, tt('chip.close'))),
      h('div', { className: 'wg-mono', style: S.popPath }, workspaceId),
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
          disabled: busy,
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
            h('input', {
              type: 'range', min: 0, max: 100, step: 1, value: opacity,
              'aria-label': tt('appearance.opacity'),
              onChange: onOpacityInput,
              onPointerUp: commitOpacity,
              onKeyUp: commitOpacity,
              onBlur: commitOpacity,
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
            return () => {}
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
            if (typeof slots.onEntryError !== 'function') return function () {}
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

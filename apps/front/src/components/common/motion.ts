/**
 * How things come and go (움직임 명세 32:26392, 지침 COMMON-MOTION-20261222):
 * - 창: opacity 0→1 and scale 0.96→1 in 200ms; closing 160ms (leave.ts closeDialog).
 * - 휴대폰 메뉴 from the left, 아래 시트 from the bottom: in 240ms ease-out, out 200ms ease-in;
 *   the dark behind them fades over 200ms. The menu's dialog is the panel; a sheet's fills the
 *   screen, so its panel moves in it, by its own height.
 * - 고르는 창 with data-sheet (Modal `sheet`): 창 from 768, 아래 시트 under it.
 * - 계정 메뉴, 고객 바꾸기: opacity and 4px from above, 150ms. Native selects are left to the browser.
 * - 토스트: 8px up in 200ms, gone in 150ms (Toast.tsx keyframes; ✕ through leave.ts).
 * - 펼침 영역 (날짜별 표, 고급 설정, 확인 기록 더 보기, the public page's 지난 장애, 지난 점검 and
 *   기록 모두 보기): height over 200ms.
 * - 동작 줄이기: nothing moves or grows; only opacity, over 100ms.
 *
 * Plain CSS in the root layout: devup-ui has no way to write @starting-style, ::backdrop
 * transitions or ::details-content.
 */
export const MOTION_CSS = `
:root { interpolate-size: allow-keywords; }

dialog:not([data-motion])[open] { animation: d24-window-in 200ms ease-out; }
dialog:not([data-motion])[open]::backdrop { animation: d24-fade-in 200ms ease-out; }
dialog:not([data-motion])[data-state='closing'] {
  opacity: 0;
  transform: scale(0.96);
  transition: opacity 160ms ease-in, transform 160ms ease-in;
}
dialog:not([data-motion])[data-state='closing']::backdrop {
  opacity: 0;
  transition: opacity 160ms ease-in;
}
@media (max-width: 767.98px) {
  dialog[data-sheet][open] { animation: d24-sheet-in 240ms ease-out; }
  dialog[data-sheet][data-state='closing'] {
    opacity: 1;
    transform: translateY(100%);
    transition: transform 200ms ease-in;
  }
}
@keyframes d24-sheet-in { from { transform: translateY(100%); } }
@keyframes d24-window-in { from { opacity: 0; transform: scale(0.96); } }
@keyframes d24-fade-in { from { opacity: 0; } }

dialog[data-motion] {
  transition: transform 200ms ease-in, overlay 200ms ease-in allow-discrete,
    display 200ms ease-in allow-discrete;
}
dialog[data-motion='drawer'] { transform: translateX(-100%); }
dialog[data-motion='sheet'] { overflow: clip; }
dialog[data-motion='sheet'] > :first-child {
  transform: translateY(100%);
  transition: transform 200ms ease-in;
}
dialog[data-motion][open], dialog[data-motion='sheet'][open] > :first-child {
  transform: none;
  transition-duration: 240ms;
  transition-timing-function: ease-out;
}
@starting-style {
  dialog[data-motion='drawer'][open] { transform: translateX(-100%); }
  dialog[data-motion='sheet'][open] > :first-child { transform: translateY(100%); }
}
dialog[data-motion]::backdrop {
  opacity: 0;
  transition: opacity 200ms ease-in, overlay 200ms ease-in allow-discrete,
    display 200ms ease-in allow-discrete;
}
dialog[data-motion][open]::backdrop { opacity: 1; transition-timing-function: ease-out; }
@starting-style { dialog[data-motion][open]::backdrop { opacity: 0; } }

[data-motion='menu'] {
  transition: opacity 150ms ease-out, transform 150ms ease-out,
    display 150ms ease-out allow-discrete;
}
[data-motion='menu'][data-state='closed'] { opacity: 0; transform: translateY(-4px); }
@starting-style {
  [data-motion='menu'][data-state='open'] { opacity: 0; transform: translateY(-4px); }
}

[data-motion='popover'] {
  opacity: 0;
  transform: translateY(-4px);
  transition: opacity 150ms ease-out, transform 150ms ease-out,
    overlay 150ms ease-out allow-discrete, display 150ms ease-out allow-discrete;
}
[data-motion='popover']:popover-open { opacity: 1; transform: none; }
@starting-style {
  [data-motion='popover']:popover-open { opacity: 0; transform: translateY(-4px); }
}

[data-motion='toast'][data-state='closing'] { opacity: 0; transition: opacity 150ms ease-in; }

/* min-height: in a column of a flexbox it would be kept as high as what is in it, and jump. */
[data-motion='expand'] {
  min-height: 0;
  overflow: clip;
  transition: height 200ms ease-out, display 200ms ease-out allow-discrete;
}
[data-motion='expand'][data-state='closed'] { height: 0; }
@starting-style { [data-motion='expand'][data-state='open'] { height: 0; } }
details[data-motion='details']::details-content {
  height: 0;
  overflow: clip;
  transition: height 200ms ease-out, content-visibility 200ms ease-out allow-discrete;
}
details[data-motion='details'][open]::details-content { height: auto; }
[data-motion='grow'] { min-height: 0; overflow: clip; transition: height 200ms ease-out; }
/* --grow-from: the room of a button that went away as it came, so that the page does not get
   shorter first and move (32:26390). */
@starting-style { [data-motion='grow'] { height: var(--grow-from, 0px); } }

@media (prefers-reduced-motion: reduce) {
  dialog:not([data-motion])[open], dialog:not([data-motion])[open]::backdrop { animation: d24-fade-in 100ms ease-out; }
  dialog:not([data-motion])[data-state='closing'] { opacity: 0; transform: none; transition: opacity 100ms ease-in; }
  dialog:not([data-motion])[data-state='closing']::backdrop { transition: opacity 100ms ease-in; }
  dialog[data-motion] {
    transform: none;
    opacity: 0;
    transition: opacity 100ms, overlay 100ms allow-discrete, display 100ms allow-discrete;
  }
  dialog[data-motion][open] { transform: none; opacity: 1; transition-duration: 100ms; }
  dialog[data-motion='sheet'] > :first-child { transform: none; transition: none; }
  dialog[data-motion]::backdrop {
    transition: opacity 100ms, overlay 100ms allow-discrete, display 100ms allow-discrete;
  }
  [data-motion='menu'] { transition: opacity 100ms, display 100ms allow-discrete; }
  [data-motion='menu'][data-state='closed'] { transform: none; }
  [data-motion='popover'] {
    transform: none;
    transition: opacity 100ms, overlay 100ms allow-discrete, display 100ms allow-discrete;
  }
  [data-motion='toast'] { animation-name: d24-toast-fade !important; }
  [data-motion='toast'][data-tone='danger'] { animation: d24-fade-in 100ms ease-out !important; }
  [data-motion='toast'][data-state='closing'] { transition: opacity 100ms ease-in; }
  [data-motion='expand'] { transition: opacity 100ms, display 100ms allow-discrete; }
  [data-motion='expand'][data-state='closed'] { height: auto; opacity: 0; }
  details[data-motion='details']::details-content {
    height: auto;
    opacity: 0;
    transition: opacity 100ms, content-visibility 100ms allow-discrete;
  }
  details[data-motion='details'][open]::details-content { opacity: 1; }
  [data-motion='grow'] { transition: opacity 100ms; }
  @starting-style {
    dialog[data-motion][open] { transform: none; opacity: 0; }
    dialog[data-motion='sheet'][open] > :first-child { transform: none; }
    [data-motion='menu'][data-state='open'] { transform: none; }
    [data-motion='popover']:popover-open { transform: none; }
    [data-motion='expand'][data-state='open'] { height: auto; opacity: 0; }
    [data-motion='grow'] { height: auto; opacity: 0; }
  }
}
@keyframes d24-toast-fade {
  0% { opacity: 0; }
  2.5% { opacity: 1; }
  97.5% { opacity: 1; }
  100% { opacity: 0; visibility: hidden; }
}
`

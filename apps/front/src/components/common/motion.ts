/**
 * How things come and go (움직임 명세 32:26392, 지침 COMMON-MOTION-20261222):
 * - 창: opacity 0→1 and scale 0.96→1 in 200ms; closing 160ms (leave.ts closeDialog).
 * - 휴대폰 메뉴 from the left, 아래 시트 from the bottom: in 240ms ease-out, out 200ms ease-in;
 *   the dark behind them fades over 200ms.
 * - 계정 메뉴: opacity and 4px from above, 150ms. Native selects are left to the browser.
 * - 토스트: 8px up in 200ms, gone in 150ms (Toast.tsx keyframes; ✕ through leave.ts).
 * - 펼침 영역 (날짜별 표, 고급 설정, 확인 기록 더 보기): height over 200ms.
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
@keyframes d24-window-in { from { opacity: 0; transform: scale(0.96); } }
@keyframes d24-fade-in { from { opacity: 0; } }

dialog[data-motion] {
  transition: transform 200ms ease-in, overlay 200ms ease-in allow-discrete,
    display 200ms ease-in allow-discrete;
}
dialog[data-motion='drawer'] { transform: translateX(-100%); }
dialog[data-motion='sheet'] { transform: translateY(100%); }
dialog[data-motion][open] {
  transform: none;
  transition-duration: 240ms;
  transition-timing-function: ease-out;
}
@starting-style {
  dialog[data-motion='drawer'][open] { transform: translateX(-100%); }
  dialog[data-motion='sheet'][open] { transform: translateY(100%); }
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

[data-motion='toast'][data-state='closing'] { opacity: 0; transition: opacity 150ms ease-in; }

[data-motion='expand'] {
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
[data-motion='grow'] { overflow: clip; transition: height 200ms ease-out; }
@starting-style { [data-motion='grow'] { height: 0; } }

@media (prefers-reduced-motion: reduce) {
  dialog:not([data-motion])[open], dialog[open]::backdrop { animation: d24-fade-in 100ms ease-out; }
  dialog:not([data-motion])[data-state='closing'] { transform: none; transition: opacity 100ms ease-in; }
  dialog:not([data-motion])[data-state='closing']::backdrop { transition: opacity 100ms ease-in; }
  dialog[data-motion] {
    transform: none;
    opacity: 0;
    transition: opacity 100ms, overlay 100ms allow-discrete, display 100ms allow-discrete;
  }
  dialog[data-motion][open] { transform: none; opacity: 1; }
  dialog[data-motion]::backdrop {
    transition: opacity 100ms, overlay 100ms allow-discrete, display 100ms allow-discrete;
  }
  [data-motion='menu'] { transition: opacity 100ms, display 100ms allow-discrete; }
  [data-motion='menu'][data-state='closed'] { transform: none; }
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
    [data-motion='menu'][data-state='open'] { transform: none; }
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

/**
 * How windows, the mobile menu, the mobile sheet and the account menu come and go (대표 지적 02:01:
 * the mobile menu appeared with no movement). The design has no motion for them yet, so these are
 * the app's defaults, to be checked with the designer: a window 180ms fade and grow, the mobile
 * menu 240ms from the left, the mobile sheet 240ms from the bottom, the account menu 140ms. The
 * menu and the sheet also leave the way they came; with reduced motion nothing moves.
 *
 * Plain CSS in the root layout: devup-ui has no way to write @starting-style or @keyframes on
 * [open] and ::backdrop.
 */
export const MOTION_CSS = `
dialog[open] { animation: d24-window-in 180ms ease-out; }
dialog[open]::backdrop { animation: d24-fade-in 180ms ease-out; }
@keyframes d24-window-in { from { opacity: 0; transform: scale(0.96); } }
@keyframes d24-fade-in { from { opacity: 0; } }

dialog[data-motion='drawer'], dialog[data-motion='sheet'] {
  animation: none;
  transition: transform 240ms ease-out, overlay 240ms ease-out allow-discrete,
    display 240ms ease-out allow-discrete;
}
dialog[data-motion='drawer'] { transform: translateX(-100%); }
dialog[data-motion='sheet'] { transform: translateY(100%); }
dialog[data-motion][open] { transform: none; }
@starting-style {
  dialog[data-motion='drawer'][open] { transform: translateX(-100%); }
  dialog[data-motion='sheet'][open] { transform: translateY(100%); }
}
dialog[data-motion]::backdrop {
  animation: none;
  opacity: 0;
  transition: opacity 240ms ease-out, overlay 240ms ease-out allow-discrete,
    display 240ms ease-out allow-discrete;
}
dialog[data-motion][open]::backdrop { opacity: 1; }
@starting-style { dialog[data-motion][open]::backdrop { opacity: 0; } }

[data-motion='menu'] {
  transform-origin: top right;
  transition: opacity 140ms ease-out, transform 140ms ease-out,
    display 140ms ease-out allow-discrete;
}
[data-motion='menu'][data-state='closed'] { opacity: 0; transform: translateY(-4px) scale(0.98); }
@starting-style {
  [data-motion='menu'][data-state='open'] { opacity: 0; transform: translateY(-4px) scale(0.98); }
}

@media (prefers-reduced-motion: reduce) {
  dialog, dialog::backdrop, [data-motion], [data-motion]::backdrop {
    animation: none !important;
    transition: none !important;
  }
}
`

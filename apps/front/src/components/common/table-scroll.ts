/**
 * The kept columns (a <table>, or rows of boxes marked data-row as in 장애 공지): sticky, over the cells that slide under them, in their row's colour (a row
 * that turns grey on hover keeps its first cell grey with it). Plain CSS in the root layout:
 * devup-ui cannot reach every first cell of a table from the box around it. With `end`, the
 * last cell (the row's ⋯) is kept on the right too and carries the 32px fade on its left.
 */
export const TABLE_SCROLL_CSS = `
:where([data-table-scroll] tbody tr) { background-color: var(--surface); }
:where([data-table-scroll] thead tr) { background-color: inherit; }
:where([data-table-scroll] [data-row]) { background-color: var(--surface); }
[data-table-scroll] tr > :first-child:not([colspan]),
[data-table-scroll] [data-row] > :first-child,
[data-table-scroll][data-sticky-second] tr > :nth-child(2):not([colspan]) {
  position: sticky;
  left: 0;
  z-index: 1;
  background-color: inherit;
}
[data-table-scroll][data-sticky-second='56'] tr > :nth-child(2):not([colspan]) { left: 56px; }
[data-table-scroll][data-sticky-second='96'] tr > :nth-child(2):not([colspan]) { left: 96px; }
[data-table-scroll][data-sticky-end] tr > :last-child:not([colspan]),
[data-table-scroll][data-sticky-end] [data-row] > :last-child {
  position: sticky;
  right: 0;
  z-index: 1;
  background-color: inherit;
}
[data-table-scroll][data-sticky-end][data-more] tbody tr > :last-child:not([colspan])::before,
[data-table-scroll][data-sticky-end][data-more] [data-row]:not([aria-hidden]) > :last-child::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: -32px;
  width: 32px;
  background: linear-gradient(to right, transparent, var(--surface) 66%);
  pointer-events: none;
}
`

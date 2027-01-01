import type { MouseEvent, PointerEvent } from 'react'

import { closeDialog } from './leave'

/** Windows whose last press began inside them. */
const beganInside = new WeakSet<Element>()

/** The dimmed page around a window belongs to its dialog element, and so does its own padding. */
function onDim(event: MouseEvent<HTMLElement>): boolean {
  const dialog = event.currentTarget
  if (event.target !== dialog) return false
  // The dialog of a sheet covers the page; the panel that shows is an element in it.
  if (dialog.dataset.motion === 'sheet') return true
  const box = dialog.getBoundingClientRect()
  return !(
    event.clientX >= box.left &&
    event.clientX < box.right &&
    event.clientY >= box.top &&
    event.clientY < box.bottom
  )
}

/** onPointerDown of every window: where the press began. */
export function pressBegins(event: PointerEvent<HTMLElement>): void {
  if (onDim(event)) beganInside.delete(event.currentTarget)
  else beganInside.add(event.currentTarget)
}

/**
 * onClick of every window: a press that began and ended on the dimmed page closes it, as ✕ and Esc
 * do. Not one that began inside: text selected up to past the edge is let go outside.
 */
export function pressedOutside(event: MouseEvent<HTMLElement>): boolean {
  return !beganInside.has(event.currentTarget) && onDim(event)
}

/** onClick of a window with nothing to ask first. */
export function outsideDialog(event: MouseEvent<HTMLDialogElement>): void {
  if (pressedOutside(event)) closeDialog(event.currentTarget)
}

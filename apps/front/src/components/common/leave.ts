import type { SyntheticEvent } from 'react'

/**
 * Things that go away with a movement (움직임 명세 32:26392): the element gets
 * data-state="closing", MOTION_CSS gives that state its transition (창 160ms, 토스트 150ms,
 * 동작 줄이기 100ms), and `done` runs when it has played. With no transition — the page has no
 * motion styles, as under the unit tests — `done` runs at once. A second press while it is
 * leaving does nothing.
 */
export function leave(element: HTMLElement, done: () => void): void {
  if (element.dataset.state === 'closing') return
  element.dataset.state = 'closing'
  const wait = longest(getComputedStyle(element).transitionDuration)
  if (wait > 0) setTimeout(done, wait)
  else done()
}

/**
 * Closes a window after its closing movement, then runs `after`. The closing state is cleared
 * once it is shut, so the next showModal plays the opening movement from the start.
 */
export function closeDialog(
  dialog: HTMLDialogElement | null,
  after?: () => void,
): void {
  if (!dialog) return after?.()
  leave(dialog, () => {
    dialog.close()
    delete dialog.dataset.state
    after?.()
  })
}

/** Esc on a window: the same closing movement as its ✕ instead of the browser's instant close. */
export function escapeDialog(event: SyntheticEvent<HTMLDialogElement>): void {
  event.preventDefault()
  closeDialog(event.currentTarget)
}

/** The longest of a computed transition-duration list ("0.16s, 160ms") in milliseconds. */
export function longest(durations: string): number {
  return Math.max(
    0,
    ...durations.split(',').map((part) => {
      const value = Number.parseFloat(part)
      if (Number.isNaN(value)) return 0
      return part.trim().endsWith('ms') ? value : value * 1000
    }),
  )
}

import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'

import { closeDialog, escapeDialog, leave, longest } from '../leave'

describe('leave', () => {
  it('reads the longest closing transition in milliseconds', () => {
    expect(longest('0.16s, 160ms')).toBe(160)
    expect(longest('0.2s, 100ms')).toBe(200)
    expect(longest('0s')).toBe(0)
    // No motion styles on the page (the unit tests): nothing to wait for.
    expect(longest('')).toBe(0)
  })

  it('goes at once without a transition, and once only', () => {
    const box = document.createElement('div')
    const done = mock(() => {})
    leave(box, done)
    expect(box.dataset.state).toBe('closing')
    expect(done).toHaveBeenCalledTimes(1)
    leave(box, done)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('waits for the closing movement to play', async () => {
    const box = document.createElement('div')
    box.style.transitionDuration = '30ms'
    document.body.append(box)
    const done = mock(() => {})
    leave(box, done)
    expect(done).not.toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(done).toHaveBeenCalledTimes(1)
    box.remove()
  })

  it('shuts a window, clears the closing state for the next opening, then goes on', () => {
    const dialog = document.createElement('dialog')
    document.body.append(dialog)
    dialog.showModal()
    const after = mock(() => {})
    closeDialog(dialog, after)
    expect(dialog.open).toBe(false)
    expect(dialog.dataset.state).toBeUndefined()
    expect(after).toHaveBeenCalledTimes(1)

    dialog.showModal()
    closeDialog(dialog)
    expect(dialog.open).toBe(false)

    const without = mock(() => {})
    closeDialog(null, without)
    expect(without).toHaveBeenCalledTimes(1)
    closeDialog(null)
    dialog.remove()
  })

  it('closes on Esc with the same movement instead of the browser closing it', () => {
    const { container } = render(
      <dialog onCancel={escapeDialog}>
        <p>창</p>
      </dialog>,
    )
    const dialog = container.querySelector('dialog')
    dialog?.showModal()
    const cancel = new Event('cancel', { cancelable: true })
    if (dialog) fireEvent(dialog, cancel)
    expect(cancel.defaultPrevented).toBe(true)
    expect(dialog?.open).toBe(false)
  })
})

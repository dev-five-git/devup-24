import { afterEach, describe, expect, it, mock } from 'bun:test'
import { cleanup, render } from 'bun-test-env-dom'

const { AddedFocus } = await import('../AddedFocus')

afterEach(cleanup)

const list = (presses: number, all = 25, links = false) => {
  const shown = Math.min(all, 10 * presses)
  return (
    <AddedFocus
      button={all > shown}
      first={10 * (presses - 1)}
      presses={presses}
    >
      <ul>
        {Array.from({ length: shown }, (_, i) => (
          <li key={i} data-line>
            {links ? <a href={`/${i}`}>{`줄 ${i}`}</a> : `줄 ${i}`}
          </li>
        ))}
      </ul>
      {all > shown && <button type="button">더 보기</button>}
    </AddedFocus>
  )
}
const button = (container: HTMLElement) =>
  container.querySelector('button') as HTMLElement
const focused = () => document.activeElement as HTMLElement

describe('AddedFocus (32:26390)', () => {
  it('stays on the button while it is there, then goes to the first new line', () => {
    const { container, rerender } = render(list(1))
    button(container).focus()
    rerender(list(2))
    expect(focused()).toBe(button(container))
    const focus = mock(HTMLElement.prototype.focus)
    const own = HTMLElement.prototype.focus
    HTMLElement.prototype.focus = focus
    try {
      rerender(list(3))
    } finally {
      HTMLElement.prototype.focus = own
    }
    expect(focused().textContent).toBe('줄 20')
    // The page stays where it is.
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]])
  })

  it('takes the link of a line that is one', () => {
    const { rerender } = render(list(2, 25, true))
    rerender(list(3, 25, true))
    expect(focused().getAttribute('href')).toBe('/20')
  })

  it('leaves the focus alone when opened at the end, and when lines come by themselves', () => {
    const { rerender } = render(list(3))
    expect(focused()).toBe(document.body)
    rerender(list(3, 26))
    expect(focused()).toBe(document.body)
  })

  it('leaves the focus alone when going back to fewer', () => {
    const { rerender } = render(list(3, 30))
    rerender(list(1, 10))
    expect(focused()).toBe(document.body)
  })
})

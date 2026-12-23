import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { FirstReason } from '../FirstReason'

const REASON =
  '첫 실패 이유: 값이 다름 · 실제 v=spf1 include:_spf.example.com ~all'

/** What the browser would have measured of the folded text. */
let whole = 0
let resized = () => {}
const Observer = globalThis.ResizeObserver
const NAMES = ['scrollHeight', 'clientHeight'] as const
const before = NAMES.map((name) =>
  Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
)

beforeAll(() => {
  const heights = { clientHeight: () => 60, scrollHeight: () => whole }
  for (const name of NAMES)
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get: heights[name],
    })
  globalThis.ResizeObserver = class {
    constructor(look: () => void) {
      resized = look
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})
afterAll(() => {
  NAMES.forEach((name, i) => {
    const was = before[i]
    if (was) Object.defineProperty(HTMLElement.prototype, name, was)
    else Reflect.deleteProperty(HTMLElement.prototype, name)
  })
  globalThis.ResizeObserver = Observer
})

describe('첫 실패 이유 (명세 31:57640)', () => {
  it('is only text while it fits in three lines', () => {
    whole = 60
    const { container } = render(<FirstReason>{REASON}</FirstReason>)
    expect(container.textContent).toBe(REASON)
    expect(container.querySelector('button')).toBeNull()
    // The window became narrower.
    whole = 80
    act(() => resized())
    expect(container.querySelector('button')?.textContent).toBe('모두 보기')
  })

  it('opens in place, and folds again', () => {
    whole = 540
    const { container } = render(<FirstReason>{REASON}</FirstReason>)
    const button = container.querySelector('button') as HTMLElement
    const text = document.getElementById(
      button.getAttribute('aria-controls') as string,
    )
    expect(text?.textContent).toBe(REASON)
    const folded = text?.className
    expect(button.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(button)
    expect(button.textContent).toBe('접기')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(text?.className).not.toBe(folded)
    fireEvent.click(button)
    expect(button.textContent).toBe('모두 보기')
    expect(text?.className).toBe(folded)
  })
})

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, render } from 'bun-test-env-dom'
import { renderToString } from 'react-dom/server'

import {
  PLAIN_HEADER,
  WAIT_FOR_HEADER,
  WAIT_SECONDS_HEADER,
} from '@/lib/visitor-headers'

import { requestHeaders } from '../../../../../test-preload'

// Every name the screens use: Bun 1.5 drops the ones a second mock leaves out.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: mock().mockReturnValue('/'),
  useRouter: mock().mockReturnValue({ push: mock(), refresh: mock() }),
  useSearchParams: mock().mockReturnValue(new URLSearchParams()),
}))

const page = await import('../../../../app/status-wait/page')

/** The page the guard sends a visitor to. */
const sent = async (path: string, seconds: number) => {
  requestHeaders.set(WAIT_SECONDS_HEADER, String(seconds))
  requestHeaders.set(WAIT_FOR_HEADER, path)
  return page.default()
}
afterEach(() => {
  requestHeaders.delete(WAIT_SECONDS_HEADER)
  requestHeaders.delete(WAIT_FOR_HEADER)
})
const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim()

describe('/status-wait (09-6-3)', () => {
  let tick: () => void = () => undefined
  let now = 1_000_000
  let restore: { mockRestore: () => void }[] = []
  beforeEach(() => {
    now = 1_000_000
    restore = [
      spyOn(Date, 'now').mockImplementation(() => now),
      spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => void) => {
        tick = fn
        return 9
      }) as never),
      spyOn(globalThis, 'clearInterval').mockImplementation(() => undefined),
      spyOn(window.location, 'reload').mockImplementation(() => undefined),
    ]
  })
  afterEach(() => restore.forEach((spy) => spy.mockRestore()))

  const wait = (seconds: number) =>
    act(async () => {
      now += seconds * 1000
      tick()
    })

  it('says Powered by Devup24 unless the page of that domain hides it', async () => {
    const { container, rerender } = render(await sent('/status/a', 42))
    expect(text(container.querySelector('footer'))).toContain('Powered by')
    requestHeaders.set(PLAIN_HEADER, '1')
    rerender(await sent('/status/a', 42))
    requestHeaders.delete(PLAIN_HEADER)
    expect(container.querySelector('footer')).toBeNull()
  })

  it('counts down by the clock and opens the same address again at 0', async () => {
    const { container, unmount } = render(await sent('/status/a', 42))
    const main = container.querySelector('main')
    expect(text(main?.querySelector('h1'))).toBe('잠시 후 다시 열어 주세요')
    expect(text(main)).toContain(
      '요청이 많아 잠시 멈췄습니다. 42초 뒤에 저절로 다시 열립니다.',
    )
    expect(main?.querySelector('a')).toBeNull()
    // Read once: nothing here announces a change.
    expect(container.querySelector('[aria-live], [role], output')).toBeNull()

    await wait(1)
    expect(text(main)).toContain('41초 뒤에')
    // A tab in the background ticks late.
    await wait(30)
    expect(text(main)).toContain('11초 뒤에')
    expect(window.location.reload).not.toHaveBeenCalled()
    await wait(20)
    expect(text(main)).toContain('0초 뒤에')
    expect(window.location.reload).toHaveBeenCalledTimes(1)
    unmount()
    expect(clearInterval).toHaveBeenCalledWith(9)
  })

  it('sends the same screen first, and a still number with a link in noscript (09-6-4)', async () => {
    const html = renderToString(await sent('/status/a?x=1', 42))
    const [before, inside] = html.split('<noscript>')
    // What a browser with scripts shows does not change as the page starts.
    expect(before).toContain('42초 뒤에 저절로 다시 열립니다.')
    expect(before).not.toContain('다시 열기')
    expect(inside).toContain('#reopens{display:none}')
    expect(inside).toContain('42초 뒤에 다시 열 수 있습니다.')
    expect(inside).toContain('href="/status/a?x=1"')
    expect(before).toContain('id="reopens"')
  })
})

describe('/status-wait', () => {
  it('has its title, and links home when the guard names no address', async () => {
    expect(page.metadata.title).toEqual({
      absolute: '잠시 후 다시 열어 주세요',
    })
    requestHeaders.set(WAIT_SECONDS_HEADER, '42')
    expect(renderToString(await page.default())).toContain('href="/"')
  })

  it('does not exist when opened by its own address', async () => {
    expect(page.default()).rejects.toThrow('notFound')
  })
})

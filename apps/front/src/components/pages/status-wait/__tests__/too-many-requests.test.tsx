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

import { WAIT_FOR_HEADER, WAIT_SECONDS_HEADER } from '@/lib/visitor'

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

const { TooManyRequests } = await import('../TooManyRequests')
const page = await import('../../../../app/status-wait/page')

const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim()

describe('TooManyRequests (09-6-3)', () => {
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

  it('counts down by the clock and opens the same address again at 0', async () => {
    const { container, unmount } = render(
      <TooManyRequests path="/status/a" seconds={42} />,
    )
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

  it('sends the same screen first, and a still number with a link in noscript (09-6-4)', () => {
    const html = renderToString(
      <TooManyRequests path="/status/a?x=1" seconds={42} />,
    )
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
  afterEach(() => {
    requestHeaders.delete(WAIT_SECONDS_HEADER)
    requestHeaders.delete(WAIT_FOR_HEADER)
  })

  it('has its title and takes the seconds and address from the guard', async () => {
    expect(page.metadata.title).toEqual({
      absolute: '잠시 후 다시 열어 주세요',
    })
    requestHeaders.set(WAIT_SECONDS_HEADER, '42')
    requestHeaders.set(WAIT_FOR_HEADER, '/status/a')
    const element = await page.default()
    expect(element.props).toEqual({ path: '/status/a', seconds: 42 })
    requestHeaders.delete(WAIT_FOR_HEADER)
    expect((await page.default()).props.path).toBe('/')
  })

  it('does not exist when opened by its own address', async () => {
    expect(page.default()).rejects.toThrow('notFound')
  })
})

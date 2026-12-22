import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
  setSystemTime,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { Link } from '@/components/common/Link'

import { FakeEventSource } from '../../../../test-preload'

const refresh = mock()
// Same exports as every other next/navigation mock (Bun patches a mocked module in place).
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/',
  useRouter: () => ({ refresh }),
}))

const { LiveStatus, MOVE_MS, REFRESH_DELAY_MS, RETRY_MS } =
  await import('../LiveStatus')
const { LiveBadge } = await import('../LiveBadge')
const { ConnectionBanner } = await import('../ConnectionBanner')

function screen() {
  return render(
    <LiveStatus timezone="Asia/Seoul">
      <header>
        <LiveBadge />
      </header>
      <main>
        <ConnectionBanner />
      </main>
    </LiveStatus>,
  )
}

const latest = () => FakeEventSource.instances.at(-1) as FakeEventSource

beforeEach(() => {
  FakeEventSource.instances.length = 0
  refresh.mockClear()
  setSystemTime(new Date('2026-12-21T05:00:00Z'))
})
// A spied setTimeout looks like Jest fake timers to Testing Library; put it back even when a
// test fails half way, or every later test that waits (SelectionScope) breaks.
let timers: { mockRestore: () => void } | undefined
afterEach(() => {
  setSystemTime()
  timers?.mockRestore()
  timers = undefined
})

const banner = (c: HTMLElement) =>
  [...c.querySelectorAll('main > div')].find((el) =>
    el.textContent?.startsWith('연결이 끊겼습니다'),
  )
const said = (c: HTMLElement) => c.querySelector('output')?.textContent

describe('LiveStatus', () => {
  it('shows 실시간 and no banner while connected', () => {
    const { container } = screen()
    expect(latest().url).toBe('/api/stream')
    act(() => latest().emit('open'))
    expect(container.querySelector('header')?.textContent).toBe('실시간')
    expect(banner(container)).toBeUndefined()
    expect(said(container)).toBe('')
    expect(container).toMatchSnapshot()
  })

  it('re-renders the page once for a burst of checks', async () => {
    screen()
    act(() => {
      latest().emit('check')
      latest().emit('check')
    })
    expect(refresh).not.toHaveBeenCalled()
    await act(async () => {
      await new Promise((r) => setTimeout(r, REFRESH_DELAY_MS + 50))
    })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  describe('while a page may be on its way', () => {
    beforeEach(() => {
      jest.useFakeTimers()
    })
    afterEach(() => {
      jest.useRealTimers()
    })

    function pressed(press: (root: HTMLElement) => void) {
      const { container } = render(
        <LiveStatus timezone="Asia/Seoul">
          <Link href="/settings" onClick={(e) => e.preventDefault()}>
            설정
          </Link>
          <form onSubmit={(e) => e.preventDefault()}>
            <button type="submit">저장</button>
          </form>
          <p>글</p>
        </LiveStatus>,
      )
      act(() => latest().emit('check'))
      jest.advanceTimersByTime(REFRESH_DELAY_MS - 1)
      press(container)
    }
    let moves = 0
    const get = (root: HTMLElement, name: string) =>
      root.querySelector(name) as HTMLElement

    it.each([
      ['a link', (root: HTMLElement) => fireEvent.click(get(root, 'a'))],
      ['a button', (root: HTMLElement) => fireEvent.click(get(root, 'button'))],
      ['a form', (root: HTMLElement) => fireEvent.submit(get(root, 'form'))],
    ])('waits for the page %s opens', (_, press) => {
      pressed(press)
      jest.advanceTimersByTime(1000)
      expect(refresh).not.toHaveBeenCalled()
      // about:blank here has no path to change.
      window.location.hash = `opened-${moves++}`
      jest.advanceTimersByTime(100)
      expect(refresh).toHaveBeenCalledTimes(1)
    })

    it('waits four seconds at most, however often it is pressed', () => {
      pressed((root) => {
        for (let i = 0; i < 4; i++) {
          fireEvent.click(get(root, 'button'))
          jest.advanceTimersByTime(MOVE_MS / 4)
          expect(refresh).not.toHaveBeenCalled()
        }
      })
      jest.advanceTimersByTime(100)
      expect(refresh).toHaveBeenCalledTimes(1)
    })

    it('does not wait for a button pressed long before', () => {
      pressed((root) => fireEvent.click(get(root, 'button')))
      jest.advanceTimersByTime(MOVE_MS + 100)
      expect(refresh).toHaveBeenCalledTimes(1)
      act(() => latest().emit('check'))
      jest.advanceTimersByTime(REFRESH_DELAY_MS)
      expect(refresh).toHaveBeenCalledTimes(2)
    })

    it('does not wait for a press that opens nothing', () => {
      pressed((root) => fireEvent.click(get(root, 'p')))
      jest.advanceTimersByTime(1)
      expect(refresh).toHaveBeenCalledTimes(1)
    })
  })

  it('shows SCR-03-7 when the stream drops, keeps 마지막 갱신 through failed retries', () => {
    const spy = spyOn(globalThis, 'setTimeout')
    timers = spy
    const { container } = screen()
    act(() => latest().emit('open'))
    setSystemTime(new Date('2026-12-21T05:03:00Z'))
    act(() => latest().emit('error'))
    expect(latest().closed).toBe(true)
    expect(container.querySelector('header')?.textContent).toBe('연결 끊김')
    expect(said(container)).toBe('연결이 끊겼습니다. 다시 연결하는 중입니다.')
    expect(banner(container)?.textContent).toBe(
      '연결이 끊겼습니다. 다시 연결하는 중입니다.마지막 갱신 14:00 · 30초마다 저절로 다시 연결합니다.지금 다시 연결',
    )
    expect(banner(container)).toMatchSnapshot()
    const retry = spy.mock.calls.find(
      (call) => call[1] === RETRY_MS,
    )?.[0] as () => void
    spy.mockRestore()
    act(() => retry())
    expect(FakeEventSource.instances).toHaveLength(2)
    const button = banner(container)?.querySelector(
      'button',
    ) as HTMLButtonElement
    expect(button.textContent).toBe('연결하는 중…')
    expect(button.disabled).toBe(true)
    setSystemTime(new Date('2026-12-21T05:04:00Z'))
    act(() => latest().emit('error'))
    expect(banner(container)?.textContent).toContain('마지막 갱신 14:00')
    expect(banner(container)?.querySelector('button')?.textContent).toBe(
      '지금 다시 연결',
    )
    expect(said(container)).toBe('연결이 끊겼습니다. 다시 연결하는 중입니다.')
  })

  it('reconnects with 지금 다시 연결, catches up and says so once', () => {
    const { container } = screen()
    act(() => latest().emit('error'))
    const button = banner(container)?.querySelector(
      'button',
    ) as HTMLButtonElement
    fireEvent.click(button)
    expect(FakeEventSource.instances).toHaveLength(2)
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe('연결하는 중…')
    act(() => latest().emit('open'))
    expect(banner(container)).toBeUndefined()
    expect(container.querySelector('header')?.textContent).toBe('실시간')
    expect(said(container)).toBe('다시 연결했습니다')
    expect(refresh).toHaveBeenCalledTimes(1)
    // A later open on a healthy stream neither refreshes nor announces again.
    act(() => latest().emit('open'))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('closes the stream when the screen goes away', () => {
    const view = screen()
    const source = latest()
    view.unmount()
    expect(source.closed).toBe(true)
  })

  it('reads as connected outside the provider', () => {
    const { container } = render(<LiveBadge />)
    expect(container.textContent).toBe('실시간')
    expect(render(<ConnectionBanner />).container.innerHTML).toBe('')
  })
})

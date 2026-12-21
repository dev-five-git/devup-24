import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { FakeEventSource } from '../../../../test-preload'

const refresh = mock()
// Same exports as every other next/navigation mock (Bun patches a mocked module in place).
mock.module('next/navigation', () => ({
  redirect: mock(),
  usePathname: () => '/',
  useRouter: () => ({ refresh }),
}))

const { LiveStatus, REFRESH_DELAY_MS, RETRY_MS } = await import('../LiveStatus')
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
afterEach(() => setSystemTime())

describe('LiveStatus', () => {
  it('shows 실시간 and no banner while connected', () => {
    const { container } = screen()
    expect(latest().url).toBe('/api/stream')
    act(() => latest().emit('open'))
    expect(container.querySelector('header')?.textContent).toBe('실시간')
    expect(container.querySelector('[role="alert"]')).toBeNull()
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

  it('shows SCR-03-7 when the stream drops and retries after 30 seconds', () => {
    const timers = spyOn(globalThis, 'setTimeout')
    const { container } = screen()
    act(() => latest().emit('open'))
    setSystemTime(new Date('2026-12-21T05:03:00Z'))
    act(() => latest().emit('error'))
    expect(latest().closed).toBe(true)
    expect(container.querySelector('header')?.textContent).toBe('연결 끊김')
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '연결이 끊겼습니다. 다시 연결하는 중입니다.마지막 갱신 14:00 · 30초마다 저절로 다시 연결합니다.지금 다시 연결',
    )
    expect(container.querySelector('[role="alert"]')).toMatchSnapshot()
    const retry = timers.mock.calls.find(
      (call) => call[1] === RETRY_MS,
    )?.[0] as () => void
    timers.mockRestore()
    act(() => retry())
    expect(FakeEventSource.instances).toHaveLength(2)
    act(() => latest().emit('open'))
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('reconnects at once with 지금 다시 연결, dating the screen from its first render', () => {
    const { container } = screen()
    setSystemTime(new Date('2026-12-21T05:01:00Z'))
    act(() => latest().emit('error'))
    const banner = container.querySelector('[role="alert"]')
    expect(banner?.textContent).toContain('마지막 갱신 14:00 · 30초마다')
    fireEvent.click(banner?.querySelector('button') as HTMLButtonElement)
    expect(FakeEventSource.instances).toHaveLength(2)
    act(() => latest().emit('check'))
    expect(container.querySelector('header')?.textContent).toBe('실시간')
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

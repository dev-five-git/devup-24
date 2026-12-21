import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
} from 'bun:test'
import { render } from 'bun-test-env-dom'

import { events, monitors } from '@/components/dashboard/__tests__/fixtures'

const get = mock()
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({ serverApi: async () => ({ get }) }))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  redirect,
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => undefined }),
}))

const { default: AdminLayout } = await import('../layout')
const { default: DashboardPage } = await import('../page')
const { loadDashboard } = await import('@/lib/dashboard')

const NOW = new Date('2026-12-21T05:10:00Z')
const counts = {
  down: 1,
  maintenance: 0,
  paused: 1,
  pending: 1,
  total: 4,
  up: 1,
}

function serve(data: Record<string, unknown>) {
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}

beforeAll(() => setSystemTime(NOW))
afterAll(() => setSystemTime())
beforeEach(() => {
  get.mockReset()
  redirect.mockClear()
})

describe('AdminLayout', () => {
  it('sends a new install to /setup and others to /login', async () => {
    serve({ '/api/setup': { needsSetup: true } })
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      'redirect:/setup',
    )
    serve({ '/api/setup': { needsSetup: false } })
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      'redirect:/login',
    )
    serve({})
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      'redirect:/login',
    )
  })

  it('wraps the page with the sidebar and open incident count', async () => {
    serve({
      '/api/auth/me': { username: 'admin' },
      '/api/incidents': [{ id: 1 }, { id: 2 }],
    })
    const { container } = render(await AdminLayout({ children: <p>본문</p> }))
    expect(get).toHaveBeenCalledWith('/api/incidents', {
      query: { state: 'open' },
    })
    expect(container.querySelector('aside')).not.toBeNull()
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe(
      '대시보드',
    )
    expect(container.textContent).toContain('장애 이력2')
    expect(container.textContent).toContain('본문')
  })

  it('hides the count without open incidents', async () => {
    serve({ '/api/auth/me': { username: 'admin' } })
    const { container } = render(await AdminLayout({ children: null }))
    expect(container.textContent).toContain('장애 이력')
    expect(container.textContent).not.toContain('장애 이력0')
  })
})

describe('loadDashboard', () => {
  it('falls back when the API has nothing', async () => {
    serve({})
    const data = await loadDashboard()
    expect(data).toEqual({
      counts: { down: 0, paused: 0, pending: 0, total: 0, up: 0 },
      events: [],
      monitors: [],
      servedAt: NOW,
      timezone: 'Asia/Seoul',
      username: '',
      warnings: { delivery: null, probe: null },
    })
    expect(get).toHaveBeenCalledWith('/api/events', { query: { limit: 10 } })
    expect(get).toHaveBeenCalledWith('/api/system/warnings')
  })
})

describe('DashboardPage', () => {
  const api = {
    '/api/auth/me': { username: 'admin' },
    '/api/events': events,
    '/api/monitors': monitors,
    '/api/monitors/counts': counts,
    '/api/settings': { timezone: 'Asia/Seoul' },
  }

  it('renders SCR-03 with API data', async () => {
    serve(api)
    const { container } = render(await DashboardPage({}))
    expect(container.querySelector('h1')?.textContent).toBe('대시보드')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(
      4 + events.length,
    )
    expect(container).toMatchSnapshot()
  })

  it('shows the getting started guide before any monitor exists (SCR-03-2)', async () => {
    serve({ ...api, '/api/events': [], '/api/monitors': [] })
    const { container } = render(await DashboardPage({}))
    expect(container.querySelector('table')).toBeNull()
    expect(container.querySelector('form')).toBeNull()
    expect(container.textContent).toContain('아직 감시하는 대상이 없습니다')
  })

  it('keeps the table and says nothing matched (SCR-03-4)', async () => {
    serve(api)
    const { container } = render(
      await DashboardPage({ searchParams: Promise.resolve({ q: '쇼핑몰' }) }),
    )
    expect(container.textContent).toContain('조건에 맞는 감시 대상이 없습니다')
    expect(
      container
        .querySelector('a[aria-label="검색어 지우기"]')
        ?.getAttribute('href'),
    ).toBe('/')
  })

  it('stacks 감시 서버 인터넷 이상 over 알림 발송 실패 (SCR-03-8)', async () => {
    serve({
      ...api,
      '/api/system/warnings': {
        delivery: {
          alertAt: '2026-12-21T05:03:00Z',
          channelKind: 'slack',
          channelName: 'Slack #장애알림',
          count: 1,
          otherChannels: 0,
        },
        probe: {
          failed: 2,
          monitors: [
            {
              failedAt: '2026-12-21T04:58:00Z',
              id: 1,
              name: 'Golden5 API',
              reason: '시간 초과 30초',
            },
            {
              failedAt: '2026-12-21T04:58:20Z',
              id: 2,
              name: 'Braillify Studio',
              reason: '연결 거부',
            },
          ],
          since: '2026-12-21T04:58:00Z',
          total: 2,
        },
      },
    })
    const { container } = render(await DashboardPage({}))
    // Banners come first in <main>, in the 명세 order; the summary follows.
    const first = [...container.querySelectorAll('main > *')].slice(0, 3)
    expect(first[2].tagName).toBe('SECTION')
    expect(first.slice(0, 2).map((b) => b.textContent)).toEqual([
      '감시 서버의 인터넷 연결을 확인해 주세요13:58부터 외부 대상 2개 중 2개가 함께 실패했습니다. 대상마다 장애 알림을 보내지 않고 이 경고만 보냈습니다.자세히함께 실패한 대상 2개감시 서버의 인터넷이 돌아오면 경고는 저절로 사라집니다.함께 실패한 대상이름실패 시각이유Golden5 API13:58시간 초과 30초Braillify Studio13:58연결 거부닫기',
      '알림 1건을 보내지 못했습니다Slack #장애알림 · 14:03 · 1분 뒤, 5분 뒤 다시 보냈지만 모두 실패했습니다.알림 채널 확인',
    ])
    expect(
      container.querySelector('main a[href="/channels"]')?.textContent,
    ).toBe('알림 채널 확인')
  })

  it('applies the search filter from the address', async () => {
    serve(api)
    const { container } = render(
      await DashboardPage({
        searchParams: Promise.resolve({ status: 'down' }),
      }),
    )
    const names = [...container.querySelectorAll('table')][0].querySelectorAll(
      'tbody tr',
    )
    expect(names).toHaveLength(1)
    expect(names[0].textContent).toContain('Golden5 API')
  })
})

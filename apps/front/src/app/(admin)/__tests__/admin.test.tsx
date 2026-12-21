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
    })
    expect(get).toHaveBeenCalledWith('/api/events', { query: { limit: 10 } })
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

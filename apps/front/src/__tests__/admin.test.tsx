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

import { events, monitors } from '@/components/pages/home/__tests__/fixtures'
import { eventTime } from '@/lib/timezone'

import { version } from '../../package.json'
import { cookieJar, stableIds } from '../../test-preload'

const get = mock()
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({ serverApi: async () => ({ get }) }))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect,
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}))

// After the mocks: AdminHeader → AccountMenu → account.ts needs next/navigation, which only
// exists mocked (a static import ran first and failed when this file ran alone, as on CI).
const { AdminHeader, PAGE_TITLE_ID } =
  await import('@/components/layout/AdminHeader')
const { default: AdminLayout } = await import('@/app/(admin)/layout')
const { default: DashboardPage } = await import('@/app/(admin)/page')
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

  it('starts with 본문으로 건너뛰기 to the page title (계정 메뉴 명세 12:11133)', async () => {
    serve({ '/api/auth/me': { username: 'admin' } })
    const { container } = render(
      <>
        {await AdminLayout({
          children: <AdminHeader title="대시보드" username="admin" />,
        })}
      </>,
    )
    const first = container.querySelector('a, button')
    expect(first?.textContent).toBe('본문으로 건너뛰기')
    expect(first?.getAttribute('href')).toBe('#' + PAGE_TITLE_ID)
    // Before the sidebar, so one Tab passes the whole menu.
    expect(
      first!.compareDocumentPosition(container.querySelector('aside')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const title = container.querySelector('#' + PAGE_TITLE_ID) as HTMLElement
    expect(title.tagName).toBe('H1')
    expect(title.textContent).toBe('대시보드')
    expect(title.tabIndex).toBe(-1)
    title.focus()
    expect(document.activeElement).toBe(title)
    // One id on the screen: the status page editor's 제목 field is page-title.
    expect(container.querySelectorAll('#' + PAGE_TITLE_ID)).toHaveLength(1)
  })

  it('notes a newer release under the menu (SCR-03-10)', async () => {
    serve({
      '/api/auth/me': { username: 'admin' },
      '/api/system/update': { available: true },
    })
    const { container } = render(await AdminLayout({ children: null }))
    expect(container.querySelector('aside')?.textContent).toContain(
      `v${version} · 새 버전 있음`,
    )
    expect(container.querySelector('dialog')?.textContent).toContain(
      `v${version} · 새 버전 있음`,
    )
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
      addressNotice: false,
      counts: {
        down: 0,
        paused: 0,
        pending: 0,
        total: 0,
        unchecked: 0,
        up: 0,
      },
      customers: [],
      events: [],
      monitors: [],
      owners: new Map(),
      servedAt: NOW,
      timezone: 'Asia/Seoul',
      update: { current: '', latest: null, show: false },
      username: '',
      warnings: { delivery: null, probe: null, secrets: null },
    })
    expect(get).toHaveBeenCalledWith('/api/system/update')
    expect(get).toHaveBeenCalledWith('/api/events', { query: { limit: 10 } })
    expect(get).toHaveBeenCalledWith('/api/system/warnings')
  })
})

const customer = (
  id: number,
  name: string,
  timezone: string | null = null,
) => ({
  downCount: 0,
  id,
  monitorCount: 2,
  name,
  statusPageCount: 0,
  timezone,
})

describe('DashboardPage', () => {
  const api = {
    '/api/auth/me': { username: 'admin' },
    '/api/customers': [customer(1, '기본')],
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
    expect(stableIds(container)).toMatchSnapshot()
  })

  it.each([
    [
      '전체 보기 (03-6)',
      undefined,
      {},
      '고객',
      ['기본', '가나다 복지관'],
      'BUTTON',
      '14:10',
    ],
    [
      'one of several',
      '2',
      { customerId: 2 },
      '태그',
      ['외부 API', '운영웹'],
      'A',
      '05:10',
    ],
  ])('%s', async (_, chosen, query, column, cells, add, time) => {
    serve({
      ...api,
      '/api/customers': [
        customer(1, '기본'),
        customer(2, '가나다 복지관', 'Europe/London'),
      ],
      '/api/monitors': [monitors[0], { ...monitors[1], customerId: 2 }],
    })
    cookieJar.get.mockReturnValue(chosen && { value: chosen })
    const { container } = render(await DashboardPage({}))
    const data = await loadDashboard()
    cookieJar.get.mockReset()
    const asked = new Map(get.mock.calls.map(([path, o]) => [path, o?.query]))
    expect({
      counts: asked.get('/api/monitors/counts'),
      events: asked.get('/api/events'),
      monitors: asked.get('/api/monitors'),
    }).toEqual({
      counts: query,
      events: { ...query, limit: 10 },
      monitors: query,
    })
    const table = container.querySelector('table') as HTMLElement
    expect([...table.querySelectorAll('th')].at(-1)?.textContent).toBe(column)
    expect(
      [...table.querySelectorAll('tbody tr')].map(
        (r) => r.querySelector('td:last-child')?.textContent,
      ),
    ).toEqual(cells)
    const adding = [...container.querySelectorAll('a, button')].find(
      (b) => b.textContent === '감시 대상 추가',
    )
    expect(adding?.tagName).toBe(add)
    // The customer's own time zone, else the install's (FR-044).
    expect(eventTime(NOW.toISOString(), data.timezone, NOW)).toBe(time)
    // The phone's cards say whose each one is only in 전체 보기.
    expect(
      container.querySelector('ul a')?.textContent?.includes('기본 · '),
    ).toBe(column === '고객')
  })

  it.each([
    ['empty', true],
    ['closed, or an address is saved', false],
  ])('외부 접속 주소 띠 (03-D2): %s', async (_, externalUrlNotice) => {
    serve({
      ...api,
      '/api/settings': { externalUrlNotice, timezone: 'Asia/Seoul' },
    })
    const { container } = render(await DashboardPage({}))
    expect(
      container.textContent?.includes(
        '외부 접속 주소가 비어 있습니다알림에 ‘상세 보기’ 링크가 들어가지 않습니다. 주소를 넣으면 메일·Slack·잔디 알림에서 바로 열 수 있습니다.설정으로 가기',
      ),
    ).toBe(externalUrlNotice)
    expect(
      container.querySelector('[aria-label="외부 접속 주소 안내 닫기"]') !==
        null,
    ).toBe(externalUrlNotice)
  })

  it('shows the getting started guide before any monitor exists (SCR-03-2)', async () => {
    serve({ ...api, '/api/events': [], '/api/monitors': [] })
    const { container } = render(await DashboardPage({}))
    expect(container.querySelector('table')).toBeNull()
    // No search form in <main>; the header keeps its account menu forms.
    expect(container.querySelector('main form')).toBeNull()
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

  it('ends the banners with 새 버전 안내 (SCR-03-10)', async () => {
    serve({
      ...api,
      '/api/system/update': {
        available: true,
        current: '0.1.0',
        latest: {
          notesUrl:
            'https://github.com/dev-five-git/devup-24/releases/tag/v0.1.2',
          security: true,
          version: '0.1.2',
        },
        show: true,
      },
    })
    const { container } = render(await DashboardPage({}))
    const banner = container.querySelector('main > div') as HTMLElement
    expect(banner.textContent).toStartWith(
      '보안 수정이 들어간 새 버전 v0.1.2가 나왔습니다지금 쓰는 버전은 v0.1.0입니다. 업데이트하기 전에 백업해 주세요.바뀐 점 보기업데이트 방법',
    )
    const links = [...banner.querySelectorAll('a')]
    expect(links.map((a) => [a.textContent, a.getAttribute('target')])).toEqual(
      [
        ['바뀐 점 보기', '_blank'],
        ['업데이트 방법', '_blank'],
      ],
    )
    expect(links[0].getAttribute('href')).toBe(
      'https://github.com/dev-five-git/devup-24/releases/tag/v0.1.2',
    )
    expect(links[1].getAttribute('rel')).toBe('noreferrer')
    const versions = [
      ...banner.querySelectorAll<HTMLInputElement>('input[name="version"]'),
    ]
    expect(versions.map((v) => v.value)).toEqual(['0.1.2', '0.1.2'])
    expect(
      banner.querySelectorAll('button[aria-label="이 버전 다시 안 보기"]'),
    ).toHaveLength(2)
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

  it('says 삭제했습니다 after 04-6 sent it back here', async () => {
    serve(api)
    const { container } = render(
      await DashboardPage({ searchParams: Promise.resolve({ deleted: '1' }) }),
    )
    const said = [...container.querySelectorAll('output')].map(
      (o) => o.textContent,
    )
    expect(said).toContain('삭제했습니다')
  })
})

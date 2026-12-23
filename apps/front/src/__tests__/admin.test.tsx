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
import { act, fireEvent, render } from 'bun-test-env-dom'

import { events, monitors } from '@/components/pages/home/__tests__/fixtures'
import { eventTime } from '@/lib/timezone'

import { version } from '../../package.json'
import { cookieJar, leftFor, stableIds } from '../../test-preload'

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
        maintenance: 0,
        paused: 0,
        pending: 0,
        total: 0,
        unchecked: 0,
        up: 0,
      },
      chosen: null,
      customers: [],
      events: [],
      monitors: [],
      owners: new Map(),
      servedAt: NOW,
      timezone: 'Asia/Seoul',
      update: { current: '', latest: null, show: false },
      username: '',
      warnings: {
        cleanup: null,
        delivery: null,
        keys: null,
        probe: null,
        secrets: null,
      },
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
  /** <main>, with some of the API answered differently. */
  const main = async (over: Record<string, unknown> = {}) => {
    serve({ ...api, ...over })
    const { container } = render(await DashboardPage({}))
    return container.querySelector('main') as HTMLElement
  }
  const warned = (warnings: Record<string, unknown>) =>
    main({ '/api/system/warnings': warnings })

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
        '외부 접속 주소가 비어 있습니다알림에 ‘상세 보기’ 링크가 들어가지 않습니다. 주소를 넣으면 메일·Slack·잔디·네이버웍스 알림에서 바로 열 수 있습니다.설정으로 가기',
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

  describe('저장한 값을 읽지 못할 때 (03-D3, 03-D3-2)', () => {
    const token = {
      customerName: '데브파이브(사내)',
      id: 4,
      lost: { auth: 'bearer' as const, empty: false, headers: [] },
      name: '고객 문의 폼 API',
    }
    const key = {
      customerName: '가나다 복지관',
      id: 9,
      lost: { auth: null, headers: ['X-Api-Key'] },
      name: '예약 API',
    }
    const jandi = {
      customerName: '데브파이브(사내)',
      id: 2,
      name: '잔디 운영팀',
    }
    // 07-9-5 (83:34466).
    const works = {
      channelKind: 'naverWorks',
      customerName: '데브파이브(사내)',
      id: 6,
      name: '네이버웍스 운영방',
    }

    it('speaks of a 설정 파일 when that is all there is (03-D4)', async () => {
      const container = await warned({
        secrets: {
          channels: [{ ...jandi, empty: true }],
          mail: false,
          monitors: [],
          pages: [],
          twoFactor: false,
        },
      })
      expect(container.firstElementChild?.textContent).toStartWith(
        '비밀 값을 다시 넣을 곳이 1곳 있습니다설정 파일에서 가져온 알림 채널 1개로 알림을 보낼 수 없습니다.',
      )
    })

    it('leads to every box to fill again, in the window and as rows on a phone', async () => {
      const container = await warned({
        secrets: {
          channels: [jandi, works],
          mail: true,
          monitors: [token, key],
          pages: [],
          twoFactor: true,
        },
      })
      expect(container.textContent).toContain(
        '저장한 토큰·비밀번호·웹훅 주소를 읽지 못합니다열쇠 파일(secret.key)이 바뀌었습니다. 감시 2개의 확인이 멈췄습니다. 알림 채널 2개와 메일로 알림을 보낼 수 없습니다. 2단계 인증 번호도 확인할 수 없습니다.',
      )
      const press = (text: string) =>
        fireEvent.click(
          [...container.querySelectorAll('button')].find(
            (b) => b.textContent === text,
          ) as HTMLElement,
        )
      press('다시 넣을 곳 보기')
      const rows = [...container.querySelectorAll('dialog li')].map((li) => [
        li.querySelector('a')?.getAttribute('href'),
        li.lastElementChild?.textContent,
        li.querySelectorAll('a').length,
      ])
      expect(rows).toEqual([
        [
          '/monitors/4/edit?focus=secret',
          '고객 문의 폼 API감시 대상 · 데브파이브(사내) · 토큰',
          2,
        ],
        [
          '/monitors/9/edit?focus=secret',
          '예약 API감시 대상 · 가나다 복지관 · X-Api-Key',
          2,
        ],
        [
          '/channels?edit=2',
          '잔디 운영팀알림 채널 · 데브파이브(사내) · 웹훅 주소',
          2,
        ],
        [
          '/channels?edit=6',
          '네이버웍스 운영방알림 채널 · 데브파이브(사내) · Client Secret, Private Key',
          2,
        ],
        ['/settings?focus=password', '메일 서버설정 · 메일 비밀번호', 2],
        [
          '/settings/security',
          '2단계 인증설정 · 보안로그아웃하면 복구 코드로만 들어올 수 있습니다',
          2,
        ],
      ])
      expect(
        [...container.querySelectorAll('dialog li a[aria-label]')].map((a) =>
          a.getAttribute('aria-label'),
        ),
      ).toEqual([
        '고객 문의 폼 API 다시 넣기',
        '예약 API 다시 넣기',
        '잔디 운영팀 다시 넣기',
        '네이버웍스 운영방 다시 넣기',
        '메일 서버 다시 넣기',
        '2단계 인증 다시 켜기',
      ])
      press('닫기')
      expect(container.querySelector('dialog li')).toBeNull()
    })

    it('with only 2단계 인증 left, leads straight to it (03-D3-3)', async () => {
      const container = await warned({
        secrets: {
          channels: [],
          mail: false,
          monitors: [],
          pages: [],
          twoFactor: true,
        },
      })
      expect(container.firstElementChild?.textContent).toBe(
        '2단계 인증 번호를 확인할 수 없습니다열쇠 파일(secret.key)이 바뀌었습니다. 로그아웃하면 복구 코드로만 들어올 수 있으니 지금 껐다가 다시 켜 주세요.보안 설정 열기',
      )
      expect(
        container.firstElementChild?.querySelector('a')?.getAttribute('href'),
      ).toBe('/settings/security')
    })
  })

  it.each([
    ['', [2], '/api-keys'],
    ['1', [1], '/api-keys'],
    // The list of the chosen customer would not have it.
    ['1', [1, 2], undefined],
  ])(
    'chosen %p, leads to the API 키 of %p (SCR-03-K1)',
    async (chosen, customerIds, href) => {
      cookieJar.get.mockReturnValue(chosen && { value: chosen })
      const container = await main({
        '/api/customers': [customer(1, '기본'), customer(2, '가나다 복지관')],
        '/api/system/warnings': {
          keys: {
            count: 1,
            customerIds,
            customerName: '가나다 복지관',
            daysLeft: 6,
            name: '고객 대시보드 연동',
          },
        },
      })
      cookieJar.get.mockReset()
      const band = [...container.querySelectorAll('a, button')].find(
        (b) => b.textContent === 'API 키 보기',
      ) as HTMLElement
      expect(container.textContent).toContain(
        '‘고객 대시보드 연동’ API 키가 6일 뒤 만료됩니다가나다 복지관의 키입니다.',
      )
      expect(band.getAttribute('href') ?? undefined).toBe(href)
      if (href) return
      await act(async () => {
        fireEvent.click(band)
      })
      expect(leftFor()).toBe('/api-keys')
      expect(cookieJar.set.mock.calls.at(-1)?.slice(0, 2)).toEqual([
        'devup24_customer',
        'all',
      ])
    },
  )

  it('says when old records were not cleaned up for a day (SCR-03-D1)', async () => {
    const page = await warned({
      cleanup: { cleanedAt: null, reason: 'diskFull' },
    })
    expect(page.textContent).toContain(
      '오래된 기록을 24시간 넘게 정리하지 못했습니다이유: 디스크 공간 부족. 그대로 두면 디스크가 가득 찰 수 있습니다.확인하기',
    )
    expect(page.querySelector('a[href="/settings/data"]')?.textContent).toBe(
      '확인하기',
    )
  })

  it('says when the shared failure began and how many failed (SCR-03-8)', async () => {
    const page = await warned({
      probe: {
        failed: 8,
        monitors: [
          {
            failedAt: '2026-12-21T04:58:00Z',
            id: 1,
            name: 'Golden5 API',
            reason: '시간 초과 30초',
          },
        ],
        since: '2026-12-21T04:58:00Z',
        total: 9,
      },
    })
    expect(page.textContent).toStartWith(
      '감시 서버의 인터넷 연결을 확인해 주세요13:58부터 외부 대상 9개 중 8개가 함께 실패했습니다. 대상마다 장애 알림을 보내지 않고 이 경고만 보냈습니다.자세히',
    )
    expect(page.firstElementChild).toMatchSnapshot()
  })

  it('names the latest failed channel, the others and the time (SCR-03-8)', async () => {
    const failed = (count: number, otherChannels: number) =>
      warned({
        delivery: {
          alertAt: '2026-12-21T05:03:00Z',
          channelName: 'Slack #장애알림',
          count,
          otherChannels,
        },
      })
    const one = (await failed(1, 0)).firstElementChild as HTMLElement
    expect(one.textContent).toBe(
      '알림 1건을 보내지 못했습니다Slack #장애알림 · 14:03 · 1분 뒤, 5분 뒤 다시 보냈지만 모두 실패했습니다.알림 채널 확인',
    )
    expect(one.querySelector('a')?.getAttribute('href')).toBe('/channels')
    expect(one.querySelector('button')).toBeNull()
    expect(one).toMatchSnapshot()
    expect((await failed(3, 1)).textContent).toStartWith(
      '알림 3건을 보내지 못했습니다Slack #장애알림 외 1곳 · 14:03 · ',
    )
  })

  it('names an ordinary release plainly and hides it when closed (SCR-03-10)', async () => {
    const latest = {
      notesUrl: 'https://example.com/v0.2.0',
      security: false,
      version: '0.2.0',
    }
    const update = (over: Record<string, unknown>) =>
      main({
        '/api/system/update': { current: '0.1.0', latest, show: true, ...over },
      })
    const shown = await update({})
    expect(shown.textContent).toStartWith('새 버전 v0.2.0이 나왔습니다')
    expect(shown.firstElementChild).toMatchSnapshot()
    for (const over of [{ show: false }, { latest: null }])
      expect((await update(over)).textContent).not.toContain('새 버전')
  })

  const phoneCounts = (page: HTMLElement) =>
    [...page.querySelectorAll('section[aria-label="상태별 개수"]')].at(
      -1,
    ) as HTMLElement

  it('sums up in five cards on a phone, worst first, 장애 outlined (66:59380)', async () => {
    const cards = phoneCounts(
      await main({
        '/api/monitors/counts': {
          down: 1,
          maintenance: 1,
          paused: 2,
          pending: 0,
          stopped: 0,
          total: 6,
          up: 3,
        },
      }),
    )
    expect([...cards.children].map((card) => card.textContent)).toEqual([
      '장애1',
      '확인 중0',
      '점검 중1',
      '일시 정지2',
      '정상3',
    ])
    expect(cards).toMatchSnapshot()
  })

  it('puts 확인 멈춤 before 일시 정지 on a phone (55:52951)', async () => {
    const cards = phoneCounts(
      await main({
        '/api/monitors/counts': {
          down: 1,
          maintenance: 1,
          paused: 2,
          pending: 0,
          stopped: 1,
          total: 7,
          up: 3,
        },
      }),
    )
    expect([...cards.children].map((card) => card.textContent)).toEqual([
      '장애1',
      '확인 중0',
      '점검 중1',
      '확인 멈춤1',
      '일시 정지2',
      '정상3',
    ])
  })

  it('lists one card per monitor on a phone, worst first, each opening it (11:8139)', async () => {
    const page = await main()
    const list = page.querySelector(
      '[aria-labelledby="monitor-cards-title"]',
    ) as HTMLElement
    expect(list.querySelector('h2')?.id).toBe('monitor-cards-title')
    expect(list.textContent).toStartWith('감시 대상4')
    const links = [...list.querySelectorAll('li > a')]
    expect(links.map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      [
        '/monitors/1',
        'Golden5 APIhttps://api.golden5.kr/health장애최근 30회 중 3회 실패24시간 가용률97.50%',
      ],
      [
        '/monitors/3',
        '야간 정산 배치아직 신호 없음확인 중최근 0회 중 0회 실패24시간 가용률-',
      ],
      [
        '/monitors/2',
        'Braillify Studiohttps://studio.braillify.kr정상최근 30회 중 0회 실패24시간 가용률100%응답182ms',
      ],
      [
        '/monitors/4',
        '사내 NAS10.0.0.12일시 정지최근 5회 중 0회 실패24시간 가용률99.90%',
      ],
    ])
    expect(links[0]).toMatchSnapshot()
    // 점검 중 goes before 정상 (명세 30:18821).
    const maintained = await main({
      '/api/monitors': [
        monitors[1],
        { ...monitors[1], id: 9, status: 'maintenance' },
      ],
    })
    expect(
      [...maintained.querySelectorAll('li > a')].map((a) =>
        a.getAttribute('href'),
      ),
    ).toEqual(['/monitors/9', '/monitors/2'])
  })
})

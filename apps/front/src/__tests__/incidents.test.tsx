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

const get = mock()

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ get }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: () => undefined,
  usePathname: () => '/incidents',
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}))

const { default: IncidentsPage } = await import('@/app/(admin)/incidents/page')
const { localMidnight } = await import('@/lib/incidents')
const { default: IncidentsLoading } =
  await import('@/app/(admin)/incidents/loading')

// 2026-11-06 14:14 KST.
const NOW = new Date('2026-11-06T05:14:00Z')

function serve(data: Record<string, unknown>) {
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}

const api = {
  '/api/auth/me': { username: 'admin' },
  '/api/incidents': [
    {
      alertsSent: 2,
      cause: '응답 코드 503',
      durationSeconds: 720,
      id: 12,
      monitorName: 'Golden5 API 상태',
      resolvedAt: null,
      startedAt: '2026-11-06T05:02:00Z',
    },
    {
      alertsSent: 4,
      cause: null,
      durationSeconds: 240,
      id: 11,
      monitorName: '고객 문의 폼 API',
      resolvedAt: '2026-11-06T02:20:00Z',
      startedAt: '2026-11-06T02:16:00Z',
    },
  ],
  '/api/monitors': [
    { id: 2, name: '고객 문의 폼 API' },
    { id: 1, name: 'Braillify Studio' },
  ],
  '/api/settings': { timezone: 'Asia/Seoul' },
}

beforeAll(() => setSystemTime(NOW))
afterAll(() => setSystemTime())
beforeEach(() => get.mockReset())

const page = async (query: Record<string, string> = {}) =>
  render(await IncidentsPage({ searchParams: Promise.resolve(query) }))
    .container

describe('/incidents (SCR-06)', () => {
  it('lists the outages of the last 7 days by default', async () => {
    serve(api)
    const container = await page()
    expect(container.querySelector('h1')?.textContent).toBe('장애 이력')
    expect(get).toHaveBeenCalledWith('/api/incidents', { query: { days: 7 } })
    const rows = [...container.querySelectorAll('tbody tr')].map((r) =>
      [...r.querySelectorAll('td')].map((td) => td.textContent),
    )
    expect(rows).toEqual([
      [
        '진행 중',
        'Golden5 API 상태',
        '11/06 14:02',
        '-',
        '12분째',
        '응답 코드 503',
        '2건',
        '',
      ],
      [
        '끝남',
        '고객 문의 폼 API',
        '11/06 11:16',
        '11/06 11:20',
        '4분',
        '접속 실패',
        '4건',
        '',
      ],
    ])
    expect(container.textContent).toContain('모두 2건')
    expect(
      [...container.querySelectorAll('tbody a')].map((a) =>
        a.getAttribute('href'),
      ),
    ).toEqual(['/incidents/12', '/incidents/11'])
    const selects = [
      ...container.querySelectorAll('select'),
    ] as HTMLSelectElement[]
    expect(selects.map((s) => s.selectedOptions[0]?.textContent)).toEqual([
      '기간: 최근 7일',
      '감시 대상: 전체',
      '상태: 전체',
    ])
    // Monitors in the dashboard's order after 전체.
    expect([...selects[1].options].map((o) => o.textContent)).toEqual([
      '감시 대상: 전체',
      '감시 대상: 고객 문의 폼 API',
      '감시 대상: Braillify Studio',
    ])
  })

  it('tells two of one name apart in 전체 보기', async () => {
    const customer = (id: number, name: string) => ({
      downCount: 0,
      id,
      monitorCount: 1,
      name,
      statusPageCount: 0,
    })
    serve({
      ...api,
      '/api/customers': [customer(1, '가나다 복지관'), customer(2, '라마바')],
      '/api/monitors': [
        { customerId: 1, id: 1, name: '홈페이지' },
        { customerId: 2, id: 2, name: '홈페이지' },
      ],
    })
    const options = (await page()).querySelectorAll('[name=monitor] option')
    expect([...options].map((o) => o.textContent)).toEqual([
      '감시 대상: 전체',
      '감시 대상: 홈페이지 · 가나다 복지관',
      '감시 대상: 홈페이지 · 라마바',
    ])
  })

  it.each([
    ['a pause', 'closedByPause', '감시 중지로 종료'],
    ['a 점검', 'closedByMaintenance', '점검 시작으로 종료'],
  ])(
    'says which ones %s closed, in the table and on the cards',
    async (_, by, says) => {
      const [, ended] = api['/api/incidents']
      serve({ ...api, '/api/incidents': [{ ...ended, [by]: true }] })
      const container = await page()
      const cells = [...container.querySelectorAll('tbody td')]
      expect(cells[0]?.textContent).toBe('끝남')
      expect(cells[3]?.textContent).toBe(`11/06 11:20${says}`)
      expect(container.querySelector('ul li')?.textContent).toContain(
        `11/06 11:16 ~ 11/06 11:20 · ${says}`,
      )
    },
  )

  it('shows them as cards under 768, the reason on its own line and an ongoing time in red (49:50520)', async () => {
    serve(api)
    const cards = [
      ...(await page()).querySelectorAll('ul[aria-label="장애 이력"] > li a'),
    ]
    const facts = cards.map((card) =>
      [...(card.lastElementChild?.children ?? [])].map((fact) => ({
        alone: fact.className !== card.lastElementChild?.children[1].className,
        text: fact.textContent,
      })),
    )
    expect(facts).toEqual([
      [
        { alone: false, text: '지속 시간12분째' },
        { alone: false, text: '보낸 알림2건' },
        { alone: true, text: '첫 실패 이유응답 코드 503' },
      ],
      [
        { alone: false, text: '지속 시간4분' },
        { alone: false, text: '보낸 알림4건' },
        { alone: true, text: '첫 실패 이유접속 실패' },
      ],
    ])
    expect(
      cards.map(
        (card) => card.querySelector('p > span, span > span')?.textContent,
      ),
    ).toContain('12분째')
  })

  it('asks from local midnight for 오늘, by monitor and state', async () => {
    serve({ ...api, '/api/incidents': [] })
    const container = await page({
      monitor: '1',
      period: 'today',
      state: 'open',
    })
    expect(get).toHaveBeenCalledWith('/api/incidents', {
      query: { monitorId: 1, since: '2026-11-05T15:00:00.000Z', state: 'open' },
    })
    expect(container.textContent).toContain('이 기간에는 장애가 없었습니다')
    expect(container.textContent).toContain('모두 0건')
    const selects = [
      ...container.querySelectorAll('select'),
    ] as HTMLSelectElement[]
    expect(selects.map((s) => s.value)).toEqual(['today', '1', 'open'])
  })

  it('falls back when the API has nothing or the conditions are unknown', async () => {
    serve({})
    const container = await page({ monitor: 'x', period: '1y', state: 'gone' })
    expect(get).toHaveBeenCalledWith('/api/incidents', { query: { days: 7 } })
    // The list could not be loaded: the failure block stands in the table's place.
    expect(container.querySelector('[role=alert]')?.textContent).toContain(
      '장애 이력을 불러오지 못했습니다',
    )
    expect(container.textContent).toContain('모두 0건')
  })

  it('shows 50 rows at a time with 더 보기, keeping the conditions', async () => {
    const many = Array.from({ length: 120 }, (_, n) => ({
      ...api['/api/incidents'][1],
      id: 1000 - n,
    }))
    serve({ ...api, '/api/incidents': many })
    const first = await page({ period: '30d' })
    expect(first.querySelectorAll('tbody tr')).toHaveLength(50)
    expect(first.textContent).toContain('모두 120건')
    expect(
      [...first.querySelectorAll('a')]
        .find((a) => a.textContent === '더 보기')
        ?.getAttribute('href'),
    ).toBe('/incidents?period=30d&more=2')
    const last = await page({ more: '3', monitor: '1' })
    expect(last.querySelectorAll('tbody tr')).toHaveLength(120)
    expect(
      [...last.querySelectorAll('a')].some((a) => a.textContent === '더 보기'),
    ).toBe(false)
  })
})

describe('불러오는 중', () => {
  it('draws five grey bars where the rows go', () => {
    const { container } = render(<IncidentsLoading />)
    expect(
      container.querySelector('[aria-busy=true]')?.getAttribute('aria-label'),
    ).toBe('장애 이력을 불러오는 중')
    expect(container.querySelectorAll('[aria-busy] > div > div')).toHaveLength(
      6,
    )
  })
})

describe('localMidnight', () => {
  it('is the start of the day where the install is', () => {
    expect(localMidnight('Asia/Seoul', NOW).toISOString()).toBe(
      '2026-11-05T15:00:00.000Z',
    )
    expect(localMidnight('UTC', NOW).toISOString()).toBe(
      '2026-11-06T00:00:00.000Z',
    )
  })
})

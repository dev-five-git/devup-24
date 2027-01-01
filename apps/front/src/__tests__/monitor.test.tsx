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
import { refresh, revalidatePath } from 'next/cache'

import { cookieJar, requestHeaders } from '../../test-preload'

const get = mock()
const post = mock()
const del = mock()
const push = mock()
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: del, get, post }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect,
  usePathname: () => '/monitors/4',
  useRouter: () => ({ push, refresh: () => undefined }),
}))

const { default: MonitorPage } =
  await import('@/app/(admin)/monitors/[id]/page')
const { deleteMonitor, rotateToken, togglePause } =
  await import('@/actions/monitor')
const { initialPauseState, pauseToast } = await import('@/actions/pause-state')
const { PauseButton } =
  await import('@/components/pages/monitors/[id]/PauseButton')
const { requestOrigin } = await import('@/lib/origin')
const { loadMonitor, loadResponse } = await import('@/lib/monitor')

const NOW = new Date('2026-12-21T05:14:00Z')

const detail = {
  certExpiresAt: '2027-01-04T05:14:00Z',
  certExpiryAlertDays: [30, 14, 7],
  certIssuer: 'Let’s Encrypt',
  id: 4,
  intervalSeconds: 60,
  kind: 'http',
  lastCheckedAt: '2026-12-21T05:13:00Z',
  lastLatencyMs: 236,
  name: 'Braillify Studio',
  openIncident: null,
  status: 'up',
  tags: ['운영'],
  target: 'https://studio.braillify.kr',
  uptime: { avgLatency24h: 240, d30: 99.97, d7: 99.9, h24: 99.98 },
}

function serve(data: Record<string, unknown>) {
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}

const api = (extra: Record<string, unknown> = {}) => ({
  '/api/auth/me': { username: 'admin' },
  '/api/incidents': [],
  '/api/monitors/{id}': detail,
  '/api/monitors/{id}/checks': {
    points: [
      { at: '2026-12-21T05:13:00Z', latencyMs: 236, okRatio: 1, summary: null },
    ],
  },
  '/api/monitors/{id}/history': {
    items: [
      {
        checkedAt: '2026-12-21T05:13:00Z',
        latencyMs: 236,
        ok: true,
        text: '응답 코드 200',
      },
    ],
    page: 1,
    pageSize: 10,
    total: 1,
  },
  '/api/monitors/{id}/impact': {
    checks: 12_960,
    incidents: 2,
    statusPageId: 2,
    statusPages: 1,
  },
  '/api/settings': { timezone: 'Asia/Seoul' },
  ...extra,
})

const page = (id: string, query: Record<string, string> = {}) =>
  MonitorPage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(query),
  })

/** The cards of the row whose first card has this label. */
const cards = (container: Element, label: string) => {
  const first = [...container.querySelectorAll('main span')].find(
    (s) => s.textContent === label,
  )
  return [...(first?.parentElement?.parentElement?.children ?? [])].map(
    (card) => card.textContent,
  )
}

beforeAll(() => setSystemTime(NOW))
afterAll(() => setSystemTime())
beforeEach(() => {
  get.mockReset()
  post.mockReset()
  del.mockReset()
  redirect.mockClear()
  cookieJar.set.mockReset()
})

describe('MonitorPage (SCR-04)', () => {
  it('renders the monitor with its numbers, graph, checks and outages', async () => {
    serve(api())
    const { container } = render(await page('4'))
    expect(container.querySelector('h1')?.textContent).toBe('감시 상세')
    expect(container.textContent).not.toContain('실시간')
    expect(container.querySelector('main h2')?.textContent).toBe(
      'Braillify Studio',
    )
    expect(container.textContent).toContain('14일 남음2027-01-04Let’s Encrypt')
    expect(container.textContent).toContain('14:13:00성공236ms응답 코드 200')
    expect(container.textContent).toContain('지난 90일 동안 장애가 없었습니다.')
    expect(container.textContent).not.toContain('장애 1분째')
    expect(get).toHaveBeenCalledWith('/api/monitors/{id}/history', {
      params: { id: 4 },
      query: { failedOnly: false, page: 1 },
    })
    expect(get).toHaveBeenCalledWith('/api/incidents', {
      query: { days: 90, monitorId: 4 },
    })
    expect(get).toHaveBeenCalledWith('/api/monitors/{id}/checks', {
      params: { id: 4 },
      query: { hours: 24 },
    })
  })

  it('shows the outage banner while down (04-2)', async () => {
    serve(
      api({
        '/api/monitors/{id}': {
          ...detail,
          openIncident: {
            cause: '응답 코드 503',
            id: 9,
            startedAt: '2026-12-21T05:02:00Z',
          },
          status: 'down',
          target: 'http://api.golden5.kr/health',
        },
        '/api/incidents': [
          {
            cause: '응답 코드 503',
            // The API's own count, a second short of 12 minutes.
            durationSeconds: 719,
            id: 9,
            resolvedAt: null,
            startedAt: '2026-12-21T05:02:00Z',
          },
        ],
      }),
    )
    const { container } = render(await page('4', { failed: '1', page: '2' }))
    expect(container.textContent).toContain('장애 12분째 · 14:02부터')
    expect(container.textContent).toContain('첫 실패 이유: 응답 코드 503')
    const banner = [...container.querySelectorAll('main > div')].find((e) =>
      e.textContent?.startsWith('장애 12분째'),
    )
    // The 08-4 route, this outage filled in: the old /status-pages/notices/new had no page
    // and answered 404 (found by the demo crawl).
    expect(
      [...(banner?.querySelectorAll('a') ?? [])].map((a) => [
        a.textContent,
        a.getAttribute('href'),
      ]),
    ).toEqual([
      // Across the banner under 768, and beside the text over it.
      ['이 장애 보기', '/incidents/9'],
      ['이 장애 보기', '/incidents/9'],
      ['상태 페이지에 공지 올리기', '/status-pages/2/notices/new?incident=9'],
    ])
    // 최근 장애 says the same as the banner; cut with … when it is long, the whole is on hover.
    expect(container.textContent).toContain('진행 중12분째응답 코드 503')
    expect(
      container.querySelector('td [title="응답 코드 503"]')?.textContent,
    ).toBe('응답 코드 503')
    expect(container.textContent).toContain('상태 페이지에 공지 올리기')
    // http:// has no certificate to watch.
    expect(container.textContent).not.toContain('인증서 만료')
    expect(get).toHaveBeenCalledWith('/api/monitors/{id}/history', {
      params: { id: 4 },
      query: { failedOnly: true, page: 2 },
    })
  })

  it('has no notice button without a status page and names unknown causes', async () => {
    serve(
      api({
        '/api/monitors/{id}': {
          ...detail,
          openIncident: {
            cause: null,
            id: 9,
            startedAt: '2026-12-21T05:02:00Z',
          },
          status: 'down',
        },
        '/api/monitors/{id}/impact': {
          checks: 1,
          incidents: 1,
          statusPageId: null,
          statusPages: 0,
        },
      }),
    )
    const { container } = render(await page('4'))
    expect(container.textContent).toContain('첫 실패 이유: 접속 실패')
    expect(container.textContent).not.toContain('상태 페이지에 공지 올리기')
  })

  it('switches periods through a transition, grey while it loads', async () => {
    push.mockClear()
    serve(api())
    const { container } = render(await page('4'))
    const tabs = [...container.querySelectorAll('nav[aria-label="기간"] a')]
    expect(tabs.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['24시간', '/monitors/4'],
      ['7일', '/monitors/4?period=7d'],
      ['30일', '/monitors/4?period=30d'],
      ['90일', '/monitors/4?period=90d'],
    ])
    expect(tabs[0].getAttribute('aria-current')).toBe('page')
    fireEvent.click(tabs[1], { metaKey: true })
    expect(push).not.toHaveBeenCalled()
    act(() => {
      fireEvent.click(tabs[1])
    })
    expect(push).toHaveBeenCalledWith('/monitors/4?period=7d', {
      scroll: false,
    })
  })

  it.each([
    ['61일 남음', { certExpiresAt: '2027-02-20T05:14:00Z' }, '인증서'],
    ['2일 지남', { certExpiresAt: '2026-12-19T05:14:00Z' }, '인증서'],
    ['-', { certExpiresAt: null }, '인증서'],
    ['236ms', { target: 'http://studio.braillify.kr' }, '지금 응답 시간'],
  ])(
    'puts 가용률 first on a phone, two by two, ending with %s (04-M)',
    async (last, over, label) => {
      serve(api({ '/api/monitors/{id}': { ...detail, ...over } }))
      const { container } = render(await page('4'))
      expect(cards(container, '24시간 가용률')).toEqual([
        '24시간 가용률99.98%',
        '30일 가용률99.97%',
        '24시간 평균240ms',
        label + last,
      ])
    },
  )

  it('waits for the first check right after saving (04-4)', async () => {
    serve(
      api({
        '/api/monitors/{id}': {
          ...detail,
          certExpiresAt: null,
          lastCheckedAt: null,
          lastLatencyMs: null,
          status: 'pending',
          uptime: {},
        },
        '/api/monitors/{id}/history': undefined,
        '/api/monitors/{id}/impact': undefined,
      }),
    )
    const { container } = render(await page('4', { created: '1' }))
    expect(container.textContent).toContain('첫 확인을 기다리는 중')
    expect(container.querySelector('[role=application]')).toBeNull()
    expect(container.textContent).toContain('아직 확인 기록이 없습니다.')
    expect(container.textContent).toContain('아직 장애가 없습니다.')
    expect(container.textContent).toContain('인증서 만료-')
    expect(
      [...container.querySelectorAll('output')].map((o) => o.textContent),
    ).toContain('저장했습니다. 첫 확인을 하고 있습니다.')
  })

  it('says it saved after 감시 대상 수정 (05-7)', async () => {
    serve(api())
    const { container } = render(await page('4', { saved: '1' }))
    expect(
      [...container.querySelectorAll('output')].map((o) => o.textContent),
    ).toContain('저장했습니다')
  })

  it('draws 7일 from one entry a day', async () => {
    serve(
      api({
        '/api/monitors/{id}/daily': {
          days: [],
          firstCheckedAt: null,
          incidentCount: 0,
          incidentSeconds: 0,
          uptime: 100,
        },
      }),
    )
    const { container } = render(await page('4', { period: '7d' }))
    expect(container.textContent).toContain('7일 가용률 100%장애 없음')
    expect(get).toHaveBeenCalledWith('/api/monitors/{id}/daily', {
      params: { id: 4 },
      query: { days: 7, offsetMinutes: 540 },
    })
  })

  it('changes the graph alone with another 기간: the list stays (명세 82:33677)', async () => {
    const history = {
      items: [],
      page: 2,
      pageSize: 10,
      total: 40,
    }
    serve(api({ '/api/monitors/{id}/history': history }))
    const { container } = render(await page('4', { failed: '1', page: '2' }))
    const tabs = [...container.querySelectorAll('[aria-label="기간"] a')]
    expect(tabs.map((a) => a.getAttribute('href'))).toEqual([
      '/monitors/4?failed=1&page=2',
      '/monitors/4?period=7d&failed=1&page=2',
      '/monitors/4?period=30d&failed=1&page=2',
      '/monitors/4?period=90d&failed=1&page=2',
    ])
  })

  it('keeps the rows opened on the phone, a hundred at most', async () => {
    serve(api())
    const { container } = render(await page('4', { more: '99' }))
    expect(
      container
        .querySelectorAll('[aria-label="기간"] a')[1]
        ?.getAttribute('href'),
    ).toBe('/monitors/4?period=7d&more=10')
    expect(get).toHaveBeenCalledWith('/api/monitors/{id}/history', {
      params: { id: 4 },
      query: { page: 1, pageSize: 100 },
    })
  })

  it('is not found for a missing monitor or a bad id', async () => {
    serve({})
    await expect(page('4')).rejects.toThrow('notFound')
    await expect(page('abc')).rejects.toThrow('notFound')
  })
})

describe('whose 감시 상세 it is (명세 31:57640)', () => {
  const OTHER = '지금 고른 고객과 다른 고객의 감시 대상입니다.'
  it.each([
    ["the chosen customer's own: nothing", '5', false, false],
    ["another's, from an alert (04-C1)", '1', true, true],
    ['전체 보기 (04-C2)', 'all', true, false],
  ])('%s', async (_, chosen, named, banner) => {
    serve(
      api({
        '/api/customers': [
          { id: 1, name: '기본' },
          { id: 5, name: '가나다 복지관' },
        ],
        '/api/monitors/{id}': { ...detail, customerId: 5 },
      }),
    )
    cookieJar.get.mockReturnValue({ value: chosen })
    const { container } = render(await page('4'))
    cookieJar.get.mockReset()
    expect(container.textContent?.includes('가나다 복지관')).toBe(named)
    expect(container.textContent?.includes(OTHER)).toBe(banner)
    // Opening it never changes the choice.
    expect(cookieJar.set).not.toHaveBeenCalled()
  })
})

describe('MonitorPage for a batch job (04-3)', () => {
  const job = {
    ...detail,
    createdAt: '2026-11-01T00:00:00Z',
    heartbeatPath: '/api/push/' + 'ab'.repeat(32),
    intervalSeconds: 86_400,
    kind: 'heartbeat',
    lastSignal: {
      at: '2026-12-20T18:12:00Z',
      durationSeconds: 720,
      note: '백업 완료',
      ok: true,
    },
    target: null,
    timeoutSeconds: 3600,
  }

  it('shows the signal cards, the push address and 받은 신호, no graph', async () => {
    requestHeaders.set('host', 'monitor.devfive.kr')
    requestHeaders.set('x-forwarded-proto', 'https')
    serve(api({ '/api/monitors/{id}': job }))
    const { container } = render(await page('8'))
    requestHeaders.delete('host')
    requestHeaders.delete('x-forwarded-proto')
    expect(cards(container, '마지막 신호')).toEqual([
      '마지막 신호오늘 03:12소요 12분 · “백업 완료”',
      '다음 신호 예상내일 03:12',
      '유예 끝내일 04:12이때까지 신호가 없으면 실패',
      '30일 가용률99.97%',
    ])
    const url = 'https://monitor.devfive.kr/api/push/' + 'ab'.repeat(32)
    const codes = [...container.querySelectorAll('code')]
    expect(codes.map((c) => c.textContent)).toEqual([
      url,
      'curl -fsS "https://monitor.devfive.kr/api/push/abab…abab?status=up&msg=백업%20완료&ping=720"',
    ])
    // The title (and the copy) carry the whole command.
    expect(codes[1].getAttribute('title')).toBe(
      `curl -fsS "${url}?status=up&msg=백업%20완료&ping=720"`,
    )
    expect(container.textContent).toContain(
      '실패를 알릴 때는 status=down으로 보내면 바로 장애로 기록합니다.',
    )
    expect(container.textContent).toContain('신호 기록')
    expect(container.textContent).not.toContain('응답 시간')
    expect(get).not.toHaveBeenCalledWith(
      '/api/monitors/{id}/checks',
      expect.anything(),
    )
  })

  it('has no address card while the API gives no push path', async () => {
    serve(
      api({
        '/api/monitors/{id}': { ...job, heartbeatPath: null, lastSignal: null },
      }),
    )
    const { container } = render(await page('8'))
    expect(container.textContent).not.toContain('신호 주소')
    // The windows run from when the job was added: 11/01 09:00 + a day (+ 1 hour).
    expect(cards(container, '마지막 신호').slice(0, 3)).toEqual([
      '마지막 신호-아직 신호 없음',
      '다음 신호 예상11/02 09:00',
      '유예 끝11/02 10:00이때까지 신호가 없으면 실패',
    ])
  })

  it.each([
    [
      'a reported failure',
      { durationSeconds: null, ok: false },
      '실패 신호 받음 · “백업 완료”',
    ],
    ['nothing but the signal', { durationSeconds: null, note: null }, ''],
  ])('says %s under 마지막 신호', async (_, over, line) => {
    serve(
      api({
        '/api/monitors/{id}': {
          ...job,
          lastSignal: { ...job.lastSignal, ...over },
        },
      }),
    )
    const { container } = render(await page('8'))
    expect(cards(container, '마지막 신호')[0]).toBe(
      '마지막 신호오늘 03:12' + line,
    )
  })
})

describe('requestOrigin', () => {
  it('uses the outside host and scheme a proxy passes on', async () => {
    expect(await requestOrigin()).toBe('http://localhost')
    requestHeaders.set('host', '10.0.0.5:3000')
    expect(await requestOrigin()).toBe('http://10.0.0.5:3000')
    requestHeaders.set('x-forwarded-host', 'monitor.devfive.kr, proxy')
    requestHeaders.set('x-forwarded-proto', 'https,http')
    expect(await requestOrigin()).toBe('https://monitor.devfive.kr')
    for (const key of ['host', 'x-forwarded-host', 'x-forwarded-proto'])
      requestHeaders.delete(key)
  })
})

describe('loaders', () => {
  it('falls back when the API has nothing', async () => {
    serve({ '/api/monitors/{id}': detail })
    const data = await loadMonitor(4, {})
    expect(data).toMatchObject({
      created: false,
      daily: null,
      failedOnly: false,
      history: { items: [], page: 1, pageSize: 10, total: 0 },
      impact: { checks: 0, incidents: 0, statusPages: 0 },
      incidents: [],
      period: '24h',
      raw: [],
      timezone: 'Asia/Seoul',
      username: '',
    })
    expect(await loadResponse(4, '90d', 'Asia/Seoul', NOW)).toEqual({
      daily: null,
      raw: [],
    })
    expect(get).toHaveBeenCalledWith('/api/monitors/{id}/daily', {
      params: { id: 4 },
      query: { days: 90, offsetMinutes: 540 },
    })
  })

  it('keeps the five latest outages and fills missing point fields', async () => {
    serve({
      '/api/incidents': Array.from({ length: 7 }, (_, id) => ({ id })),
      '/api/monitors/{id}': detail,
      '/api/monitors/{id}/checks': {
        points: [{ at: '2026-12-21T05:13:00Z', okRatio: 0 }],
      },
    })
    const data = await loadMonitor(4, { period: 'bad' })
    expect(data?.incidents.map((i) => i.id)).toEqual([0, 1, 2, 3, 4])
    expect(data?.raw).toEqual([
      {
        at: '2026-12-21T05:13:00Z',
        latencyMs: null,
        okRatio: 0,
        summary: null,
      },
    ])
  })
})

describe('확인 멈춤 (SCR-04-8)', () => {
  const stopped = {
    ...detail,
    checksStopped: true,
    lost: { auth: 'bearer', empty: false, headers: [] },
  }

  // 명세 31:38965: a 설정 파일 came without it.
  it.each([
    [
      { checksStopped: true },
      '토큰이 비어 있어 확인을 멈췄습니다가져온 설정에 값이 없습니다. 토큰을 넣으면 바로 확인합니다.',
    ],
    [
      { checksStopped: false, status: 'paused' },
      '토큰이 비어 있습니다토큰을 넣고 [다시 켜기]를 누르면 확인을 시작합니다.',
    ],
  ])('a token that was never here: %j', async (now, says) => {
    const lost = { auth: 'bearer', empty: true, headers: [] }
    serve(
      api({
        '/api/monitors/{id}': { ...detail, lost, openIncident: null, ...now },
      }),
    )
    const { container } = render(
      await MonitorPage({ params: Promise.resolve({ id: '4' }) }),
    )
    expect(container.textContent).toContain(says)
  })

  it.each([
    ['no outage', { openIncident: null }, false, ' 마지막 확인 14:13'],
    ['no check yet', { lastCheckedAt: null }, false, '지금 응답 시간'],
    [
      'an outage going on',
      {
        openIncident: {
          cause: '응답 코드 503',
          id: 3,
          startedAt: '2026-12-21T05:02:00Z',
        },
      },
      true,
      ' 마지막 확인 14:13',
    ],
  ])(
    'says why and leads to the token, with %s',
    async (_, now, outage, then) => {
      serve(api({ '/api/monitors/{id}': { ...stopped, ...now } }))
      const { container } = render(
        await MonitorPage({ params: Promise.resolve({ id: '4' }) }),
      )
      const text = container.textContent ?? ''
      expect(text).toContain('Braillify Studio확인 멈춤')
      expect(text).toContain(
        '저장한 토큰을 읽지 못해 확인을 멈췄습니다열쇠 파일(secret.key)이 바뀌었습니다. 토큰을 다시 넣으면 바로 확인합니다.',
      )
      expect(
        container.querySelector('a[href="/monitors/4/edit?focus=secret"]')
          ?.textContent,
      ).toBe('토큰 다시 넣기')
      expect(text.split('바로 확인합니다.')[1]).toContain(then)
      expect(text.includes(' 마지막 확인')).toBe(then.startsWith(' '))
      expect(text.includes('이 장애 보기')).toBe(outage)
      expect(text).toContain('지금 응답 시간-')
    },
  )
})

describe('monitor actions', () => {
  const form = (fields: Record<string, string>) => {
    const data = new FormData()
    for (const [k, v] of Object.entries(fields)) data.set(k, v)
    return data
  }

  const CLOSED =
    '진행 중이던 장애를 감시 중지로 종료했습니다. 회복 알림은 보내지 않습니다.'
  it.each([
    ['pause', { closedIncidents: 0 }, '일시 정지했습니다', undefined],
    ['pause', { closedIncidents: 1 }, '일시 정지했습니다', CLOSED],
    [
      'pause',
      undefined,
      '일시 정지하지 못했습니다',
      '잠시 뒤 다시 시도해 주세요.',
    ],
    // The badge and the button say it.
    ['resume', { id: 4 }, undefined, undefined],
    [
      'resume',
      undefined,
      '다시 켜지 못했습니다',
      '잠시 뒤 다시 시도해 주세요.',
    ],
  ])('%s, answered %j: %s', async (kind, data, text, detail) => {
    const redrawn = revalidatePath as ReturnType<typeof mock>
    redrawn.mockClear()
    post.mockResolvedValueOnce({ data })
    const state = await togglePause(
      { id: 2 },
      form({ id: '4', paused: String(kind === 'resume') }),
    )
    expect(post).toHaveBeenCalledWith(`/api/monitors/{id}/${kind}`, {
      params: { id: 4 },
    })
    expect(state.id).toBe(3)
    expect([pauseToast(state)?.text, pauseToast(state)?.detail]).toEqual([
      text,
      detail,
    ])
    // The layout (sidebar 장애 이력 count) is drawn again too, when something changed.
    expect(redrawn.mock.calls).toEqual(data ? [['/', 'layout']] : [])
  })

  it('shows the toast by the button: 8 seconds, or until it is closed (04-7)', async () => {
    const { container } = render(<PauseButton id={4} paused={false} />)
    const toast = () => container.querySelector('output')
    expect(toast()?.textContent).toBe('')
    const press = async (answer: object) => {
      post.mockResolvedValueOnce(answer)
      await act(async () => {
        fireEvent.submit(container.querySelector('form') as HTMLFormElement)
      })
    }
    await press({ data: { closedIncidents: 1 } })
    expect(toast()?.textContent).toBe(`일시 정지했습니다${CLOSED}`)
    expect(toast()?.innerHTML).toContain('8000ms')
    await press({ data: { closedIncidents: 0 } })
    expect(toast()?.textContent).toBe('일시 정지했습니다')
    expect(toast()?.innerHTML).toContain('4000ms')
    await press({})
    expect(toast()?.textContent).toBe(
      '일시 정지하지 못했습니다잠시 뒤 다시 시도해 주세요.',
    )
    await act(async () => {
      fireEvent.click(toast()?.querySelector('button') as HTMLElement)
    })
    expect(toast()?.textContent).toBe('')
  })

  it('says nothing before the first press', () => {
    expect(pauseToast(initialPauseState)).toBeNull()
  })

  it('deletes and goes to the dashboard with 삭제했습니다', async () => {
    del.mockResolvedValueOnce({ data: { ok: true }, isError: false })
    expect(await deleteMonitor(form({ id: '4' }))).toEqual({
      to: '/?deleted=1',
    })
    expect(del).toHaveBeenCalledWith('/api/monitors/{id}', {
      params: { id: 4 },
    })
  })

  it('makes a new push address, then refreshes (04-3)', async () => {
    post.mockResolvedValueOnce({ data: {}, isError: false })
    expect(await rotateToken(form({ id: '8' }))).toBe(true)
    expect(post).toHaveBeenCalledWith('/api/monitors/{id}/heartbeat-token', {
      params: { id: 8 },
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('does not say it is done when the server refused', async () => {
    const drawn = refresh as ReturnType<typeof mock>
    drawn.mockClear()
    del.mockResolvedValueOnce({ error: {}, isError: true })
    expect(await deleteMonitor(form({ id: '4' }))).toEqual({})
    post.mockResolvedValueOnce({ error: {}, isError: true })
    expect(await rotateToken(form({ id: '8' }))).toBe(false)
    expect(drawn).not.toHaveBeenCalled()
  })

  it('ignores a form without a valid id', async () => {
    await rotateToken(form({ id: '-1' }))
    expect(await togglePause({ id: 2 }, form({ id: 'x' }))).toEqual({ id: 2 })
    await deleteMonitor(form({ id: '0' }))
    expect(post).not.toHaveBeenCalled()
    expect(del).not.toHaveBeenCalled()
  })
})

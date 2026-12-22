import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { renderToString } from 'react-dom/server'

import { leftFor } from '../../../../../../test-preload'

const push = mock()
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/monitors/4',
  useRouter: () => ({ push, refresh: () => undefined }),
}))
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: mock(), get: mock(), post: mock() }),
}))

const { ChartPanel } = await import('../ChartPanel')
const { CheckHistory, pageWindow } = await import('../CheckHistory')
const { DailyBars } = await import('@/components/common/DailyBars')
const { DeleteMonitor } = await import('../DeleteMonitor')
const { LineChart } = await import('../LineChart')
const { MonitorHeading } = await import('../MonitorHeading')
const { MonitorStats } = await import('../MonitorStats')
const { noticeHref, OutageBanner } = await import('../OutageBanner')
const { RecentIncidents } = await import('../RecentIncidents')
const { ResponseCard } = await import('../ResponseCard')
const { dayTicks, failureBands, rawPoints, rawTicks, ResponseChart } =
  await import('../ResponseChart')
const { FlashToast } = await import('@/components/common/FlashToast')
const { HeartbeatStats } = await import('../HeartbeatStats')
const { MobileMonitorStats } = await import('../MobileMonitorStats')
const { MOBILE_MORE, MOBILE_ROWS } = await import('@/lib/monitor')
const { MobileRecentChecks, mobileDetail } =
  await import('../MobileRecentChecks')
const { MonitorSheet } = await import('../MonitorSheet')
const { RotateToken } = await import('../RotateToken')
const { shortToken, SignalAddress } = await import('../SignalAddress')

const NOW = new Date('2026-12-21T05:14:00Z')
const TZ = 'Asia/Seoul'

const day = (date: string, extra: Record<string, unknown> = {}) => ({
  avgLatencyMs: 240,
  date,
  incidentSeconds: 0,
  incidents: [],
  uptime: 100,
  ...extra,
})

describe('ChartPanel', () => {
  it('is a busy grey face, or 첫 확인을 기다리는 중 (04-4)', () => {
    const loading = render(<ChartPanel />).container
    expect(loading.querySelector('[aria-busy=true]')).not.toBeNull()
    expect(loading.textContent).toBe('')
    const waiting = render(<ChartPanel waiting />).container
    expect(waiting.querySelector('[aria-busy]')).toBeNull()
    expect(waiting.textContent).toContain('첫 확인을 기다리는 중')
    expect(waiting.textContent).toContain(
      '결과가 오면 새로고침하지 않아도 바로 바뀝니다.',
    )
  })
})

describe('OutageBanner (04-2)', () => {
  const incident = {
    cause: '응답 코드 503',
    id: 7,
    startedAt: '2026-12-21T05:02:00Z',
  }

  it('says how long and since when, with both actions', () => {
    const { container } = render(
      <OutageBanner
        incident={incident}
        now={NOW}
        statusPageId={2}
        timezone={TZ}
      />,
    )
    expect(container.textContent).toContain('장애 12분째 · 14:02부터')
    expect(container.textContent).toContain('첫 실패 이유: 응답 코드 503')
    const links = [...container.querySelectorAll('a')]
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['이 장애 보기', '/incidents/7'],
      ['상태 페이지에 공지 올리기', noticeHref(2, 7)],
    ])
    // The 08-4 route, this outage filled in: the old /status-pages/notices/new had no page
    // and answered 404 (found by the demo crawl).
    expect(noticeHref(2, 7)).toBe('/status-pages/2/notices/new?incident=7')
  })

  it('has no notice button without a status page and names unknown causes', () => {
    const { container } = render(
      <OutageBanner
        incident={{ ...incident, cause: null }}
        now={NOW}
        statusPageId={null}
        timezone={TZ}
      />,
    )
    expect(container.textContent).toContain('첫 실패 이유: 접속 실패')
    expect(container.textContent).not.toContain('상태 페이지에 공지 올리기')
  })
})

describe('MonitorStats', () => {
  const base = {
    avgLatency24h: 240,
    cert: null,
    down: false,
    lastLatencyMs: 236,
    now: NOW,
    timezone: TZ,
    uptime24h: 99.98,
    uptime30d: 99.97,
  }
  const values = (c: HTMLElement) =>
    [...c.querySelectorAll('span')].map((s) => s.textContent)

  it('shows the four numbers and no certificate card for plain HTTP', () => {
    const { container } = render(<MonitorStats {...base} />)
    expect(values(container)).toEqual([
      '지금 응답 시간',
      '236ms',
      '24시간 평균',
      '240ms',
      '24시간 가용률',
      '99.98%',
      '30일 가용률',
      '99.97%',
    ])
  })

  it('turns 24시간 가용률 red during an outage (04-2)', () => {
    const uptime = (down: boolean) =>
      [
        ...render(
          <MonitorStats {...base} down={down} />,
        ).container.querySelectorAll('span'),
      ].find((s) => s.textContent === '99.98%')?.className
    expect(uptime(true)).not.toBe(uptime(false))
    // 30일 가용률 keeps its colour.
    const thirty = (down: boolean) =>
      [
        ...render(
          <MonitorStats {...base} down={down} />,
        ).container.querySelectorAll('span'),
      ].find((s) => s.textContent === '99.97%')?.className
    expect(thirty(true)).toBe(thirty(false))
  })

  it('shows 인증서 만료 as - until a check reads the certificate (04-4)', () => {
    const { container } = render(
      <MonitorStats
        {...base}
        avgLatency24h={null}
        cert={{ alertDays: [30, 14, 7], expiresAt: null, issuer: null }}
        lastLatencyMs={null}
        uptime24h={null}
        uptime30d={null}
      />,
    )
    expect(values(container)).toEqual([
      '지금 응답 시간',
      '-',
      '24시간 평균',
      '-',
      '24시간 가용률',
      '-',
      '30일 가용률',
      '-',
      '인증서 만료',
      '-',
    ])
  })

  it('tones the certificate card by the days left', () => {
    const card = (expiresAt: string) =>
      render(
        <MonitorStats
          {...base}
          cert={{ alertDays: [30, 14, 7], expiresAt, issuer: 'Let’s Encrypt' }}
        />,
      ).container.textContent
    expect(card('2027-05-22T00:00:00Z')).toContain('152일 남음')
    expect(card('2027-01-04T05:14:00Z')).toContain(
      '14일 남음2027-01-04Let’s Encrypt',
    )
    expect(card('2026-12-19T05:14:00Z')).toContain('2일 지남')
  })
})

describe('LineChart', () => {
  const points = rawPoints(
    [
      { at: '2026-12-20T06:00:00Z', latencyMs: 236, okRatio: 1, summary: null },
      { at: '2026-12-21T05:00:00Z', latencyMs: 248, okRatio: 1, summary: null },
      {
        at: '2026-12-21T05:02:00Z',
        latencyMs: null,
        okRatio: 0,
        summary: '응답 코드 503',
      },
      {
        at: '2026-12-21T05:03:00Z',
        latencyMs: null,
        okRatio: 0,
        summary: null,
      },
    ],
    TZ,
    NOW,
  )

  it('turns checks into points and failures into bands up to 지금', () => {
    expect(points.map((p) => [p.title, p.detail, p.ok])).toEqual([
      ['12/20 15:00:00', '성공 · 236ms', true],
      ['14:00:00', '성공 · 248ms', true],
      ['14:02:00', '실패 · 응답 코드 503', false],
      ['14:03:00', '실패 · 접속 실패', false],
    ])
    expect(failureBands(points)).toEqual([{ from: points[2].x, to: 1 }])
    expect(
      failureBands([
        { ...points[2], x: 0.1 },
        { ...points[0], x: 0.2 },
      ]),
    ).toEqual([{ from: 0.1, to: 0.2 }])
  })

  it('marks 00:00, 06:00, 12:00 and 18:00 where they fall', () => {
    // 14:14 in Seoul: 12:00 is 2h14m ago, too far from 지금 to hide.
    expect(rawTicks(TZ, NOW).map((t) => t.label)).toEqual([
      '18:00',
      '00:00',
      '06:00',
      '12:00',
    ])
    expect(rawTicks(TZ, NOW)[0].x).toBeCloseTo(
      1 - (20 * 3600 + 14 * 60) / 86_400,
    )
    // 12:05: 12:00 sits beside 지금 and is left out; 24 hours ago is 12:05 yesterday.
    const noon = new Date('2026-12-21T03:05:00Z')
    expect(rawTicks(TZ, noon).map((t) => t.label)).toEqual([
      '18:00',
      '00:00',
      '06:00',
    ])
    // Exactly 12:00: the tick 24 hours ago is the left edge.
    expect(rawTicks(TZ, new Date('2026-12-21T03:00:00Z'))[0]).toEqual({
      label: '12:00',
      x: 0,
    })
  })

  it('spaces dates evenly and ends with 오늘', () => {
    const dates = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        new Date(Date.UTC(2026, 7, 9 + i)).toISOString().slice(0, 10),
      )
    expect(dayTicks(dates(90)).map((t) => t.label)).toEqual([
      '8/9',
      '9/1',
      '9/24',
      '10/17',
      '오늘',
    ])
    expect(dayTicks(dates(7)).map((t) => t.label)).toEqual([
      '8/9',
      '8/11',
      '8/13',
      '오늘',
    ])
    expect(dayTicks(dates(1))).toEqual([])
  })

  it('draws the line, bands and lone points, and shows the balloon', () => {
    const lone = {
      detail: '평균 150ms',
      ok: true,
      title: '12월 21일',
      x: 1,
      y: 150,
    }
    const { container } = render(
      <LineChart
        bands={failureBands(points)}
        label="응답 시간"
        points={[...points, { ...lone, x: 0.5, y: null, ok: false }, lone]}
        ticks={[
          { label: '00:00', x: 0 },
          { label: '12:00', x: 0.5 },
          { label: '지금', x: 1 },
        ]}
      />,
    )
    const plot = container.querySelector('[role=application]') as HTMLElement
    expect(plot.getAttribute('aria-label')).toBe('응답 시간')
    expect(container.querySelectorAll('path')).toHaveLength(2)
    spyOn(plot, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 1000,
    } as DOMRect)
    fireEvent.pointerMove(plot, { clientX: 1000 })
    expect(container.querySelector('output')?.textContent).toBe(
      '12월 21일 평균 150ms',
    )
    fireEvent.pointerMove(plot, { clientX: 10 })
    expect(container.querySelector('output')?.textContent).toBe(
      '12/20 15:00:00 성공 · 236ms',
    )
    fireEvent.pointerLeave(plot)
    expect(container.querySelector('output')?.textContent).toBe('')
    fireEvent.keyDown(plot, { key: 'End' })
    fireEvent.keyDown(plot, { key: 'ArrowLeft' })
    fireEvent.keyDown(plot, { key: 'ArrowLeft' })
    expect(container.querySelector('output')?.textContent).toBe(
      '14:03:00 실패 · 접속 실패',
    )
    fireEvent.keyDown(plot, { key: 'ArrowRight' })
    fireEvent.keyDown(plot, { key: 'Home' })
    expect(container.querySelector('output')?.textContent).toContain('12/20')
    fireEvent.keyDown(plot, { key: 'a' })
    fireEvent.keyDown(plot, { key: 'Escape' })
    expect(container.querySelector('output')?.textContent).toBe('')
    fireEvent.keyDown(plot, { key: 'ArrowRight' })
    fireEvent.blur(plot)
    expect(container.querySelector('output')?.textContent).toBe('')
  })

  it('ignores pointing and keys without points', () => {
    const { container } = render(
      <LineChart label="빈 그래프" points={[]} ticks={[]} />,
    )
    const plot = container.querySelector('[role=application]') as HTMLElement
    fireEvent.pointerMove(plot, { clientX: 10 })
    fireEvent.keyDown(plot, { key: 'End' })
    expect(container.querySelector('output')?.textContent).toBe('')
  })
})

describe('DailyBars', () => {
  const bars = Array.from({ length: 10 }, (_, i) => ({
    date: `2026-12-${String(12 + i).padStart(2, '0')}`,
    detail: i === 9 ? '장애 3분 (09:12~09:15)' : null,
    title: `12월 ${12 + i}일 · 가용률 100%`,
    tone: (i === 9 ? 'incident' : i === 0 ? 'empty' : 'up') as
      'up' | 'incident' | 'empty',
  }))

  it('puts the balloon beside the bar, away from the tabs above', () => {
    const { container } = render(
      <DailyBars bars={bars} first="12월 12일" label="날짜별 가용률" />,
    )
    const graph = container.querySelector('[role=application]') as HTMLElement
    // A bar in the right half: the balloon ends 8px left of it.
    fireEvent.keyDown(graph, { key: 'End' })
    expect(container.innerHTML).toContain(
      'calc(100% - (100% + 4px) * 0.9 + 8px)',
    )
    // In the left half: it starts 8px right of it.
    fireEvent.keyDown(graph, { key: 'Home' })
    expect(container.innerHTML).toContain(
      'calc((100% + 4px) * 0.1 - 4px + 8px)',
    )
  })

  it('picks a day by pointer or keys and reads it out', () => {
    const { container } = render(
      <DailyBars bars={bars} first="12월 12일" label="날짜별 가용률" />,
    )
    const out = () => container.querySelector('output')?.textContent
    const graph = container.querySelector('[role=application]') as HTMLElement
    expect(container.textContent).toContain('12월 12일오늘')
    fireEvent.pointerMove(graph.children[9] as HTMLElement)
    expect(out()).toBe('12월 21일 · 가용률 100% 장애 3분 (09:12~09:15)')
    fireEvent.pointerMove(graph)
    expect(out()).toBe('12월 21일 · 가용률 100% 장애 3분 (09:12~09:15)')
    fireEvent.pointerMove(graph.children[5] as HTMLElement)
    expect(out()).toBe('12월 17일 · 가용률 100%')
    fireEvent.pointerMove(graph.children[0] as HTMLElement)
    expect(out()).toBe('12월 12일 · 가용률 100%')
    fireEvent.pointerLeave(graph)
    expect(out()).toBe('')
    fireEvent.keyDown(graph, { key: 'ArrowLeft' })
    expect(out()).toContain('12월 20일')
    fireEvent.keyDown(graph, { key: 'ArrowRight' })
    fireEvent.keyDown(graph, { key: 'Home' })
    expect(out()).toContain('12월 12일')
    fireEvent.keyDown(graph, { key: 'End' })
    fireEvent.keyDown(graph, { key: 'Tab' })
    expect(out()).toContain('12월 21일')
    fireEvent.keyDown(graph, { key: 'Escape' })
    expect(out()).toBe('')
    fireEvent.keyDown(graph, { key: 'ArrowRight' })
    fireEvent.blur(graph)
    expect(out()).toBe('')
  })
})

describe('ResponseChart and ResponseCard', () => {
  const daily = {
    days: [
      day('2026-12-15', { avgLatencyMs: null, uptime: null }),
      day('2026-12-16'),
      day('2026-12-17'),
      day('2026-12-18'),
      day('2026-12-19'),
      day('2026-12-20', {
        incidentSeconds: 180,
        incidents: [
          {
            resolvedAt: '2026-12-20T00:15:00Z',
            startedAt: '2026-12-20T00:12:00Z',
          },
        ],
        uptime: 99.79,
      }),
      day('2026-12-21', {
        incidentSeconds: 720,
        incidents: [{ resolvedAt: null, startedAt: '2026-12-21T05:02:00Z' }],
      }),
    ],
    firstCheckedAt: '2026-12-15T03:00:00Z',
    incidentCount: 2,
    // 14분 59초 so far: with the outage still going on, 합계 counts like 장애 띠.
    incidentSeconds: 899,
    uptime: 99.91,
  }

  it('draws 24시간 from the checks', () => {
    const { container } = render(
      <ResponseChart
        daily={null}
        now={NOW}
        period="24h"
        raw={[]}
        timezone={TZ}
      />,
    )
    expect(
      container.querySelector('[role=application]')?.getAttribute('aria-label'),
    ).toBe('최근 24시간 응답 시간 그래프. 화살표로 확인 회차를 고릅니다.')
    expect(container.textContent).toContain('지금')
  })

  it('draws 7일 as day bars and the daily average', () => {
    const { container } = render(
      <ResponseChart
        daily={daily}
        now={NOW}
        period="7d"
        raw={[]}
        timezone={TZ}
      />,
    )
    expect(container.textContent).toContain(
      '7일 가용률 99.91%장애 2번, 합계 15분',
    )
    expect(container.textContent).toContain('기록 시작일 2026-12-15')
    const ended = render(
      <ResponseChart
        daily={{
          ...daily,
          days: daily.days.slice(0, 6),
          incidentCount: 1,
          incidentSeconds: 239,
        }}
        now={NOW}
        period="7d"
        raw={[]}
        timezone={TZ}
      />,
    ).container
    expect(ended.textContent).toContain('장애 1번, 합계 3분')
    const [bars] = container.querySelectorAll('[role=application]')
    fireEvent.keyDown(bars, { key: 'End' })
    expect(container.querySelector('output')?.textContent).toBe(
      '12월 21일 · 가용률 100% 장애 12분째 (14:02~진행 중)',
    )
    fireEvent.keyDown(bars, { key: 'ArrowLeft' })
    expect(container.querySelector('output')?.textContent).toBe(
      '12월 20일 · 가용률 99.79% 장애 3분 (09:12~09:15)',
    )
    fireEvent.keyDown(bars, { key: 'Home' })
    expect(container.querySelector('output')?.textContent).toBe(
      '12월 15일 · 기록 없음',
    )
  })

  it('says 장애 없음 and leaves out the start date it does not know', () => {
    const quiet = {
      ...daily,
      days: [day('2026-12-21')],
      firstCheckedAt: null,
      incidentCount: 0,
      incidentSeconds: 0,
    }
    const { container } = render(
      <ResponseChart
        daily={quiet}
        now={NOW}
        period="90d"
        raw={[]}
        timezone={TZ}
      />,
    )
    expect(container.textContent).toContain('90일 가용률 99.91%장애 없음')
    expect(container.textContent).not.toContain('기록 시작일')
    expect(
      render(
        <ResponseChart
          daily={{ ...quiet, days: [] }}
          now={NOW}
          period="30d"
          raw={[]}
          timezone={TZ}
        />,
      ).container.textContent,
    ).toContain('30일 가용률')
  })

  it('switches periods through a transition, grey while it loads', () => {
    push.mockClear()
    const { container } = render(
      <ResponseCard
        daily={null}
        monitorId={4}
        now={NOW}
        period="24h"
        raw={[]}
        timezone={TZ}
        waiting={false}
      />,
    )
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

  it('shows 첫 확인을 기다리는 중 before the first check (04-4)', () => {
    const { container } = render(
      <ResponseCard
        daily={null}
        monitorId={4}
        now={NOW}
        period="7d"
        raw={[]}
        timezone={TZ}
        waiting
      />,
    )
    expect(container.textContent).toContain('첫 확인을 기다리는 중')
    expect(container.querySelector('[role=application]')).toBeNull()
  })
})

describe('CheckHistory', () => {
  const item = (i: number, ok = true) => ({
    checkedAt: new Date(NOW.getTime() - i * 60_000).toISOString(),
    latencyMs: ok ? 220 : null,
    ok,
    text: ok ? '응답 코드 200' : '응답 코드 503',
  })

  it('lists checks and pages through them, keeping the filters', () => {
    const { container } = render(
      <CheckHistory
        failedOnly
        history={{
          items: [item(0, false), item(1)],
          page: 3,
          pageSize: 10,
          total: 120,
        }}
        monitorId={4}
        now={NOW}
        period="7d"
        timezone={TZ}
      />,
    )
    expect(container.textContent).toContain('14:14:00실패-응답 코드 503')
    expect(container.textContent).toContain('14:13:00성공220ms응답 코드 200')
    const pager = [...container.querySelectorAll('nav a')]
    expect(pager.map((a) => a.getAttribute('href'))).toEqual([
      '/monitors/4?period=7d&failed=1&page=2',
      '/monitors/4?period=7d&failed=1',
      '/monitors/4?period=7d&failed=1&page=2',
      '/monitors/4?period=7d&failed=1&page=3',
      '/monitors/4?period=7d&failed=1&page=4',
      '/monitors/4?period=7d&failed=1&page=5',
      '/monitors/4?period=7d&failed=1&page=4',
    ])
    expect(container.querySelector('[aria-current=page]')?.textContent).toBe(
      '3',
    )
    expect(
      (container.querySelector('input[name=period]') as HTMLInputElement).value,
    ).toBe('7d')
  })

  it('says why the list is empty and has no pager', () => {
    const empty = { items: [], page: 1, pageSize: 10, total: 0 }
    const all = render(
      <CheckHistory
        failedOnly={false}
        history={empty}
        monitorId={4}
        now={NOW}
        timezone={TZ}
      />,
    ).container
    expect(all.textContent).toContain('아직 확인 기록이 없습니다.')
    expect(all.querySelector('nav')).toBeNull()
    expect(all.querySelector('input[name=period]')).toBeNull()
    expect(
      render(
        <CheckHistory
          failedOnly
          history={empty}
          monitorId={4}
          now={NOW}
          timezone={TZ}
        />,
      ).container.textContent,
    ).toContain('실패한 확인이 없습니다.')
  })

  it('windows five page numbers', () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3])
    expect(pageWindow(1, 12)).toEqual([1, 2, 3, 4, 5])
    expect(pageWindow(12, 12)).toEqual([8, 9, 10, 11, 12])
    const first = render(
      <CheckHistory
        failedOnly={false}
        history={{ items: [item(0)], page: 1, pageSize: 10, total: 20 }}
        monitorId={4}
        now={NOW}
        timezone={TZ}
      />,
    ).container
    const links = [...first.querySelectorAll('nav a')]
    expect(links[0].getAttribute('aria-disabled')).toBe('true')
    expect(links.at(-1)?.getAttribute('href')).toBe('/monitors/4?page=2')
  })
})

describe('RecentIncidents', () => {
  it('lists outages and opens their detail', () => {
    const { container } = render(
      <RecentIncidents
        incidents={[
          {
            cause: '시간 초과 30초',
            closedByPause: false,
            durationSeconds: 180,
            id: 3,
            resolvedAt: '2026-11-03T00:15:00Z',
            startedAt: '2026-11-03T00:12:00Z',
          },
          {
            cause: null,
            closedByPause: false,
            durationSeconds: 719,
            id: 4,
            resolvedAt: null,
            startedAt: '2026-12-21T05:02:00Z',
          },
          {
            cause: '응답 코드 503',
            closedByPause: true,
            durationSeconds: 780,
            id: 5,
            resolvedAt: '2026-11-06T05:15:00Z',
            startedAt: '2026-11-06T05:02:00Z',
          },
        ]}
        now={NOW}
        timezone={TZ}
      />,
    )
    expect(container.textContent).toContain(
      '11/03 09:1211/03 09:153분시간 초과 30초',
    )
    // An ongoing outage counts like 장애 띠, not from the API's seconds.
    expect(container.textContent).toContain('12/21 14:02진행 중12분째접속 실패')
    expect(
      [...container.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    ).toEqual(['/incidents/3', '/incidents/4', '/incidents/5'])
    // 04-7: the pause ended it, not a recovery.
    expect(container.textContent).toContain(
      '11/06 14:0211/06 14:15 · 감시 중지로 종료13분응답 코드 503',
    )
  })

  it('reads differently before the first check', () => {
    expect(
      render(<RecentIncidents incidents={[]} now={NOW} timezone={TZ} />)
        .container.textContent,
    ).toContain('지난 90일 동안 장애가 없었습니다.')
    expect(
      render(<RecentIncidents incidents={[]} now={NOW} timezone={TZ} waiting />)
        .container.textContent,
    ).toContain('아직 장애가 없습니다.')
  })
})

describe('MonitorHeading and DeleteMonitor (04-6)', () => {
  let opened: { mockRestore: () => void }
  let closed: { mockRestore: () => void }
  beforeEach(() => {
    opened = spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(
      function (this: HTMLDialogElement) {
        this.setAttribute('open', '')
      },
    )
    closed = spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(
      function (this: HTMLDialogElement) {
        this.removeAttribute('open')
        this.dispatchEvent(new Event('close'))
      },
    )
  })
  afterEach(() => {
    opened.mockRestore()
    closed.mockRestore()
  })

  const monitor = {
    id: 4,
    intervalSeconds: 60,
    timeoutSeconds: 30,
    kind: 'http' as const,
    name: 'Braillify Studio',
    status: 'up' as const,
    tags: ['운영'],
    target: 'https://studio.braillify.kr',
  }
  const impact = { checks: 12_960, incidents: 2, statusPages: 1 }

  it('shows what is watched and the actions', () => {
    const { container } = render(
      <MonitorHeading
        impact={impact}
        monitor={monitor}
        now={NOW}
        timezone={TZ}
      />,
    )
    expect(container.querySelector('h2')?.textContent).toBe('Braillify Studio')
    expect(container.textContent).toContain(
      '웹https://studio.braillify.kr확인 주기 1분태그 운영',
    )
    expect(
      [...container.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    ).toEqual(['/', '/monitors/4/edit', '/monitors/new?copy=4'])
    expect(container.textContent).toContain('일시 정지')
  })

  it('offers 다시 켜기 when paused and shows a batch job like 04-3', () => {
    const { container } = render(
      <MonitorHeading
        impact={impact}
        monitor={{
          ...monitor,
          intervalSeconds: 86_400,
          kind: 'heartbeat',
          lastSignalAt: '2026-12-20T18:12:00Z',
          status: 'paused',
          tags: [],
          target: null,
          timeoutSeconds: 3600,
        }}
        now={NOW}
        timezone={TZ}
      />,
    )
    expect(container.textContent).toContain('다시 켜기')
    expect(container.textContent).toContain(
      '배치 작업마지막 신호 03:12확인 주기 하루 · 유예 1시간',
    )
    expect(container.textContent).not.toContain('태그')
    expect(
      (container.querySelector('input[name=paused]') as HTMLInputElement).value,
    ).toBe('true')
  })

  it('deletes, then opens the dashboard with 삭제했습니다', async () => {
    const { container } = render(
      <DeleteMonitor id={4} impact={impact} name="Braillify Studio" />,
    )
    await act(async () => {
      fireEvent.submit(container.querySelector('form') as HTMLElement)
    })
    expect(leftFor()).toBe('/?deleted=1')
  })

  it('enables 삭제 only for the exact name, focused on open', () => {
    const { container } = render(
      <DeleteMonitor id={4} impact={impact} name="Braillify Studio" />,
    )
    fireEvent.click(container.querySelector('button') as HTMLElement)
    const dialog = container.querySelector('dialog') as HTMLDialogElement
    expect(dialog.hasAttribute('open')).toBe(true)
    const field = dialog.querySelector(
      'input[name=confirmName]',
    ) as HTMLInputElement
    expect(document.activeElement).toBe(field)
    expect(dialog.textContent).toContain(
      '‘Braillify Studio’ 감시 대상을 삭제할까요?',
    )
    expect(dialog.textContent).toContain(
      '확인 기록 12,960건장애 이력 2건상태 페이지 연결 1곳',
    )
    const submit = dialog.querySelector(
      'button[type=submit]',
    ) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.change(field, { target: { value: 'Braillify' } })
    expect(submit.disabled).toBe(true)
    fireEvent.change(field, { target: { value: 'Braillify Studio' } })
    expect(submit.disabled).toBe(false)
    fireEvent.click(
      dialog.querySelector('button[aria-label="닫기"]') as HTMLElement,
    )
    expect(dialog.hasAttribute('open')).toBe(false)
    expect(field.value).toBe('')
  })

  it('leaves 0건 items out of what goes with it', () => {
    const some = render(
      <DeleteMonitor
        id={4}
        impact={{ checks: 1, incidents: 1, statusPages: 0 }}
        name="예약 신청 페이지"
      />,
    ).container
    expect(
      [...some.querySelectorAll('li')].map((li) => li.textContent),
    ).toEqual(['확인 기록 1건', '장애 이력 1건'])
    const none = render(
      <DeleteMonitor
        id={5}
        impact={{ checks: 0, incidents: 0, statusPages: 0 }}
        name="새 대상"
      />,
    ).container
    expect(none.querySelector('ul')).toBeNull()
    expect(none.textContent).toContain(
      '삭제하면 되돌릴 수 없습니다.확인을 위해',
    )
  })
})

describe('배치 작업 (04-3)', () => {
  const signal = {
    at: '2026-12-20T18:12:00Z',
    durationSeconds: 720,
    note: '백업 완료',
    ok: true,
  }
  const stats = (extra: Record<string, unknown> = {}) =>
    [
      ...render(
        <HeartbeatStats
          createdAt="2026-11-01T00:00:00Z"
          graceSeconds={3600}
          intervalSeconds={86_400}
          lastSignal={signal}
          now={NOW}
          timezone={TZ}
          uptime30d={100}
          {...extra}
        />,
      ).container.querySelectorAll('span'),
    ].map((s) => s.textContent)

  it('shows 마지막 신호, 다음 신호 예상, 유예 끝 and 30일 가용률', () => {
    expect(stats()).toEqual([
      '마지막 신호',
      '오늘 03:12',
      '소요 12분 · “백업 완료”',
      '다음 신호 예상',
      '내일 03:12',
      '유예 끝',
      '내일 04:12',
      '이때까지 신호가 없으면 실패',
      '30일 가용률',
      '100%',
    ])
  })

  it('reads a reported failure and a job that never called', () => {
    expect(
      stats({ lastSignal: { ...signal, durationSeconds: null, ok: false } }),
    ).toContain('실패 신호 받음 · “백업 완료”')
    expect(
      stats({ lastSignal: { ...signal, durationSeconds: null, note: null } }),
    ).toEqual(
      expect.arrayContaining(['마지막 신호', '오늘 03:12', '다음 신호 예상']),
    )
    const never = stats({ lastSignal: null, uptime30d: null })
    expect(never.slice(0, 3)).toEqual(['마지막 신호', '-', '아직 신호 없음'])
    // Windows run from when the job was added: 11/01 09:00 + a day (+ 1 hour).
    expect(never).toContain('11/02 09:00')
    expect(never).toContain('11/02 10:00')
  })

  it('shows the push address and a curl line with the token shortened', async () => {
    const token = '4f9c1a7e2b8d4e6f9a0b3c5d7e1f2a4b'.repeat(2)
    const url = `https://monitor.devfive.kr/api/push/${token}`
    expect(shortToken(url)).toBe(
      'https://monitor.devfive.kr/api/push/4f9c…2a4b',
    )
    const { container } = render(<SignalAddress monitorId={8} url={url} />)
    const codes = [...container.querySelectorAll('code')]
    expect(codes.map((c) => c.textContent)).toEqual([
      url,
      'curl -fsS "https://monitor.devfive.kr/api/push/4f9c…2a4b?status=up&msg=백업%20완료&ping=720"',
    ])
    // The title (and the copy) carry the whole command.
    expect(codes[1].getAttribute('title')).toBe(
      `curl -fsS "${url}?status=up&msg=백업%20완료&ping=720"`,
    )
    expect(container.textContent).toContain(
      '실패를 알릴 때는 status=down으로 보내면 바로 장애로 기록합니다.',
    )
  })

  it('asks before making a new address, then says it is made', async () => {
    const opened = spyOn(
      HTMLDialogElement.prototype,
      'showModal',
    ).mockImplementation(function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    })
    const closed = spyOn(
      HTMLDialogElement.prototype,
      'close',
    ).mockImplementation(function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    })
    const { container } = render(<RotateToken id={8} />)
    fireEvent.click(container.querySelector('button') as HTMLElement)
    const dialog = container.querySelector('dialog') as HTMLDialogElement
    expect(dialog.hasAttribute('open')).toBe(true)
    expect(dialog.textContent).toContain('신호 주소를 다시 만들까요?')
    expect(
      (dialog.querySelector('input[name=id]') as HTMLInputElement).value,
    ).toBe('8')
    fireEvent.click(
      dialog.querySelector('button[aria-label="닫기"]') as HTMLElement,
    )
    expect(dialog.hasAttribute('open')).toBe(false)
    expect(dialog.textContent).toContain(
      '바꾸기 전에는 신호가 들어오지 않아 유예 시간이 지나면 장애로 기록됩니다.',
    )
    fireEvent.click(container.querySelector('button') as HTMLElement)
    await act(async () => {
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    })
    expect(dialog.hasAttribute('open')).toBe(false)
    expect(
      [...container.querySelectorAll('output')].map((o) => o.textContent),
    ).toContain('새 신호 주소를 만들었습니다')
    opened.mockRestore()
    closed.mockRestore()
  })

  it('lists 신호 기록 with 소요 시간 and the job message', () => {
    const { container } = render(
      <CheckHistory
        failedOnly={false}
        history={{
          items: [
            {
              checkedAt: '2026-12-20T18:12:00Z',
              durationSeconds: 720,
              latencyMs: null,
              ok: true,
              text: '백업 완료',
            },
            {
              checkedAt: '2026-12-19T18:12:00Z',
              latencyMs: null,
              ok: false,
              text: '유예 시간이 지나도 신호 없음',
            },
          ],
          page: 1,
          pageSize: 10,
          total: 2,
        }}
        job
        monitorId={8}
        now={NOW}
        timezone={TZ}
      />,
    )
    expect(container.querySelector('h3')?.textContent).toBe('신호 기록')
    expect(
      [...container.querySelectorAll('th')].map((th) => th.textContent),
    ).toEqual(['시각', '결과', '소요 시간', '내용'])
    expect(container.textContent).toContain('12/21 03:12성공12분백업 완료')
    expect(container.textContent).toContain(
      '12/20 03:12실패-유예 시간이 지나도 신호 없음',
    )
    const empty = { items: [], page: 1, pageSize: 10, total: 0 }
    expect(
      render(
        <CheckHistory
          failedOnly={false}
          history={empty}
          job
          monitorId={8}
          now={NOW}
          timezone={TZ}
        />,
      ).container.textContent,
    ).toContain('아직 신호 기록이 없습니다.')
    expect(
      render(
        <CheckHistory
          failedOnly
          history={empty}
          job
          monitorId={8}
          now={NOW}
          timezone={TZ}
        />,
      ).container.textContent,
    ).toContain('실패한 기록이 없습니다.')
  })
})

describe('Mobile 360 (04-M, 04-M2)', () => {
  let opened: { mockRestore: () => void }
  let closed: { mockRestore: () => void }
  beforeEach(() => {
    opened = spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(
      function (this: HTMLDialogElement) {
        this.setAttribute('open', '')
      },
    )
    closed = spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(
      function (this: HTMLDialogElement) {
        this.removeAttribute('open')
      },
    )
  })
  afterEach(() => {
    opened.mockRestore()
    closed.mockRestore()
  })

  const stats = (extra: Record<string, unknown> = {}) =>
    [
      ...render(
        <MobileMonitorStats
          avgLatency24h={188}
          down
          lastLatencyMs={236}
          now={NOW}
          uptime24h={98.61}
          uptime30d={99.82}
          {...extra}
        />,
      ).container.querySelectorAll('span'),
    ].map((s) => s.textContent)

  it('puts 가용률 first, two by two, with 인증서 for HTTPS', () => {
    expect(stats({ certExpiresAt: '2027-02-20T05:14:00Z' })).toEqual([
      '24시간 가용률',
      '98.61%',
      '30일 가용률',
      '99.82%',
      '24시간 평균',
      '188ms',
      '인증서',
      '61일 남음',
    ])
    expect(stats({ certExpiresAt: null }).at(-1)).toBe('-')
    expect(stats({ certExpiresAt: '2026-12-19T05:14:00Z' }).at(-1)).toBe(
      '2일 지남',
    )
    expect(stats().slice(-2)).toEqual(['지금 응답 시간', '236ms'])
  })

  it('lists the latest four checks and adds ten a press of 더 보기', () => {
    const items = Array.from({ length: 16 }, (_, i) => ({
      checkedAt: new Date(NOW.getTime() - i * 60_000).toISOString(),
      latencyMs: i === 0 ? null : 182,
      ok: i !== 0,
      text: i === 0 ? '응답 코드 503' : '응답 코드 200',
    }))
    const list = (more: number, total = 16, job = false) =>
      render(
        <MobileRecentChecks
          items={items.slice(0, MOBILE_ROWS + MOBILE_MORE * more)}
          job={job}
          monitorId={job ? 8 : 1}
          more={more}
          now={NOW}
          timezone={TZ}
          total={total}
        />,
      ).container
    const few = list(0)
    expect(few.querySelector('h3')?.textContent).toBe('최근 확인')
    expect(few.textContent).toContain('14:14실패응답 코드 503')
    expect(few.textContent).toContain('14:13성공182ms')
    expect(few.textContent).not.toContain('14:10')
    expect([MOBILE_ROWS, MOBILE_MORE]).toEqual([4, 10])
    const link = few.querySelector('a') as HTMLAnchorElement
    expect(link.textContent).toBe('확인 기록 더 보기')
    expect(link.getAttribute('href')).toBe('/monitors/1?more=1')
    // ⌄: the rows come under the ones shown.
    expect(link.querySelector('[style*="caret-down"]')).not.toBeNull()
    const more = list(1)
    expect(more.textContent).toContain('14:01')
    expect(more.querySelector('a')?.getAttribute('href')).toBe(
      '/monitors/1?more=2',
    )
    expect(list(1, 14).querySelector('a')).toBeNull()
    const job = list(0, 16, true)
    expect(job.querySelector('h3')?.textContent).toBe('신호 기록')
    // 04-3 on the phone (명세 32:26393): a card each — 시각 and 결과, 소요 시간, 내용.
    const cards = [...job.querySelectorAll('ul[aria-label="신호 기록"] > li')]
    expect(cards).toHaveLength(4)
    expect(cards[1].textContent).toBe('14:13성공응답 코드 200')
    expect(job.querySelector('a')?.textContent).toBe('신호 기록 더 보기')
    // The ten a press adds come as one block that opens downward.
    const jobMore = list(1, 16, true)
    const added = jobMore.querySelector('[data-motion="grow"]')
    expect(added?.querySelectorAll('li')).toHaveLength(10)
  })

  it('shows a batch job with no signals yet, and how long one ran', () => {
    const empty = render(
      <MobileRecentChecks
        items={[]}
        job
        monitorId={8}
        more={0}
        now={NOW}
        timezone={TZ}
        total={0}
      />,
    ).container
    expect(empty.textContent).toBe('신호 기록아직 신호 기록이 없습니다.')
    const ran = render(
      <MobileRecentChecks
        items={[
          {
            checkedAt: NOW.toISOString(),
            durationSeconds: 60,
            latencyMs: null,
            ok: true,
            text: '-',
          },
        ]}
        job
        monitorId={8}
        more={0}
        now={NOW}
        timezone={TZ}
        total={1}
      />,
    ).container
    expect(ran.querySelector('li')?.textContent).toBe('14:14성공소요 1분')
  })

  it('says how long a batch job ran when it sent no message (04-M)', () => {
    const at = NOW.toISOString()
    expect(
      mobileDetail(
        {
          checkedAt: at,
          durationSeconds: 60,
          latencyMs: null,
          ok: true,
          text: '-',
        },
        true,
      ),
    ).toBe('소요 1분')
    expect(
      mobileDetail(
        { checkedAt: at, latencyMs: null, ok: true, text: '-' },
        true,
      ),
    ).toBe('-')
    expect(
      mobileDetail(
        {
          checkedAt: at,
          durationSeconds: 60,
          latencyMs: null,
          ok: true,
          text: '백업 완료',
        },
        true,
      ),
    ).toBe('백업 완료')
    expect(
      mobileDetail(
        { checkedAt: at, latencyMs: null, ok: false, text: '신호 없음' },
        true,
      ),
    ).toBe('신호 없음')
    expect(
      mobileDetail(
        { checkedAt: at, latencyMs: null, ok: true, text: '성공' },
        false,
      ),
    ).toBe('성공')
  })

  it('says why the list is empty', () => {
    const empty = (job: boolean) =>
      render(
        <MobileRecentChecks
          items={[]}
          job={job}
          monitorId={1}
          more={0}
          now={NOW}
          timezone={TZ}
          total={0}
        />,
      ).container.textContent
    expect(empty(false)).toContain('아직 확인 기록이 없습니다.')
    expect(empty(true)).toContain('아직 신호 기록이 없습니다.')
  })

  it('gathers the actions in the ⋯ sheet', () => {
    const { container } = render(
      <>
        <MonitorSheet id={1} name="Golden5 API" paused={false} />
        <DeleteMonitor
          id={1}
          impact={{ checks: 3, incidents: 1, statusPages: 0 }}
          name="Golden5 API"
        />
      </>,
    )
    const more = container.querySelector(
      'button[aria-label="더 보기"]',
    ) as HTMLElement
    fireEvent.click(more)
    const sheet = container.querySelector('dialog') as HTMLDialogElement
    expect(sheet.hasAttribute('open')).toBe(true)
    expect(sheet.textContent).toBe('Golden5 API일시 정지수정복제삭제')
    expect(
      [...sheet.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    ).toEqual(['/monitors/1/edit', '/monitors/new?copy=1'])
    // A press inside the panel keeps it; one on the dimmed area closes it.
    fireEvent.click(sheet.querySelector('span') as HTMLElement)
    expect(sheet.hasAttribute('open')).toBe(true)
    fireEvent.click(sheet)
    expect(sheet.hasAttribute('open')).toBe(false)
    fireEvent.click(more)
    fireEvent.submit(sheet.querySelector('form') as HTMLFormElement)
    expect(sheet.hasAttribute('open')).toBe(false)
    // 삭제 closes the sheet and opens 04-6 with the name field focused.
    fireEvent.click(more)
    const remove = [...sheet.querySelectorAll('button')].find(
      (b) => b.textContent === '삭제',
    ) as HTMLElement
    fireEvent.click(remove)
    expect(sheet.hasAttribute('open')).toBe(false)
    const confirm = document.getElementById(
      'delete-monitor',
    ) as HTMLDialogElement
    expect(confirm.hasAttribute('open')).toBe(true)
    expect(document.activeElement).toBe(
      confirm.querySelector('input[name=confirmName]'),
    )
  })

  it('offers 다시 켜기 for a paused monitor', () => {
    const { container } = render(
      <MonitorSheet id={7} name="사내 NAS Ping" paused />,
    )
    expect(container.querySelector('dialog')?.textContent).toContain(
      '다시 켜기',
    )
    expect(
      (container.querySelector('input[name=paused]') as HTMLInputElement).value,
    ).toBe('true')
  })

  it('draws the compact graph with only the top value named', () => {
    const { container } = render(
      <LineChart
        compact
        label="응답 시간"
        points={[
          { detail: '성공 · 260ms', ok: true, title: '12:00', x: 0.5, y: 260 },
          { detail: '성공 · 250ms', ok: true, title: '12:01', x: 0.6, y: 250 },
        ]}
        ticks={[{ label: '지금', x: 1 }]}
      />,
    )
    const values = [...container.querySelectorAll('span')]
      .map((s) => s.textContent)
      .filter((t) => t?.endsWith('ms'))
    expect(values).toEqual(['300ms'])
    const chart = render(
      <ResponseChart
        daily={null}
        now={NOW}
        period="24h"
        raw={[]}
        timezone={TZ}
      />,
    ).container
    // PC and Mobile 360 graphs: the compact one names only 00:00, 12:00 and 지금, and drops one
    // that would run into 지금: at 14:14, 12:00 is 2h14m back, inside the last 3.6 hours.
    const [, compact] = [...chart.querySelectorAll('[role=application]')]
    const ticks = [
      ...(compact.parentElement as HTMLElement).querySelectorAll(
        ':scope > span',
      ),
    ]
      .map((s) => s.textContent)
      .filter((t) => t && !t.endsWith('ms'))
    expect(ticks).toEqual(['00:00', '지금'])
    // 01:30 in Seoul: 00:00 would sit on 지금 in the narrow graph; the PC one still has room.
    const late = render(
      <ResponseChart
        daily={null}
        now={new Date('2026-12-20T16:30:00Z')}
        period="24h"
        raw={[]}
        timezone={TZ}
      />,
    ).container
    const [wide, narrow] = [...late.querySelectorAll('[role=application]')]
    const names = (el: Element) =>
      [...(el.parentElement as HTMLElement).querySelectorAll(':scope > span')]
        .map((s) => s.textContent)
        .filter((t) => t && !t.endsWith('ms'))
    expect(names(narrow)).toEqual(['12:00', '지금'])
    expect(names(wide)).toEqual(['06:00', '12:00', '18:00', '00:00', '지금'])
  })
})

describe('FlashToast', () => {
  const dom = (
    window as unknown as { happyDOM: { setURL: (u: string) => void } }
  ).happyDOM
  afterEach(() => dom.setURL('about:blank'))

  it('shows once and takes its flag out of the address when it is over', () => {
    dom.setURL('http://localhost:3000/?deleted=1&status=down')
    const later: (() => void)[] = []
    const timers = spyOn(globalThis, 'setTimeout').mockImplementation(((
      run: () => void,
    ) => {
      later.push(run)
      return 0
    }) as unknown as typeof setTimeout)
    const { container } = render(
      <FlashToast param="deleted" text="삭제했습니다" />,
    )
    timers.mockRestore()
    expect(container.querySelector('output')?.textContent).toBe('삭제했습니다')
    // Still there while the toast shows: a refresh now keeps rendering it.
    expect(window.location.search).toBe('?deleted=1&status=down')
    for (const run of later) run()
    expect(window.location.search).toBe('?status=down')
  })

  it('leaves the toast out of the server HTML so the region announces it', () => {
    const html = renderToString(
      <FlashToast param="deleted" text="삭제했습니다" />,
    )
    expect(html).toContain('<output')
    expect(html).not.toContain('삭제했습니다')
  })
})

import { afterEach, describe, expect, it, mock } from 'bun:test'

import {
  days,
  page,
  service,
} from '../../components/public-status/__tests__/fixtures'
import { API_ORIGIN } from '../api-origin'
import type { PageState } from '../page-state'
import {
  barsSummary,
  changeText,
  dayTone,
  endedIn,
  groupServices,
  loadPublicPage,
  maintenanceTime,
  noticeDay,
  overallText,
  publicPath,
  resolvedIn,
} from '../public-status'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

function answer(...replies: (Response | Error)[]) {
  const seen: string[] = []
  globalThis.fetch = mock(async (url: URL | string) => {
    seen.push(String(url))
    const next = replies.shift()
    if (next instanceof Error) throw next
    return next as Response
  }) as unknown as typeof fetch
  return seen
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status })

describe('loadPublicPage', () => {
  it('asks once when the page is in GMT+9', async () => {
    const seen = answer(json(page()))
    expect((await loadPublicPage('devfive'))?.title).toBe(
      '데브파이브 서비스 상태',
    )
    expect(seen).toEqual([`${API_ORIGIN}/api/public/status/devfive`])
  })

  it('asks again with the offset of a page in another time zone', async () => {
    const seen = answer(
      json(page({ timezone: 'America/New_York' })),
      json(page({ offsetMinutes: -300, timezone: 'America/New_York' })),
    )
    const got = await loadPublicPage(
      'devfive',
      new Date('2026-12-21T05:00:00Z'),
    )
    expect(got?.offsetMinutes).toBe(-300)
    expect(seen[1]).toBe(
      `${API_ORIGIN}/api/public/status/devfive?offsetMinutes=-300`,
    )
  })

  it('is null for an unknown page and throws on a failing API', async () => {
    answer(json({ message: '없음' }, 404))
    expect(await loadPublicPage('nope')).toBeNull()
    answer(json({}, 500))
    await expect(loadPublicPage('devfive')).rejects.toThrow(
      'public status page: 500',
    )
  })

  it('escapes the address name', () => {
    expect(publicPath('a b')).toBe('/api/public/status/a%20b')
  })
})

describe('day bars', () => {
  it('colours a day by what happened', () => {
    const [up, empty, maintenance, outage, ongoing] = days({
      1: { uptime: null },
      2: { maintenance: true },
      3: {
        incidentSeconds: 60,
        incidents: [
          {
            resolvedAt: '2026-09-26T01:01:00Z',
            startedAt: '2026-09-26T01:00:00Z',
          },
        ],
        maintenance: true,
      },
      4: {
        incidentSeconds: 60,
        incidents: [{ resolvedAt: null, startedAt: '2026-09-27T01:00:00Z' }],
      },
    })
    expect([up, empty, maintenance, outage, ongoing].map(dayTone)).toEqual([
      'up',
      'empty',
      'maintenance',
      'incident',
      'down',
    ])
  })

  it('says the 90 days in words before the bars', () => {
    expect(barsSummary(service())).toBe('90일 가용률 100%, 장애 없음')
    expect(
      barsSummary(
        service({
          days: days({ 3: { incidentSeconds: 60 }, 9: { incidentSeconds: 5 } }),
          uptime90d: 99.95,
        }),
      ),
    ).toBe('90일 가용률 99.95%, 장애 있던 날 2일')
    expect(barsSummary(service({ uptime90d: null }))).toBe(
      '90일 기록 없음, 장애 없음',
    )
  })
})

describe('groups and notices', () => {
  it('keeps the page order and runs of the same 묶음 together', () => {
    const groups = groupServices([
      service({ groupName: '웹', name: 'a' }),
      service({ groupName: '웹', name: 'b' }),
      service({ groupName: null, name: 'c' }),
      service({ groupName: '웹', name: 'd' }),
    ])
    expect(
      groups.map((g) => [g.name, g.services.map((s) => s.name).join('')]),
    ).toEqual([
      ['웹', 'ab'],
      [null, 'c'],
      ['웹', 'd'],
    ])
  })

  it('reads a past notice as day and how long it took', () => {
    const [n] = page().pastNotices
    expect(noticeDay(n.createdAt, 'Asia/Seoul')).toBe('12월 6일')
    expect(noticeDay('2026-12-05T16:00:00Z', 'Asia/Seoul')).toBe('12월 6일')
    expect(resolvedIn(n)).toBe('해결 · 9분')
    expect(resolvedIn({ ...n, resolvedAt: null })).toBe('해결 · 1분 미만')
  })

  it.each<[PageState, PageState[], string]>([
    ['operational', ['operational'], '모든 서비스가 정상입니다'],
    [
      'operational',
      ['operational', 'unwatched'],
      '감시 중인 모든 서비스가 정상입니다',
    ],
    ['outage', ['outage'], '모든 서비스에 장애가 있습니다'],
    [
      'outage',
      ['outage', 'unwatched'],
      '감시 중인 모든 서비스에 장애가 있습니다',
    ],
    [
      'degraded',
      ['operational', 'outage', 'unwatched'],
      '일부 서비스에 장애가 있습니다',
    ],
    [
      'maintenance',
      ['maintenance', 'operational', 'unwatched'],
      '일부 서비스가 점검 중입니다',
    ],
    [
      'maintenance',
      ['maintenance', 'maintenance'],
      '모든 서비스가 점검 중입니다',
    ],
    [
      'maintenance',
      ['maintenance', 'unwatched'],
      '감시 중인 모든 서비스가 점검 중입니다',
    ],
    ['unwatched', ['unwatched'], '모든 서비스의 감시가 중지되었습니다'],
  ])('headline of %s with %j (09-7)', (overall, states, said) => {
    expect(
      overallText(
        overall,
        states.map((state) => ({ state })),
      ),
    ).toBe(said)
  })

  it.each<[PageState, PageState, string]>([
    ['operational', 'unwatched', '서비스의 감시가 중지되었습니다'],
    ['unwatched', 'operational', '서비스의 감시를 다시 시작했습니다'],
    ['unwatched', 'outage', '서비스가 장애 상태로 바뀌었습니다'],
    ['maintenance', 'operational', '서비스가 정상으로 돌아왔습니다'],
  ])('toast from %s to %s (09-7)', (from, to, said) => {
    expect(
      changeText([service({ state: from })], [service({ state: to })]),
    ).toBe(`‘데브파이브 홈페이지’ ${said}`)
  })

  it('says a changed service once (09-4)', () => {
    const before = [
      service({ name: 'Golden5 API', state: 'outage' }),
      service(),
    ]
    expect(changeText(before, before)).toBeNull()
    expect(
      changeText(before, [service({ name: 'Golden5 API' }), service()]),
    ).toBe('‘Golden5 API’ 서비스가 정상으로 돌아왔습니다')
    expect(changeText([service()], [service({ state: 'maintenance' })])).toBe(
      '‘데브파이브 홈페이지’ 서비스가 점검 중 상태로 바뀌었습니다',
    )
    expect(changeText([service()], [service({ state: 'outage' })])).toBe(
      '‘데브파이브 홈페이지’ 서비스가 장애 상태로 바뀌었습니다',
    )
    expect(changeText([service()], [service({ state: 'degraded' })])).toBe(
      '‘데브파이브 홈페이지’ 서비스가 일부 장애 상태로 바뀌었습니다',
    )
    expect(
      changeText(before, [
        service({ name: 'Golden5 API' }),
        service({ state: 'outage' }),
      ]),
    ).toBe('서비스 2개의 상태가 바뀌었습니다')
    // A service that was not there before is not a change.
    expect(changeText([], [service()])).toBeNull()
  })
})

describe('지난 점검 (09-8)', () => {
  const past = {
    endedAt: '2026-12-20T05:32:00Z',
    plannedEnd: '2026-12-20T06:00:00Z',
    startsAt: '2026-12-20T05:00:00Z',
    targets: [],
    title: '배포 점검',
  }
  it.each([
    [
      '2026-12-20T05:32:00Z',
      '14:00~14:32 (GMT+9) · 예정보다 일찍 끝났습니다',
      '끝남 · 32분',
    ],
    ['2026-12-20T06:00:03Z', '14:00~15:00 (GMT+9)', '끝남 · 1시간'],
    [
      '2026-12-20T15:30:00Z',
      '14:00~12월 21일(월) 00:30 (GMT+9) · 예정보다 늦게 끝났습니다',
      '끝남 · 10시간 30분',
    ],
  ])('ended %s', (endedAt, time, badge) => {
    expect(maintenanceTime({ ...past, endedAt }, 'Asia/Seoul')).toBe(time)
    expect(endedIn({ ...past, endedAt })).toBe(badge)
  })
})

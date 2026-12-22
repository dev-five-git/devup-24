import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'
import { renderToString } from 'react-dom/server'

import { AutoSubmit } from '@/components/common/AutoSubmit'
import {
  allTags,
  filterMonitors,
  isFiltering,
  statusHref,
  withoutSearch,
} from '@/lib/filter'
import { EVENT, KIND_LABEL, uptimeLabel } from '@/lib/labels'
import { currentLatency, latencyLabel, subtitle } from '@/lib/rowText'

import { DeliveryBanner } from '../DeliveryBanner'
import { GettingStarted } from '../GettingStarted'
import { MobileStatusCounts } from '../MobileStatusCounts'
import { ProbeBanner } from '../ProbeBanner'
import { ProbeDetails } from '../ProbeDetails'
import { barTone, RecentBars, SLOTS } from '../RecentBars'
import { SecretsBanner } from '../SecretsBanner'
import { StatusCounts } from '../StatusCounts'
import { events, failing, monitors, moreKinds } from './fixtures'

// The query the router is at, for DashboardList. Its own mock, so another file's does not take
// useSearchParams away (test-preload.tsx).
let query = ''
mock.module('next/navigation', () => ({
  notFound: mock(),
  redirect: mock(),
  usePathname: mock().mockReturnValue('/'),
  useRouter: mock().mockReturnValue({ refresh: mock() }),
  useSearchParams: () => new URLSearchParams(query),
}))

const { byStatus, MonitorCards } = await import('../MonitorCards')
const { MonitorTable } = await import('../MonitorTable')
const { MonitorToolbar } = await import('../MonitorToolbar')
const { RecentEvents } = await import('../RecentEvents')

const NOW = new Date('2026-12-21T05:10:00Z')

beforeAll(() => setSystemTime(NOW))
afterAll(() => setSystemTime())

describe('labels', () => {
  it('writes uptime like the design', () => {
    expect(uptimeLabel(null)).toBe('-')
    expect(uptimeLabel(100)).toBe('100%')
    expect(uptimeLabel(99.9)).toBe('99.90%')
    expect(uptimeLabel(97.456)).toBe('97.46%')
  })

  it('names every kind and event', () => {
    expect(Object.values(KIND_LABEL)).toEqual([
      'DNS',
      '배치 작업',
      '웹',
      'JSON 값',
      'Ping',
      '포트',
    ])
    expect(EVENT.down.label).toBe('장애 시작')
    expect(EVENT.up.label).toBe('회복')
  })
})

describe('filterMonitors', () => {
  it('finds by name or address without case', () => {
    expect(
      filterMonitors(monitors, { q: ' golden5 ' }).map((m) => m.id),
    ).toEqual([1])
    expect(filterMonitors(monitors, { q: '10.0.0' }).map((m) => m.id)).toEqual([
      4,
    ])
    expect(filterMonitors(monitors, { q: '정산' }).map((m) => m.id)).toEqual([
      3,
    ])
    expect(filterMonitors(monitors, { q: '없는 이름' })).toEqual([])
  })

  it('filters by status and tag, and keeps all without a filter', () => {
    expect(filterMonitors(monitors, {})).toHaveLength(4)
    expect(filterMonitors(monitors, { q: '  ' })).toHaveLength(4)
    expect(
      filterMonitors(monitors, { status: 'down' }).map((m) => m.id),
    ).toEqual([1])
    expect(filterMonitors(monitors, { tag: '운영' }).map((m) => m.id)).toEqual([
      2,
    ])
    expect(filterMonitors(monitors, { status: 'up', tag: '배치' })).toEqual([])
  })

  it('lists tags once in Korean order', () => {
    expect(allTags(monitors)).toEqual(['배치', '외부 API', '운영', '웹'])
  })
})

describe('StatusCounts', () => {
  it('outlines 장애 only while something is down', () => {
    const counts = {
      down: 1,
      paused: 1,
      pending: 1,
      total: 4,
      unchecked: 0,
      up: 1,
    }
    const { container } = render(<StatusCounts counts={counts} filter={{}} />)
    expect(container).toMatchSnapshot()
    const quiet = render(
      <StatusCounts counts={{ ...counts, down: 0 }} filter={{}} />,
    ).container
    expect(quiet.innerHTML).not.toBe(container.innerHTML)
    expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(
      '상태별 개수',
    )
  })

  it('sets the status filter and returns to 전체 from the chosen card', () => {
    const counts = {
      down: 1,
      paused: 1,
      pending: 1,
      total: 4,
      unchecked: 0,
      up: 1,
    }
    const links = (filter: { q?: string; status?: string; tag?: string }) =>
      [
        ...render(
          <StatusCounts counts={counts} filter={filter} />,
        ).container.querySelectorAll('section > a'),
      ].map((a) => [
        a.textContent,
        a.getAttribute('href'),
        a.getAttribute('aria-current'),
      ])
    expect(links({})).toEqual([
      ['전체4', '/', null],
      ['정상1', '/?status=up', null],
      ['장애1', '/?status=down', null],
      ['확인 중1', '/?status=pending', null],
      ['일시 정지1', '/?status=paused', null],
    ])
    expect(links({ q: '쇼핑', status: 'down', tag: '운영' })).toEqual([
      ['전체4', '/?q=%EC%87%BC%ED%95%91&tag=%EC%9A%B4%EC%98%81', null],
      [
        '정상1',
        '/?q=%EC%87%BC%ED%95%91&status=up&tag=%EC%9A%B4%EC%98%81',
        null,
      ],
      ['장애1', '/?q=%EC%87%BC%ED%95%91&tag=%EC%9A%B4%EC%98%81', 'true'],
      [
        '확인 중1',
        '/?q=%EC%87%BC%ED%95%91&status=pending&tag=%EC%9A%B4%EC%98%81',
        null,
      ],
      [
        '일시 정지1',
        '/?q=%EC%87%BC%ED%95%91&status=paused&tag=%EC%9A%B4%EC%98%81',
        null,
      ],
    ])
  })
})

describe('statusHref', () => {
  it('keeps search and tag, toggles the status', () => {
    expect(statusHref({}, 'down')).toBe('/?status=down')
    expect(statusHref({ status: 'down' }, 'down')).toBe('/')
    expect(statusHref({ status: 'up' }, 'down')).toBe('/?status=down')
    expect(statusHref({ q: '  ', status: 'up' })).toBe('/')
    expect(statusHref({ q: 'api', tag: '운영' })).toBe(
      '/?q=api&tag=%EC%9A%B4%EC%98%81',
    )
  })
})

describe('RecentBars', () => {
  it('pads to 30 slots and reports failures to screen readers', () => {
    const { container } = render(<RecentBars recent={failing.slice(-5)} />)
    expect(container.querySelectorAll('[aria-hidden]')).toHaveLength(SLOTS)
    expect(container.textContent).toBe('최근 5회 중 3회 실패')
    expect(container).toMatchSnapshot()
  })

  it('keeps only the latest 30 checks', () => {
    const many = [
      ...failing,
      ...failing.map((c) => ({ ...c, checkedAt: `x${c.checkedAt}` })),
    ]
    const { container } = render(<RecentBars recent={many} />)
    expect(container.querySelectorAll('[aria-hidden]')).toHaveLength(SLOTS)
    expect(container.textContent).toBe('최근 30회 중 3회 실패')
  })
})

const TZ = 'Asia/Seoul'

describe('rowText', () => {
  it('writes the second line for each kind', () => {
    expect(subtitle({ kind: 'http', target: 'https://a.kr' }, TZ, NOW)).toBe(
      'https://a.kr',
    )
    expect(subtitle({ kind: 'json', target: null }, TZ, NOW)).toBe('')
    expect(
      subtitle({ kind: 'port', port: 587, target: 'mail.devfive.kr' }, TZ, NOW),
    ).toBe('mail.devfive.kr : 587')
    expect(
      subtitle(
        { kind: 'port', port: null, target: 'mail.devfive.kr' },
        TZ,
        NOW,
      ),
    ).toBe('mail.devfive.kr')
    expect(subtitle({ kind: 'port', target: null }, TZ, NOW)).toBe('')
    expect(
      subtitle(
        { dnsRecordType: 'mx', kind: 'dns', target: 'devfive.kr' },
        TZ,
        NOW,
      ),
    ).toBe('devfive.kr · MX 레코드')
    expect(subtitle({ kind: 'dns', target: 'devfive.kr' }, TZ, NOW)).toBe(
      'devfive.kr · A 레코드',
    )
    expect(subtitle({ kind: 'dns', target: null }, TZ, NOW)).toBe(' · A 레코드')
  })

  it('shows the last batch signal or that none came yet', () => {
    expect(
      subtitle(
        {
          kind: 'heartbeat',
          lastSignalAt: '2026-12-20T18:12:00Z',
          target: null,
        },
        TZ,
        NOW,
      ),
    ).toBe('마지막 신호 03:12')
    expect(
      subtitle(
        {
          kind: 'heartbeat',
          lastSignalAt: '2026-12-19T09:30:00Z',
          target: null,
        },
        TZ,
        NOW,
      ),
    ).toBe('마지막 신호 12/19 18:30')
    expect(
      subtitle(
        { kind: 'heartbeat', lastSignalAt: null, target: null },
        TZ,
        NOW,
      ),
    ).toBe('아직 신호 없음')
  })

  it('never shows 0ms', () => {
    expect(latencyLabel(null)).toBe('-')
    expect(latencyLabel(0)).toBe('1ms 미만')
    expect(latencyLabel(1)).toBe('1ms')
    expect(latencyLabel(182)).toBe('182ms')
  })

  it('has no 지금 응답 시간 while paused (검수 01:24)', () => {
    expect(currentLatency({ status: 'paused', lastLatencyMs: 316 })).toBeNull()
    expect(currentLatency({ status: 'up', lastLatencyMs: 182 })).toBe(182)
    expect(currentLatency({ status: 'down', lastLatencyMs: null })).toBeNull()
    expect(currentLatency({ status: 'pending' })).toBeNull()
  })
})

describe('isFiltering and withoutSearch', () => {
  it('knows when the list is narrowed', () => {
    expect(isFiltering({})).toBe(false)
    expect(isFiltering({ q: '  ', status: '', tag: '' })).toBe(false)
    expect(isFiltering({ q: '쇼핑몰' })).toBe(true)
    expect(isFiltering({ status: 'down' })).toBe(true)
    expect(isFiltering({ tag: '운영' })).toBe(true)
  })

  it('clears only the search words', () => {
    expect(withoutSearch({ q: 'a' })).toBe('/')
    expect(withoutSearch({ q: 'a', status: 'down', tag: '운영' })).toBe(
      `/?status=down&tag=${encodeURIComponent('운영')}`,
    )
  })
})

describe('MonitorTable', () => {
  it('renders the SCR-03 rows as a table', () => {
    const { container } = render(
      <MonitorTable customers={null} now={NOW} rows={monitors} timezone={TZ} />,
    )
    expect(container.querySelectorAll('tbody tr')).toHaveLength(4)
    expect(
      container.querySelector('tbody tr:nth-child(3) td:nth-child(2)')
        ?.textContent,
    ).toBe('야간 정산 배치아직 신호 없음')
    expect(container.querySelectorAll('th[scope="col"]')).toHaveLength(8)
    const boxes = [
      ...container.querySelectorAll<HTMLInputElement>('input[name="ids"]'),
    ]
    expect(boxes.map((b) => [b.value, b.dataset.paused])).toEqual([
      ['1', 'false'],
      ['2', 'false'],
      ['3', 'false'],
      ['4', 'true'],
    ])
    expect(
      container.querySelector('input[data-select-all]')?.closest('label')
        ?.textContent,
    ).toBe('모두 선택')
    // Pressing the cell beside the box is pressing the box (명세 42:42658).
    const beside = boxes[0].closest('label')?.lastElementChild as HTMLElement
    fireEvent.click(beside)
    expect(boxes[0].checked).toBe(true)
    fireEvent.click(beside)
    expect(boxes[0].checked).toBe(false)
    expect(boxes[0].closest('label')?.textContent).toBe('Golden5 API 선택')
    expect(container.querySelector('caption')?.textContent).toBe('감시 목록')
    expect(container.querySelector('a')?.getAttribute('href')).toBe(
      '/monitors/1',
    )
    expect(container).toMatchSnapshot()
  })

  it('writes port, DNS and batch rows like the design', () => {
    const { container } = render(
      <MonitorTable
        customers={null}
        now={NOW}
        rows={moreKinds}
        timezone={TZ}
      />,
    )
    const firstCells = [
      ...container.querySelectorAll('tbody tr td:nth-child(2)'),
    ].map((td) => td.textContent)
    expect(firstCells).toEqual([
      '메일 서버 (587)mail.devfive.kr : 587',
      'devfive.kr DNSdevfive.kr · A 레코드',
      '야간 백업마지막 신호 03:12',
    ])
    expect(container.textContent).toContain('1ms 미만')
    expect(container.textContent).not.toContain('0ms')
  })

  it('says nothing matched inside the table (SCR-03-4)', () => {
    const { container } = render(
      <MonitorTable customers={null} now={NOW} rows={[]} timezone={TZ} />,
    )
    expect(container.querySelectorAll('th[scope="col"]')).toHaveLength(8)
    expect(
      container.querySelector('td[colspan]')?.getAttribute('colspan'),
    ).toBe('8')
    expect(container.textContent).toContain('조건에 맞는 감시 대상이 없습니다')
    const reset = container.querySelector('tbody a')
    expect(reset?.getAttribute('href')).toBe('/')
    expect(reset?.getAttribute('type')).toBeNull()
    expect(reset?.textContent).toBe('필터 지우기')
    expect(container).toMatchSnapshot()
  })
})

describe('GettingStarted', () => {
  it('guides the first setup (SCR-03-2)', () => {
    const { container } = render(<GettingStarted customers={null} />)
    expect(container.querySelector('h2')?.textContent).toBe(
      '아직 감시하는 대상이 없습니다',
    )
    expect(container.querySelectorAll('ol li')).toHaveLength(3)
    expect(
      [...container.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    ).toEqual(['/monitors/new', '/channels'])
    expect(container).toMatchSnapshot()
  })
})

describe('MonitorToolbar', () => {
  it('keeps the current filter in a GET form', () => {
    const { container } = render(
      <MonitorToolbar
        customers={null}
        filter={{ q: 'golden', status: 'down', tag: '운영' }}
        tags={allTags(monitors)}
      />,
    )
    const form = container.querySelector('form')
    expect(form?.getAttribute('action')).toBe('/')
    expect(
      container.querySelector<HTMLInputElement>('input[name="q"]')?.value,
    ).toBe('golden')
    expect(
      container.querySelector<HTMLSelectElement>('select[name="status"]')
        ?.value,
    ).toBe('down')
    expect(
      container.querySelector<HTMLSelectElement>('select[name="tag"]')?.value,
    ).toBe('운영')
    expect(
      container.querySelector('a[href="/monitors/new"]')?.textContent,
    ).toBe('감시 대상 추가')
    expect(
      container
        .querySelector('a[aria-label="검색어 지우기"]')
        ?.getAttribute('href'),
    ).toBe(`/?status=down&tag=${encodeURIComponent('운영')}`)
    expect(container.querySelector('a[href="/"]')?.textContent).toBe(
      '필터 지우기',
    )
    expect(container).toMatchSnapshot()
  })

  it('shows 필터 지우기 for a status filter alone (SCR-03-3)', () => {
    const { container } = render(
      <MonitorToolbar customers={null} filter={{ status: 'down' }} tags={[]} />,
    )
    expect(container.querySelector('a[href="/"]')?.textContent).toBe(
      '필터 지우기',
    )
    expect(container.querySelector('a[aria-label="검색어 지우기"]')).toBeNull()
  })

  it('starts empty', () => {
    const { container } = render(
      <MonitorToolbar customers={null} filter={{}} tags={[]} />,
    )
    expect(
      container.querySelector<HTMLSelectElement>('select[name="status"]')
        ?.value,
    ).toBe('')
    expect(
      container.querySelectorAll('select[name="tag"] option'),
    ).toHaveLength(1)
    expect(container.textContent).not.toContain('필터 지우기')
    expect(container.querySelector('a[aria-label="검색어 지우기"]')).toBeNull()
  })

  it('follows a filter changed by a link (summary card, 필터 지우기)', () => {
    const view = render(
      <MonitorToolbar
        customers={null}
        filter={{ q: 'api', status: 'down' }}
        tags={[]}
      />,
    )
    const field = (name: string) =>
      view.container.querySelector<HTMLInputElement | HTMLSelectElement>(
        `[name="${name}"]`,
      )?.value
    expect([field('q'), field('status')]).toEqual(['api', 'down'])
    view.rerender(
      <MonitorToolbar customers={null} filter={{ status: 'up' }} tags={[]} />,
    )
    expect([field('q'), field('status')]).toEqual(['', 'up'])
    view.rerender(<MonitorToolbar customers={null} filter={{}} tags={[]} />)
    expect([field('q'), field('status')]).toEqual(['', ''])
  })
})

describe('AutoSubmit', () => {
  it('submits when a select changes, not when typing', () => {
    const { container } = render(
      <form>
        <AutoSubmit>
          <select aria-label="상태" defaultValue="">
            <option value="">전체</option>
            <option value="up">정상</option>
          </select>
          <input aria-label="찾기" />
        </AutoSubmit>
      </form>,
    )
    const form = container.querySelector('form') as HTMLFormElement
    const submit = mock(() => {})
    form.requestSubmit = submit
    fireEvent.change(container.querySelector('input') as HTMLInputElement, {
      target: { value: 'a' },
    })
    expect(submit).not.toHaveBeenCalled()
    fireEvent.change(container.querySelector('select') as HTMLSelectElement, {
      target: { value: 'up' },
    })
    expect(submit).toHaveBeenCalledTimes(1)
  })
})

describe('RecentEvents', () => {
  it('shows today as a time and other days with the date', () => {
    const { container } = render(
      <RecentEvents
        events={events}
        now={NOW}
        owners={null}
        timezone="Asia/Seoul"
      />,
    )
    const times = [
      ...container.querySelectorAll('tbody tr td:first-child'),
    ].map((td) => td.textContent)
    expect(times).toEqual(['14:02', '11/05 18:30', '10:10'])
    expect(container.querySelector('a')?.getAttribute('href')).toBe(
      '/incidents',
    )
    expect(container.querySelector('h2')?.textContent).toBe('최근 이벤트')
    expect(container).toMatchSnapshot()
  })
})

describe('확인 멈춤 among the counts (03-D3)', () => {
  const counts = {
    down: 1,
    paused: 2,
    pending: 0,
    total: 7,
    unchecked: 1,
    up: 3,
  }
  it.each([
    [
      'PC',
      <StatusCounts key="pc" counts={counts} filter={{}} />,
      ['전체7', '정상3', '장애1', '확인 중0', '확인 멈춤1', '일시 정지2'],
    ],
    [
      'the phone',
      <MobileStatusCounts key="phone" counts={counts} />,
      ['장애1', '확인 중0', '확인 멈춤1', '일시 정지2', '정상3'],
    ],
  ])('stands before 일시 정지 on %s', (_, view, shown) => {
    const section = render(view).container.querySelector('section')
    expect([...(section?.children ?? [])].map((c) => c.textContent)).toEqual(
      shown,
    )
  })

  it('filters the list', () => {
    const { container } = render(<StatusCounts counts={counts} filter={{}} />)
    expect(
      container.querySelector('a[href="/?status=unchecked"]')?.textContent,
    ).toBe('확인 멈춤1')
  })
})

describe('SecretsBanner (03-D3, 03-D3-2)', () => {
  const token = {
    customerName: '데브파이브(사내)',
    id: 4,
    lost: { auth: 'bearer' as const, headers: [] },
    name: '고객 문의 폼 API',
  }
  const key = {
    customerName: '가나다 복지관',
    id: 9,
    lost: { auth: null, headers: ['X-Api-Key'] },
    name: '예약 API',
  }
  const jandi = { customerName: '데브파이브(사내)', id: 2, name: '잔디 운영팀' }

  it('leads to every box to fill again, in the window and as rows on a phone', () => {
    const { container } = render(
      <SecretsBanner
        warning={{
          channels: [jandi],
          mail: true,
          monitors: [token, key],
          twoFactor: true,
        }}
      />,
    )
    expect(container.textContent).toContain(
      '저장한 토큰·비밀번호·웹훅 주소를 읽지 못합니다열쇠 파일(secret.key)이 바뀌었습니다. 감시 2개의 확인이 멈췄습니다. 알림 채널 1개와 메일로 알림을 보낼 수 없습니다. 2단계 인증 번호도 확인할 수 없습니다.',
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
      '메일 서버 다시 넣기',
      '2단계 인증 다시 켜기',
    ])
    press('닫기')
    expect(container.querySelector('dialog li')).toBeNull()
  })

  it('with only 2단계 인증 left, leads straight to it (03-D3-3)', () => {
    const { container } = render(
      <SecretsBanner
        warning={{ channels: [], mail: false, monitors: [], twoFactor: true }}
      />,
    )
    expect(container.textContent).toBe(
      '2단계 인증 번호를 확인할 수 없습니다열쇠 파일(secret.key)이 바뀌었습니다. 로그아웃하면 복구 코드로만 들어올 수 있으니 지금 껐다가 다시 켜 주세요.보안 설정 열기',
    )
    expect(container.querySelector('a')?.getAttribute('href')).toBe(
      '/settings/security',
    )
  })
})

describe('MobileStatusCounts', () => {
  it('shows four cards worst first and outlines 장애 while anything is down', () => {
    const counts = {
      down: 1,
      paused: 2,
      pending: 0,
      total: 6,
      unchecked: 0,
      up: 3,
    }
    const { container } = render(<MobileStatusCounts counts={counts} />)
    const cards = [...container.querySelectorAll('section > div')]
    expect(cards.map((card) => card.textContent)).toEqual([
      '장애1',
      '확인 중0',
      '일시 정지2',
      '정상3',
    ])
    expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(
      '상태별 개수',
    )
    expect(container).toMatchSnapshot()
  })
})

describe('MonitorCards', () => {
  it('puts 장애 first, then 확인 중, 일시 정지 and 정상', () => {
    expect(byStatus(monitors).map((m) => m.status)).toEqual([
      'down',
      'pending',
      'paused',
      'up',
    ])
    const maintenance = {
      ...monitors[1],
      id: 9,
      status: 'maintenance' as const,
    }
    expect(byStatus([monitors[1], maintenance]).map((m) => m.id)).toEqual([
      9, 2,
    ])
  })

  it('lists one card per monitor, each opening the monitor', () => {
    const { container } = render(
      <MonitorCards
        customers={null}
        now={NOW}
        rows={monitors}
        timezone="Asia/Seoul"
      />,
    )
    expect(container.querySelector('h2')?.textContent).toBe('감시 대상')
    expect(
      container.querySelector('section')?.getAttribute('aria-labelledby'),
    ).toBe(container.querySelector('h2')?.id)
    const links = [...container.querySelectorAll('li > a')]
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/monitors/1',
      '/monitors/3',
      '/monitors/4',
      '/monitors/2',
    ])
    expect(links.map((a) => a.textContent)).toEqual([
      'Golden5 APIhttps://api.golden5.kr/health장애최근 30회 중 3회 실패24시간 가용률97.50%',
      '야간 정산 배치아직 신호 없음확인 중최근 0회 중 0회 실패24시간 가용률-',
      '사내 NAS10.0.0.12일시 정지최근 5회 중 0회 실패24시간 가용률99.90%',
      'Braillify Studiohttps://studio.braillify.kr정상최근 30회 중 0회 실패24시간 가용률100%응답182ms',
    ])
    expect(container.textContent).toStartWith('감시 대상4')
    expect(links[0]).toMatchSnapshot()
  })

  it('spreads 6px bars across the card', () => {
    const card = render(<RecentBars recent={failing} wide />).container
    const table = render(<RecentBars recent={failing} />).container
    expect(card.innerHTML).not.toBe(table.innerHTML)
    expect(card.querySelectorAll('[aria-hidden]')).toHaveLength(SLOTS)
  })
})

describe('SCR-03-8 banners', () => {
  const probe = {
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
  }

  it('says when the shared failure began and how many failed', () => {
    const { container } = render(
      <ProbeBanner now={NOW} timezone="Asia/Seoul" warning={probe} />,
    )
    expect(container.textContent).toStartWith(
      '감시 서버의 인터넷 연결을 확인해 주세요13:58부터 외부 대상 9개 중 8개가 함께 실패했습니다. 대상마다 장애 알림을 보내지 않고 이 경고만 보냈습니다.자세히',
    )
    expect(container.firstElementChild).toMatchSnapshot()
  })

  it('opens and closes the failed targets window', () => {
    const shown: string[] = []
    // Restored in finally: a spy left on the prototype would leak into later tests.
    const show = spyOn(HTMLDialogElement.prototype, 'showModal')
    const hide = spyOn(HTMLDialogElement.prototype, 'close')
    try {
      const { container } = render(
        <ProbeDetails
          rows={[
            {
              failedAt: '13:58',
              id: 1,
              name: 'Golden5 API',
              reason: '연결 거부',
            },
          ]}
        />,
      )
      const dialog = container.querySelector('dialog') as HTMLDialogElement
      expect(dialog.getAttribute('aria-labelledby')).toBe('probe-details-title')
      expect(dialog.querySelector('h2')?.textContent).toBe(
        '함께 실패한 대상 1개',
      )
      expect(
        [...dialog.querySelectorAll('th')].map((th) => th.textContent),
      ).toEqual(['이름', '실패 시각', '이유'])
      expect(dialog.querySelector('tbody tr')?.textContent).toBe(
        'Golden5 API13:58연결 거부',
      )
      fireEvent.click(container.querySelector('button') as HTMLButtonElement)
      shown.push(dialog.open ? 'open' : 'closed')
      expect(show).toHaveBeenCalledTimes(1)
      fireEvent.click(
        dialog.querySelector('button[aria-label="닫기"]') as HTMLElement,
      )
      const buttons = [...dialog.querySelectorAll('button')]
      fireEvent.click(buttons.at(-1) as HTMLButtonElement)
      expect(hide).toHaveBeenCalledTimes(2)
    } finally {
      show.mockRestore()
      hide.mockRestore()
    }
    expect(shown).toEqual(['open'])
  })

  it('names the latest failed channel, the others and the time', () => {
    const one = render(
      <DeliveryBanner
        now={NOW}
        timezone="Asia/Seoul"
        warning={{
          alertAt: '2026-12-21T05:03:00Z',
          channelName: 'Slack #장애알림',
          count: 1,
          otherChannels: 0,
        }}
      />,
    ).container
    expect(one.textContent).toBe(
      '알림 1건을 보내지 못했습니다Slack #장애알림 · 14:03 · 1분 뒤, 5분 뒤 다시 보냈지만 모두 실패했습니다.알림 채널 확인',
    )
    expect(one.querySelector('a')?.getAttribute('href')).toBe('/channels')
    expect(one.querySelector('button')).toBeNull()
    const many = render(
      <DeliveryBanner
        now={NOW}
        timezone="Asia/Seoul"
        warning={{
          alertAt: '2026-12-21T05:03:00Z',
          channelName: 'Slack #장애알림',
          count: 3,
          otherChannels: 1,
        }}
      />,
    ).container
    expect(many.textContent).toStartWith(
      '알림 3건을 보내지 못했습니다Slack #장애알림 외 1곳 · 14:03 · ',
    )
    expect(one.firstElementChild).toMatchSnapshot()
  })

  it('lists 감시 서버 연결 회복 in 최근 이벤트', () => {
    const { container } = render(
      <RecentEvents
        events={[
          {
            id: 1,
            kind: 'probeRecovered',
            message: '지속 6분',
            monitorId: null,
            monitorName: '감시 서버',
            occurredAt: '2026-12-21T05:04:00Z',
          },
        ]}
        now={NOW}
        owners={new Map([[1, '가나다 복지관']])}
        timezone="Asia/Seoul"
      />,
    )
    // Nobody's: no customer under it, in 전체 보기 either.
    expect(container.querySelector('tbody tr')?.textContent).toBe(
      '14:04감시 서버 연결 회복감시 서버지속 6분',
    )
    expect(EVENT.probeOutage.label).toBe('감시 서버 인터넷 이상')
  })
})

describe('barTone', () => {
  it('draws failures before a confirmed outage as pending', () => {
    const at = '2026-12-21T05:00:00Z'
    expect(barTone({ checkedAt: at, ok: true, status: 'up' })).toBe('up')
    expect(barTone({ checkedAt: at, ok: false, status: 'pending' })).toBe(
      'pending',
    )
    expect(barTone({ checkedAt: at, ok: false, status: 'down' })).toBe('down')
    expect(barTone({ checkedAt: at, ok: true, status: 'maintenance' })).toBe(
      'maintenance',
    )
    // Checks recorded before the status was kept.
    expect(barTone({ checkedAt: at, ok: false })).toBe('down')
    expect(barTone({ checkedAt: at, ok: false, status: null })).toBe('down')
    const bars = render(
      <RecentBars
        recent={[
          { checkedAt: at, ok: false, status: 'pending' },
          { checkedAt: '2026-12-21T05:01:00Z', ok: false, status: 'down' },
        ]}
      />,
    ).container.querySelectorAll('[aria-hidden]')
    const [pending, down] = [...bars].slice(-2)
    expect(pending.className).not.toBe(down.className)
    expect(pending.getAttribute('style')).toBeNull()
  })
})

describe('DashboardList', () => {
  afterEach(() => {
    query = ''
  })
  const now = new Date('2026-12-21T05:14:00Z')
  const names = (container: Element) =>
    [...container.querySelectorAll('tbody tr')].map(
      (tr) => tr.querySelector('a')?.textContent ?? '',
    )

  it('follows the search of the address a page saved ahead opens at (체험판)', async () => {
    const { DashboardList, filterFromQuery } = await import('../DashboardList')
    // The page was made without a query.
    const html = renderToString(
      <DashboardList
        customers={null}
        filter={{}}
        monitors={monitors}
        now={now}
        timezone="Asia/Seoul"
      />,
    )
    expect(html).toContain('Braillify Studio')
    // Saved without a search, opened at ?q=golden: the list narrows in the browser.
    query = 'q=golden'
    const list = () => (
      <DashboardList
        customers={null}
        filter={{}}
        monitors={monitors}
        now={now}
        timezone="Asia/Seoul"
      />
    )
    const { container, rerender } = render(list())
    expect(names(container).every((n) => n.startsWith('Golden5 API'))).toBe(
      true,
    )
    expect(names(container)).toHaveLength(1)
    expect(
      (container.querySelector('input[name=q]') as HTMLInputElement).value,
    ).toBe('golden')
    // The next search shows its own rows, not the ones of the search before.
    query = 'q=braillify'
    rerender(list())
    expect(names(container).every((n) => n.startsWith('Braillify'))).toBe(true)
    expect(
      (container.querySelector('input[name=q]') as HTMLInputElement).value,
    ).toBe('braillify')
    expect(filterFromQuery('?status=down&tag=')).toEqual({
      q: undefined,
      status: 'down',
      tag: undefined,
    })
  })

  it("keeps the server's filter when the address asks for nothing more", async () => {
    const { DashboardList } = await import('../DashboardList')
    const { container } = render(
      <DashboardList
        customers={null}
        filter={{ q: 'golden' }}
        monitors={monitors}
        now={now}
        timezone="Asia/Seoul"
      />,
    )
    expect(names(container)).toHaveLength(1)
  })
})

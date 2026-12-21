import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
} from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'

import { AutoSubmit } from '../AutoSubmit'
import { allTags, filterMonitors } from '../filter'
import { EVENT, KIND_LABEL, uptimeLabel } from '../labels'
import { RecentBars, SLOTS } from '../RecentBars'
import { StatusCounts } from '../StatusCounts'
import { events, failing, monitors } from './fixtures'

mock.module('next/link', () => ({
  default: ({ children, ...props }: React.ComponentProps<'a'>) => (
    <a {...props}>{children}</a>
  ),
}))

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
    const counts = { down: 1, paused: 1, pending: 1, total: 4, up: 1 }
    const { container } = render(<StatusCounts counts={counts} />)
    expect(container).toMatchSnapshot()
    const quiet = render(
      <StatusCounts counts={{ ...counts, down: 0 }} />,
    ).container
    expect(quiet.innerHTML).not.toBe(container.innerHTML)
    expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(
      '상태별 개수',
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

describe('MonitorTable', () => {
  it('renders the SCR-03 rows as a table', () => {
    const { container } = render(<MonitorTable rows={monitors} />)
    expect(container.querySelectorAll('tbody tr')).toHaveLength(4)
    expect(container.querySelectorAll('th[scope="col"]')).toHaveLength(7)
    expect(container.querySelector('caption')?.textContent).toBe('감시 목록')
    expect(container.querySelector('a')?.getAttribute('href')).toBe(
      '/monitors/1',
    )
    expect(container).toMatchSnapshot()
  })
})

describe('MonitorToolbar', () => {
  it('keeps the current filter in a GET form', () => {
    const { container } = render(
      <MonitorToolbar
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
    expect(container).toMatchSnapshot()
  })

  it('starts empty', () => {
    const { container } = render(<MonitorToolbar filter={{}} tags={[]} />)
    expect(
      container.querySelector<HTMLSelectElement>('select[name="status"]')
        ?.value,
    ).toBe('')
    expect(
      container.querySelectorAll('select[name="tag"] option'),
    ).toHaveLength(1)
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
      <RecentEvents events={events} now={NOW} timezone="Asia/Seoul" />,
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

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { cookieJar } from '../../test-preload'

const get = mock()
const post = mock()
const put = mock()
const del = mock()
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: del, get, post, put }),
}))
const push = mock()
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/maintenances',
  useRouter: () => ({ push, refresh: mock(), replace: mock() }),
  useSearchParams: () => new URLSearchParams(),
}))

const { default: MaintenancesPage } =
  await import('@/app/(admin)/maintenances/page')
const { LiveContext } = await import('@/components/layout/live-context')

/** 2026-12-22 (화) 14:22 in Seoul. */
const NOW = new Date('2026-12-22T05:22:00Z')
const at = (day: number, time: string) =>
  new Date(`2026-12-${day}T${time}:00+09:00`).toISOString()

const own = {
  downCount: 0,
  id: 1,
  monitorCount: 2,
  name: '데브파이브(사내)',
  statusPageCount: 1,
  timezone: null,
}
const other = { ...own, id: 2, name: '가나다 복지관' }
const once = {
  customerId: 1,
  endsAt: at(27, '04:00'),
  id: 11,
  pages: ['데브파이브 서비스 상태'],
  repeat: null,
  runningUntil: null,
  startsAt: at(27, '03:00'),
  tags: [],
  targets: ['사내 위키'],
  timezone: 'Asia/Seoul',
  title: '사내 위키 서버 정기 점검',
}
const weekly = {
  ...once,
  id: 12,
  pages: [],
  repeat: {
    at: '03:00',
    days: [7],
    lengthMinutes: 60,
    skipped: [],
    until: null,
  },
  targets: ['야간 백업'],
  title: '주간 DB 백업 점검',
}
const turn = {
  ...once,
  endedAt: null,
  endsAt: at(22, '15:00'),
  id: 21,
  maintenanceId: 13,
  nextAt: null,
  plannedEnd: at(22, '15:00'),
  startsAt: at(22, '14:00'),
  still: null,
  title: '배포 점검',
}
const ended = {
  ...turn,
  endedAt: at(20, '14:32'),
  id: 22,
  plannedEnd: at(20, '15:00'),
  startsAt: at(20, '14:00'),
}

type Lists = { upcoming: object[]; running: object[]; ended: object[] }
const LISTS: Lists = {
  ended: [ended],
  running: [turn],
  upcoming: [once, weekly],
}

function serve(lists: Lists | undefined, customers: object[] = [own]) {
  get.mockImplementation(async (path: string) => ({
    data: {
      '/api/auth/me': { username: 'admin' },
      '/api/customers': customers,
      '/api/maintenances': lists,
    }[path],
  }))
}
const page = async (query?: { tab?: string; saved?: string }) =>
  render(
    await MaintenancesPage(
      query ? { searchParams: Promise.resolve(query) } : undefined,
    ),
  ).container

const rows = (c: HTMLElement) =>
  [...c.querySelectorAll('tbody tr')].map((r) =>
    [...r.querySelectorAll('td')].slice(0, 5).map((td) => td.textContent),
  )
const cards = (c: HTMLElement) =>
  [...c.querySelectorAll('main ul > li')].map((li) => li.textContent)
const button = (root: ParentNode, name: string) =>
  [...root.querySelectorAll('button')].find(
    (b) => b.textContent === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement
const press = (el: HTMLElement) =>
  act(async () => {
    fireEvent.click(el)
  })
const box = () => document.querySelector('dialog[open]') as HTMLElement
const toast = () =>
  [...document.querySelectorAll('output')].map((o) => o.textContent).join('')

let opened: { mockRestore: () => void }
let closed: { mockRestore: () => void }
beforeEach(() => {
  for (const m of [get, post, put, del, push, cookieJar.get]) m.mockReset()
  setSystemTime(NOW)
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
  setSystemTime()
  opened.mockRestore()
  closed.mockRestore()
})

describe('/maintenances (SCR-10)', () => {
  it('예정: once and every week, and how many there are', async () => {
    serve(LISTS)
    const container = await page()
    expect(
      [...container.querySelectorAll('nav a')].map((a) => [
        a.textContent,
        a.getAttribute('href'),
        a.getAttribute('aria-current'),
      ]),
    ).toEqual([
      ['예정 (2)', '/maintenances', 'page'],
      ['진행 중 (1)', '/maintenances?tab=running', null],
      ['끝남', '/maintenances?tab=ended', null],
    ])
    expect(container.querySelector('thead')?.textContent).toBe(
      '제목시간 (GMT+9)반복대상알릴 상태 페이지할 일',
    )
    expect(rows(container)).toEqual([
      [
        '사내 위키 서버 정기 점검',
        '12/27(일) 03:00~04:00',
        '한 번',
        '사내 위키',
        '데브파이브 서비스 상태',
      ],
      [
        '주간 DB 백업 점검',
        '매주 일요일 03:00~04:00다음 12/27(일)',
        '매주 일',
        '야간 백업',
        '-',
      ],
    ])
    // Under 768: 반복, and 알릴 상태 페이지 without one, are left out.
    expect(cards(container)[1]).toEndWith(
      '매주 일요일 03:00~04:00다음 12/27(일)대상야간 백업',
    )
    expect(
      container
        .querySelector('a[aria-label="주간 DB 백업 점검 수정"]')
        ?.getAttribute('href'),
    ).toBe('/maintenances/12')
    expect(get).toHaveBeenCalledWith('/api/maintenances', {
      query: { customerId: 1 },
    })
  })

  it('끝남: how each ended, with nothing to press', async () => {
    serve(LISTS)
    const container = await page({ tab: 'ended' })
    expect(rows(container)).toEqual([
      [
        '배포 점검',
        '12/20(일) 14:00~14:32예정 15:00까지',
        '일찍 끝냄',
        '사내 위키',
        '데브파이브 서비스 상태',
      ],
    ])
    expect(container.querySelector('main table button')).toBeNull()
    expect(container.textContent).toContain('끝난 점검은 30일 동안 보입니다.')
    expect(cards(container)).toHaveLength(1)
  })

  it.each([
    [undefined, '예정된 점검이 없습니다', 2],
    ['running', '지금 진행 중인 점검이 없습니다', 1],
    ['ended', '지난 30일 동안 끝난 점검이 없습니다', 1],
  ])('nothing in %p', async (tab, says, adds) => {
    serve({ ended: [], running: [], upcoming: [] })
    const container = await page({ tab })
    expect(container.querySelector('main')?.textContent).toContain(says)
    expect(
      container.querySelectorAll('a[href="/maintenances/new"]'),
    ).toHaveLength(adds)
  })

  it('has a failure block, and no numbers on the tabs', async () => {
    serve(undefined)
    const text = (await page()).textContent
    expect(text).toContain('점검 일정을 불러오지 못했습니다')
    expect(text).toContain('예정진행 중끝남')
    get.mockResolvedValue({})
    expect((await page()).textContent).toContain(
      '점검 일정을 불러오지 못했습니다',
    )
  })

  it('전체 보기: whose each is, and the customer first for a new one', async () => {
    serve(
      {
        ...LISTS,
        upcoming: [once, { ...once, customerId: 2, id: 14, timezone: 'UTC' }],
      },
      [own, other],
    )
    const container = await page()
    // Two zones: each line says its own.
    expect(container.querySelector('thead')?.textContent).toContain('시간반복')
    expect(rows(container).map((r) => r.slice(0, 2))).toEqual([
      [
        '사내 위키 서버 정기 점검데브파이브(사내)',
        '12/27(일) 03:00~04:00 (GMT+9)',
      ],
      ['사내 위키 서버 정기 점검가나다 복지관', '12/26(토) 18:00~19:00 (GMT)'],
    ])
    expect(get).toHaveBeenCalledWith('/api/maintenances', { query: {} })
    await press(button(container, '점검 일정 추가'))
    expect(box().textContent).toContain('어느 고객에 추가할까요?')
    fireEvent.click(box().querySelectorAll('input')[1])
    await act(async () => {
      fireEvent.submit(box().querySelector('form') as HTMLFormElement)
    })
    expect(push).toHaveBeenCalledWith('/maintenances/new?customer=2')
  })

  it('says it was saved', async () => {
    serve(LISTS)
    await page({ saved: '1' })
    expect(toast()).toBe('점검 일정을 저장했습니다')
  })
})

describe('[취소] (SCR-10-7)', () => {
  // The button from 1280, the ⋯ under it, the phone's sheet.
  it.each([
    [
      'the table',
      'td button[aria-label="사내 위키 서버 정기 점검 취소"]',
      '취소',
    ],
    ['⋯', '[role=menu] button', '점검 취소'],
    ['the sheet', 'li dialog button', '점검 취소'],
  ])('from %s: stays, or goes', async (_, where, name) => {
    serve(LISTS)
    const container = await page()
    fireEvent.click(button(container, '‘사내 위키 서버 정기 점검’ 더 보기'))
    const cancel = [
      ...document.querySelectorAll<HTMLButtonElement>(where),
    ].find((b) => b.textContent === name) as HTMLButtonElement
    await press(cancel)
    expect(box().textContent).toBe(
      '점검을 취소할까요?사내 위키 서버 정기 점검12/27(일) 03:00~04:00 (GMT+9) · 사내 위키상태 페이지의 예정 표시도 바로 지웁니다. 취소한 점검은 되돌릴 수 없습니다.그대로 두기점검 취소',
    )
    expect(document.activeElement?.textContent).toBe('그대로 두기')
    await press(button(box(), '그대로 두기'))
    expect(box()).toBeNull()
    expect(del).not.toHaveBeenCalled()

    await press(cancel)
    del.mockResolvedValue({ data: { id: 11 } })
    await press(button(box(), '점검 취소'))
    expect(del).toHaveBeenCalledWith('/api/maintenances/{id}', {
      params: { id: 11 },
    })
    expect(box()).toBeNull()
    expect(toast()).toBe('점검을 취소했습니다')
  })

  it('a repeating one goes as a whole; one that is gone is as good as cancelled', async () => {
    serve(LISTS)
    await press(button(await page(), '주간 DB 백업 점검 취소'))
    expect(box().textContent).toStartWith('반복 점검을 모두 취소할까요?')
    del.mockResolvedValue({ error: { code: 'not_found' } })
    await press(button(box(), '모두 취소'))
    expect(toast()).toBe('점검을 취소했습니다')
  })

  it('says when it could not, until closed', async () => {
    serve(LISTS)
    await press(button(await page(), '주간 DB 백업 점검 취소'))
    del.mockResolvedValue({ error: {} })
    await press(button(box(), '모두 취소'))
    expect(toast()).toBe('취소하지 못했습니다잠시 뒤 다시 시도해 주세요.')
    await press(document.querySelector('output button') as HTMLElement)
    await act(() => new Promise((done) => setTimeout(done, 200)))
    expect(toast()).toBe('')
  })
})

describe('진행 중 (SCR-10-4)', () => {
  const running = (more: object = {}, customers?: object[]) => {
    serve({ ...LISTS, running: [{ ...turn, ...more }] }, customers)
    return page({ tab: 'running' })
  }

  it('the time left, what it is for, and the table', async () => {
    const container = await running({}, [own, other])
    const card = container.querySelector('main ul > li')
    expect(card?.textContent).toStartWith(
      '배포 점검남은 시간 38분데브파이브(사내)남은 시간 38분오늘 14:00~15:00 (GMT+9) · 대상: 사내 위키 · 장애 알림 멈춤알릴 상태 페이지: 데브파이브 서비스 상태',
    )
    expect(card?.querySelector('a')?.getAttribute('href')).toBe(
      '/maintenances/13',
    )
    expect(rows(container)[0]?.[1]).toBe('오늘 14:00~15:00')
    // The card says it all on a phone, so the table has no cards of its own.
    expect(cards(container)).toHaveLength(1)
    expect(button(container, '배포 점검 취소')).toBeUndefined()
  })

  it('no status page: no line for it', async () => {
    const container = await running({ pages: [] })
    expect(container.querySelector('main ul')?.textContent).not.toContain(
      '알릴 상태 페이지',
    )
  })

  it.each([
    [{ data: { endsAt: at(22, '15:30') } }, '15:30까지 늘렸습니다'],
    [{ error: { code: 'maintenance_over' } }, '이미 끝난 점검입니다'],
    [{ error: {} }, '늘리지 못했습니다잠시 뒤 다시 시도해 주세요.'],
  ])('[30분 늘리기]: %p', async (answer, says) => {
    const container = await running()
    const more = button(container, '배포 점검 30분 늘리기')
    let answered = (_: unknown) => {}
    post.mockReturnValue(
      new Promise((done) => {
        answered = done
      }),
    )
    more.focus()
    await press(more)
    // Pressed twice it is still 30 minutes, and the focus stays.
    await press(more)
    expect(document.activeElement).toBe(more)
    expect(more.textContent).toBe('늘리는 중…')
    expect(more.getAttribute('aria-label')).toBe('배포 점검 늘리는 중…')
    // The window opened meanwhile is not waiting for anything.
    await press(button(container, '배포 점검 지금 끝내기'))
    expect(button(box(), '지금 끝내기').disabled).toBe(false)
    await press(button(box(), '계속 점검'))
    await act(async () => answered(answer))
    expect(more.textContent).toBe('30분 늘리기')
    expect(post.mock.calls).toEqual([
      ['/api/maintenances/turns/{id}/extend', { params: { id: 21 } }],
    ])
    expect(toast()).toBe(says)
  })

  it.each([
    [{ data: { id: 21 } }, '점검을 끝냈습니다'],
    [{ error: { code: 'maintenance_over' } }, '점검을 끝냈습니다'],
    [{ error: {} }, '끝내지 못했습니다잠시 뒤 다시 시도해 주세요.'],
  ])('[지금 끝내기]: %p', async (answer, says) => {
    const container = await running()
    const end = button(container, '배포 점검 지금 끝내기')
    await press(end)
    expect(box().textContent).toBe(
      '점검을 지금 끝낼까요?배포 점검오늘 14:00~15:00 (GMT+9) · 38분 남음장애 알림이 바로 다시 켜지고, 상태 페이지의 ‘점검 중’ 표시도 사라집니다.계속 점검지금 끝내기',
    )
    expect(document.activeElement?.textContent).toBe('계속 점검')
    await press(button(box(), '계속 점검'))
    expect(box()).toBeNull()
    await press(end)
    post.mockResolvedValue(answer)
    await press(button(box(), '지금 끝내기'))
    expect(post.mock.calls).toEqual([
      ['/api/maintenances/turns/{id}/end', { params: { id: 21 } }],
    ])
    expect(box()).toBeNull()
    expect(toast()).toBe(says)
  })

  it('counts down, and asks for the lists again once it is over', async () => {
    serve(LISTS)
    const refresh = mock()
    const every = spyOn(globalThis, 'setInterval')
    const screen = async () => (
      <LiveContext
        value={{
          connecting: false,
          lastUpdate: '14:22',
          online: true,
          reconnect: mock(),
          refresh,
        }}
      >
        {await MaintenancesPage({
          searchParams: Promise.resolve({ tab: 'running' }),
        })}
      </LiveContext>
    )
    const { container, rerender } = render(await screen())
    const tick = async (time: string) => {
      setSystemTime(new Date(time))
      const run = every.mock.calls.findLast((c) => c[1] === 1000)?.[0]
      await act(async () => (run as () => void)())
    }
    const left = () => container.querySelector('main li')?.textContent
    try {
      await tick('2026-12-22T05:22:01Z')
      expect(left()).toContain('남은 시간 38분')
      await tick('2026-12-22T05:59:01Z')
      expect(left()).toContain('남은 시간 1분')
      // The server ends it within 5 seconds.
      await tick('2026-12-22T06:00:05Z')
      expect(refresh).not.toHaveBeenCalled()
      await tick('2026-12-22T06:00:06Z')
      expect(refresh).toHaveBeenCalledTimes(1)
      await tick('2026-12-22T06:00:08Z')
      expect(refresh).toHaveBeenCalledTimes(1)
      await tick('2026-12-22T06:00:12Z')
      expect(refresh).toHaveBeenCalledTimes(2)
      // Made longer: at once, not with the next second.
      serve({ ...LISTS, running: [{ ...turn, endsAt: at(22, '15:30') }] })
      rerender(await screen())
      expect(left()).toContain('남은 시간 30분')
    } finally {
      every.mockRestore()
    }
  })
})

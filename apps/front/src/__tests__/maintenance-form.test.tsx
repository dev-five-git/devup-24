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

import { cookieJar, leftFor } from '../../test-preload'

const get = mock()
const post = mock()
const put = mock()
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: mock(), get, post, put }),
}))
const push = mock()
const replace = mock()
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/maintenances/new',
  useRouter: () => ({ push, refresh: mock(), replace }),
  useSearchParams: () => new URLSearchParams(),
}))

const { default: NewPage } = await import('@/app/(admin)/maintenances/new/page')
const { default: EditPage } =
  await import('@/app/(admin)/maintenances/[id]/page')
const { PLAN_WAIT_MS } = await import('@/components/maintenance-form/usePlan')

/** 2026-12-22 (화) 14:22 in Seoul. */
const NOW = new Date('2026-12-22T05:22:00Z')
const own = {
  downCount: 0,
  id: 1,
  monitorCount: 2,
  name: '데브파이브(사내)',
  statusPageCount: 1,
  timezone: null,
}
const other = { ...own, id: 2, name: '가나다 복지관' }
const monitor = (id: number, name: string, tags: string[] = []) => ({
  id,
  kind: 'http',
  name,
  tags,
  target: `https://${id}.devfive.kr`,
})
const MONITORS = [
  monitor(1, '사내 위키', ['운영']),
  monitor(2, '메일 서버', ['운영', '외부']),
  { ...monitor(3, '야간 백업'), kind: 'heartbeat', target: null },
]
const PAGES = [
  {
    id: 5,
    isPublished: true,
    monitors: [
      { displayName: '위키', monitorId: 1 },
      { displayName: null, monitorId: 2 },
      { displayName: null, monitorId: 99 },
    ],
    timezone: null,
    title: '서비스 상태',
  },
  {
    id: 6,
    isPublished: false,
    monitors: [],
    timezone: 'UTC',
    title: '사내 시스템 상태',
  },
]
const turn = (day: string) => ({
  day,
  endsAt: `${day}T04:00:00+09:00`,
  skipped: false,
  startsAt: `${day}T03:00:00+09:00`,
})
const TURNS = [turn('2026-12-27'), turn('2027-01-03')]

interface World {
  customers?: object[]
  monitors?: object[]
  pages?: { id: number; gone?: boolean }[]
  plan?: object
  saved?: object
}
function serve({
  customers = [own],
  monitors = MONITORS,
  pages = PAGES,
  plan = { overlap: null, turns: [] },
  saved,
}: World = {}) {
  get.mockImplementation(
    async (path: string, options?: { params?: { id: number } }) => ({
      data: {
        '/api/auth/me': { username: 'admin' },
        '/api/customers': customers,
        '/api/maintenances/{id}': saved,
        '/api/monitors': monitors,
        '/api/settings': { timezone: 'Asia/Seoul' },
        '/api/status-pages': pages,
        '/api/status-pages/{id}': pages.find(
          (p) => p.id === options?.params?.id && !p.gone,
        ),
      }[path],
    }),
  )
  post.mockImplementation(async (path: string) =>
    path === '/api/maintenances/plan' ? { data: plan } : { data: { id: 1 } },
  )
}
const open = async (world?: World, customer?: string) => {
  serve(world)
  return render(await NewPage({ searchParams: Promise.resolve({ customer }) }))
    .container
}
const edit = async (saved: object, world: World = {}) => {
  serve({ ...world, saved })
  return render(await EditPage({ params: Promise.resolve({ id: '7' }) }))
    .container
}

const button = (name: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].find(
    (b) => b.textContent === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement
const field = (name: string) =>
  [...document.querySelectorAll('label')].find((l) => l.textContent === name)
    ?.control as HTMLInputElement
const press = (el: HTMLElement) =>
  act(async () => {
    fireEvent.click(el)
  })
const type = (name: string, value: string) =>
  act(async () => {
    fireEvent.input(field(name), { target: { value } })
    fireEvent.change(field(name), { target: { value } })
  })
const save = () =>
  act(async () => {
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement)
  })
const planned = () =>
  act(() => new Promise((done) => setTimeout(done, PLAN_WAIT_MS + 20)))
const box = () => document.querySelector('dialog[open]') as HTMLElement
const tick = (name: string) =>
  press(
    [...box().querySelectorAll('input')].find((i) =>
      i.labels?.[0].textContent?.startsWith(name),
    ) as HTMLElement,
  )
const pick = async (...names: string[]) => {
  await press(button('감시 대상 고르기'))
  for (const name of names) await tick(name)
  await press([...box().querySelectorAll('button')].at(-1) as HTMLButtonElement)
}
/** What the page says, without the 400 time zones. */
const main = () => {
  const copy = document.querySelector('main')?.cloneNode(true) as HTMLElement
  for (const select of copy.querySelectorAll('select')) select.remove()
  return copy.textContent ?? ''
}
const sent = (calls: unknown[][]) =>
  calls.find((c) => c[0] !== '/api/maintenances/plan')

let opened: { mockRestore: () => void }
let closed: { mockRestore: () => void }
beforeEach(() => {
  for (const m of [get, post, put, push, replace, cookieJar.get]) m.mockReset()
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

describe('/maintenances/new (SCR-10-2)', () => {
  it('saves 한 번 with the pages that show its targets', async () => {
    await open()
    expect([field('시작').value, field('끝').value]).toEqual([
      '2026-12-22T15:00',
      '2026-12-22T16:00',
    ])
    await type('제목', ' 사내 위키 서버 정기 점검 ')
    await type('설명 (선택)', '접속할 수 없습니다.')
    // The end follows the start until it is set by hand.
    await type('시작', '2026-12-27T03:00')
    expect(field('끝').value).toBe('2026-12-27T04:00')
    await type('끝', '2026-12-27T05:00')
    await type('시작', '2026-12-27T02:00')
    expect(field('끝').value).toBe('2026-12-27T05:00')
    expect(main()).toContain('알릴 상태 페이지를 고르면 여기에 보입니다.')
    await pick('사내 위키', '메일 서버')
    expect(field('서비스 상태 · 대상이 들어 있음').checked).toBe(true)
    // Not published yet, it can be picked all the same (FR-030).
    expect(field('사내 시스템 상태 · 게시 안 함').checked).toBe(false)
    expect(main()).toContain(
      '예정된 점검 · 12월 27일(일) 02:00~05:00 (GMT+9)사내 위키 서버 정기 점검접속할 수 없습니다.대상: 위키, 메일 서버',
    )
    await type('며칠 전부터 알리기', '3')
    await type('시간대', 'Europe/London')
    await save()
    expect(sent(post.mock.calls)).toEqual([
      '/api/maintenances',
      {
        body: {
          byTag: false,
          customerId: 1,
          description: '접속할 수 없습니다.',
          ends: '2026-12-27T05:00',
          monitorIds: [1, 2],
          noticeDays: 3,
          pageIds: [5],
          repeat: undefined,
          starts: '2026-12-27T02:00',
          tagNames: [],
          timezone: 'Europe/London',
          title: '사내 위키 서버 정기 점검',
        },
      },
    ])
    expect(leftFor()).toBe('/maintenances?saved=1')
  })

  it('one that begins at once opens 진행 중', async () => {
    await open({ pages: [] })
    expect(main()).toContain('아직 상태 페이지가 없습니다')
    expect(field('며칠 전부터 알리기')).toBeUndefined()
    expect(main()).not.toContain('상태 페이지에 보일 모습')
    await type('제목', '배포 점검')
    await pick('야간 백업')
    post.mockResolvedValue({ data: { runningUntil: '2026-12-22T07:00:00Z' } })
    await save()
    expect(leftFor()).toBe('/maintenances?tab=running&saved=1')
  })

  it('saves 요일마다 with a last day and a skipped turn', async () => {
    await open({ plan: { overlap: null, turns: TURNS } })
    await type('제목', '주간 점검')
    await press(field('요일마다'))
    expect(field('시작')).toBeUndefined()
    await press(button('일요일'))
    await press(button('월요일'))
    await press(button('일요일'))
    await press(button('일요일'))
    await type('시작 시각', '23:30')
    await type('진행 시간', '90')
    await type('반복 끝 (선택)', 'on')
    await type('마지막 날', '2027-03-01')
    await planned()
    expect(main()).toContain('앞으로 2번')
    const skip = '1월 3일(일) 03:00~04:00 이번만 건너뛰기'
    await press(button(skip))
    expect(main()).toContain('건너뜀')
    await press(button('1월 3일(일) 03:00~04:00 되돌리기'))
    await press(button(skip))
    await pick('사내 위키')
    await save()
    expect(sent(post.mock.calls)?.[1]).toMatchObject({
      body: {
        ends: null,
        repeat: {
          at: '23:30',
          days: [1, 7],
          lengthMinutes: 90,
          skipped: ['2027-01-03'],
          until: '2027-03-01',
        },
        starts: null,
      },
    })
  })

  it('tells what it meets under the targets, asked as the times or the targets change', async () => {
    await open({
      plan: {
        overlap: {
          day: '2027-01-10',
          targets: ['사내 위키', '메일 서버'],
          title: '서버 이전 점검',
        },
        turns: [],
      },
    })
    const asked = () =>
      post.mock.calls.filter((c) => c[0] === '/api/maintenances/plan')
    await type('제목', '점검')
    await planned()
    await type('제목', '점검 2')
    await planned()
    expect(asked()).toHaveLength(1)
    await pick('사내 위키')
    await planned()
    expect(asked()).toHaveLength(2)
    expect(asked()[1][1]).toMatchObject({
      body: { schedule: { byTag: false, monitorIds: [1], title: '' } },
    })
    await press(field('태그로 고르기'))
    await press(
      [...document.querySelectorAll('button[aria-pressed]')].find((b) =>
        b.textContent?.startsWith('운영'),
      ) as HTMLElement,
    )
    await planned()
    expect(asked().at(-1)?.[1]).toMatchObject({
      body: { schedule: { byTag: true, tagNames: ['운영'] } },
    })
    const title = '1월 10일에 ‘서버 이전 점검’과 겹칩니다'
    const line =
      '사내 위키 외 1개가 두 점검에 모두 들어 있습니다. 그래도 저장하면 둘 다 끝날 때까지 점검 중입니다.'
    expect(main()).toContain(`${title}${line}알릴 상태 페이지`)
    // Read once, by a line that was there before.
    expect(
      [...document.querySelectorAll('main output')].map((o) => o.textContent),
    ).toEqual([`${title}. ${line}`])
  })

  it('what was put in stays when 반복 or 대상 is changed and changed back', async () => {
    await open()
    await type('시작', '2026-12-27T03:00')
    await pick('사내 위키')
    await press(field('요일마다'))
    await press(button('일요일'))
    await press(field('태그로 고르기'))
    await press(field('한 번'))
    await press(field('하나씩 고르기'))
    expect(field('시작').value).toBe('2026-12-27T03:00')
    expect(button('사내 위키 빼기')).toBeDefined()
    await press(field('요일마다'))
    expect(button('일요일').getAttribute('aria-pressed')).toBe('true')
  })

  it.each([
    ['refused', async () => ({ error: {} })],
    [
      'not answered',
      async () => {
        throw new Error('no answer')
      },
    ],
  ])('a plan that is %s says nothing', async (_, answer) => {
    await open()
    post.mockImplementation(answer)
    await planned()
    expect(main()).not.toContain('앞으로')
    expect(main()).not.toContain('겹칩니다')
  })

  it('says what is wrong under each field, until it is right', async () => {
    await open()
    await save()
    expect(post.mock.calls.some((c) => c[0] === '/api/maintenances')).toBe(
      false,
    )
    expect(document.activeElement).toBe(field('제목'))
    expect(main()).toContain('제목을 넣어 주세요')
    expect(main()).toContain('감시 대상을 하나 이상 골라 주세요')
    await type('제목', '점검')
    expect(main()).not.toContain('제목을 넣어 주세요')
    // Something new that is wrong waits for the next [저장].
    await press(field('요일마다'))
    expect(main()).not.toContain('요일을 하나 이상')
    await save()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('월요일')
    await press(button('일요일'))
    expect(main()).not.toContain('요일을 하나 이상')
    await press(field('태그로 고르기'))
    expect(main()).toContain('태그를 하나 이상 골라 주세요')
  })

  it.each([
    [
      { error: { code: 'ends', message: '이미 지난 시간입니다' } },
      '이미 지난 시간입니다',
    ],
    [
      { error: { code: 'not_found' } },
      '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    ],
    [{ error: undefined }, '저장하지 못했습니다.'],
  ])('the server says no: %p', async (answer, says) => {
    await open()
    await type('제목', '점검')
    await pick('사내 위키')
    let answered = (_: unknown) => {}
    post.mockReturnValue(
      new Promise((done) => {
        answered = done
      }),
    )
    await save()
    expect(main()).toContain('저장하는 중…')
    // Pressed again meanwhile.
    await save()
    await act(async () => answered(answer))
    expect(
      post.mock.calls.filter((c) => c[0] === '/api/maintenances'),
    ).toHaveLength(1)
    expect(main()).toContain(says)
    expect(leftFor()).toBeUndefined()
    await type('끝', '2026-12-30T00:00')
    if (answer.error?.code === 'ends') expect(main()).not.toContain(says)
  })

  it('a page deleted meanwhile is left out', async () => {
    await open({ pages: [PAGES[1], { ...PAGES[0], gone: true }] })
    expect(field('사내 시스템 상태 · 게시 안 함')).toBeDefined()
    expect(main()).not.toContain('서비스 상태')
  })

  it('asks before what was put in is lost', async () => {
    const container = await open()
    const cancel = [...container.querySelectorAll('main a')].at(
      -1,
    ) as HTMLElement
    expect(cancel.getAttribute('href')).toBe('/maintenances')
    await type('제목', '점검')
    await press(cancel)
    expect(document.querySelector('[role=alertdialog]')?.textContent).toBe(
      '저장하지 않고 떠날까요?저장하지 않은 내용은 사라집니다.계속 입력떠나기',
    )
    await press(button('떠나기'))
    await act(() => new Promise((done) => setTimeout(done, 200)))
    expect(push).toHaveBeenCalledWith('/maintenances')
  })

  it('asks the same on Back', async () => {
    // happy-dom has no Navigation API.
    Object.defineProperty(window, 'navigation', {
      configurable: true,
      value: new EventTarget(),
    })
    await open()
    await type('제목', '점검')
    await act(async () => {
      window.navigation.dispatchEvent(
        Object.assign(new Event('navigate', { cancelable: true }), {
          destination: { key: 'back', sameDocument: true },
          navigationType: 'traverse',
        }),
      )
    })
    expect(document.querySelector('[role=alertdialog]')?.textContent).toBe(
      '저장하지 않고 떠날까요?저장하지 않은 내용은 사라집니다.계속 입력떠나기',
    )
    await press(button('계속 입력'))
    Reflect.deleteProperty(window, 'navigation')
  })
})

describe('대상 (SCR-10-2-4, 10-2-5)', () => {
  const many = Array.from({ length: 13 }, (_, i) =>
    monitor(i + 1, `서버 ${String(i + 1).padStart(2, '0')}`),
  )

  it('finds by name or address, and ticks what is found', async () => {
    await open({ monitors: many, pages: [] })
    await press(button('감시 대상 고르기'))
    expect(document.activeElement?.textContent).toBe('감시 대상 고르기')
    expect(button('0개 고르기').disabled).toBe(true)
    const words = box().querySelector('input[type=search]') as HTMLInputElement
    const find = (value: string) =>
      act(async () => {
        fireEvent.input(words, { target: { value } })
        fireEvent.change(words, { target: { value } })
      })
    const all = () =>
      [...box().querySelectorAll('input')].find(
        (i) => i.labels?.[0]?.textContent === '모두 고르기',
      ) as HTMLInputElement
    await find('//1')
    await press(all())
    // 1, 10, 11, 12 and 13.
    expect(box().textContent).toContain('5개 고름')
    await find('서버 0')
    expect([all().checked, all().indeterminate]).toEqual([false, true])
    await find('결제')
    expect(box().textContent).toContain(
      '‘결제’와 맞는 감시 대상이 없습니다이름이나 주소를 다시 확인해 주세요.',
    )
    expect(all().disabled).toBe(true)
    await find('')
    await press(all())
    await press(button('13개 고르기'))
    // Ten of them, and the rest in the window.
    expect(main()).toContain('서버 10외 3개')
    await press(button('외 3개, 모두 보기'))
    await press(all())
    await press(button('취소', box()))
    expect(main()).toContain('외 3개')
  })

  it('✕ takes one off and hands the focus on', async () => {
    await open()
    await pick('사내 위키', '메일 서버')
    await press(button('사내 위키 빼기'))
    expect(document.activeElement).toBe(button('메일 서버 빼기'))
    await press(button('메일 서버 빼기'))
    expect(document.activeElement).toBe(button('감시 대상 고르기'))
  })

  it('by tag: whatever has one of them now', async () => {
    const monitors = [
      ...MONITORS,
      ...many.slice(4).map((m) => ({ ...m, tags: ['운영'] })),
    ]
    await open({ monitors })
    await press(field('태그로 고르기'))
    const chip = (name: string) =>
      [...document.querySelectorAll('button[aria-pressed]')].find((b) =>
        b.textContent?.startsWith(name),
      ) as HTMLElement
    await press(chip('외부'))
    const now = () =>
      document.querySelector('main [aria-live=polite]')?.textContent
    expect(now()).toStartWith(
      '지금은 감시 대상 1개가 들어갑니다메일 서버점검을',
    )
    await press(chip('운영'))
    expect(now()).toStartWith(
      '지금은 감시 대상 11개가 들어갑니다사내 위키, 메일 서버, 서버 05, 서버 06 외 7개',
    )
    await press(chip('외부'))
    // Picked by hand from here on, whatever the targets.
    await press(field('사내 시스템 상태 · 게시 안 함'))
    await press(field('서비스 상태 · 대상이 들어 있음'))
    await type('제목', '점검')
    await save()
    expect(sent(post.mock.calls)?.[1]).toMatchObject({
      body: { byTag: true, monitorIds: [], pageIds: [6], tagNames: ['운영'] },
    })
  })

  it('no tag, or no monitor at all', async () => {
    await open({ monitors: [MONITORS[2]] })
    expect(field('태그로 고르기').disabled).toBe(true)
    expect(main()).toContain('아직 태그가 없습니다')
    await press(button('감시 대상 고르기'))
    expect(box().textContent).toContain('야간 백업배치 작업')
    document.body.innerHTML = ''
    await open({ monitors: [] })
    expect(main()).toContain(
      '아직 감시 대상이 없습니다. 감시 대상을 먼저 추가해 주세요.',
    )
  })
})

describe('전체 보기 (10-2-3)', () => {
  it('asks for the customer, then says whose it is', async () => {
    await open({ customers: [own, other] })
    expect(box().textContent).toContain('어느 고객에 추가할까요?')
    await press(button('취소', box()))
    expect(push).toHaveBeenCalledWith('/maintenances')
    document.body.innerHTML = ''
    await open({ customers: [own, other] }, '2')
    expect(main()).toStartWith(
      '가나다 복지관감시 대상과 상태 페이지는 이 고객 것만 나옵니다.',
    )
    expect(get).toHaveBeenCalledWith('/api/monitors', {
      query: { customerId: 2 },
    })
  })
})

describe('/maintenances/:id (SCR-10-8)', () => {
  const saved = {
    byTag: false,
    customerId: 1,
    description: null,
    ends: '2026-12-22T15:00',
    id: 7,
    monitorIds: [1],
    noticeDays: 7,
    pageIds: [5],
    repeat: null,
    runningUntil: '2026-12-22T06:00:00Z',
    starts: '2026-12-22T14:00',
    tagNames: [],
    timezone: 'Asia/Seoul',
    title: '배포 점검',
  }
  const weekly = {
    ...saved,
    ends: null,
    repeat: {
      at: '14:00',
      days: [2],
      lengthMinutes: 45,
      skipped: [],
      until: null,
    },
    starts: null,
  }

  it('한 번 going on keeps its start and changes at once', async () => {
    await edit(saved)
    expect(field('한 번')).toBeUndefined()
    expect(field('시작').disabled).toBe(true)
    expect(main()).toContain('이미 시작해서 바꿀 수 없습니다.')
    expect(main()).toContain('점검 중 · 15:00 (GMT+9)에 끝날 예정배포 점검')
    await type('끝', '2026-12-22T13:00')
    await save()
    expect(main()).toContain('끝은 지금보다 뒤여야 합니다.')
    expect(main()).toContain('시간을 정하면 여기에 보입니다.')
    await type('끝', '2026-12-23T01:00')
    expect(main()).toContain(
      '점검 중 · 12월 23일(수) 01:00 (GMT+9)에 끝날 예정',
    )
    put.mockResolvedValue({
      data: { repeat: null, runningUntil: '2026-12-22T16:00:00Z' },
    })
    await save()
    expect(put.mock.calls[0]).toMatchObject([
      '/api/maintenances/{id}',
      { body: { ends: '2026-12-23T01:00' }, params: { id: 7 } },
    ])
    expect(leftFor()).toBe('/maintenances?tab=running&saved=1')
  })

  it('요일마다 going on changes from the next turn', async () => {
    await edit(weekly, { plan: { overlap: null, turns: TURNS } })
    expect(main()).toContain(
      '지금 진행 중인 점검은 15:00까지 그대로 이어집니다. 바꾼 내용은 다음 점검인 12/27(일)부터 적용됩니다.',
    )
    // A length of its own stays among those offered.
    expect(field('진행 시간').value).toBe('45')
    // 앞으로 5번 came with the page.
    expect(main()).toContain('앞으로 2번')
    put.mockResolvedValue({
      data: { repeat: weekly.repeat, runningUntil: saved.runningUntil },
    })
    await save()
    expect(leftFor()).toBe('/maintenances?saved=1')
  })

  it('no turn to come: nothing of the next', async () => {
    await edit(weekly)
    expect(main()).toContain('그대로 이어집니다.점검 내용')
  })

  it('one that ended meanwhile', async () => {
    await edit({ ...saved, runningUntil: null, ends: '2026-12-23T15:00' })
    await type('제목', '배포')
    put.mockResolvedValue({ error: { code: 'not_found' } })
    await save()
    expect(main()).toContain(
      '이미 끝났거나 취소한 점검입니다. 목록에서 다시 확인해 주세요.',
    )
  })

  it.each(['x', '7'])('%s is not there', async (id) => {
    serve()
    const missing = EditPage({ params: Promise.resolve({ id }) })
    await expect(missing).rejects.toThrow('notFound')
  })
})

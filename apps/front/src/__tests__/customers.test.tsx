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

import { cookieJar, leftFor } from '../../test-preload'

const get = mock()
const post = mock()
const put = mock()
const del = mock()
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: del, get, post, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/customers',
  useRouter: () => ({ push: mock(), refresh: mock(), replace: mock() }),
  useSearchParams: () => new URLSearchParams(),
}))

const { default: CustomersPage } = await import('@/app/(admin)/customers/page')
const { saveCustomer } = await import('@/actions/customers')
const { CUSTOMER_FORM } = await import('@/actions/customers-state')
const { impactLines } =
  await import('@/components/pages/customers/DeleteCustomer')

const own = {
  description: '사내',
  downCount: 1,
  id: 1,
  monitorCount: 10,
  name: '데브파이브(사내)',
  statusPageCount: 3,
  timezone: null,
}
const other = {
  description: null,
  downCount: 0,
  id: 2,
  monitorCount: 4,
  name: '가나다 복지관',
  statusPageCount: 1,
  timezone: 'Europe/London',
}
const NONE = {
  apiKeys: 0,
  channels: 0,
  maintenances: 0,
  monitors: 0,
  statusPages: 0,
}

function serve(customers: unknown, impact?: unknown) {
  get.mockImplementation(async (path: string) => ({
    data: {
      '/api/auth/me': { username: 'admin' },
      '/api/customers': customers,
      '/api/customers/{id}/impact': impact,
      '/api/settings': { timezone: 'Asia/Seoul' },
    }[path],
  }))
}
const page = async () => render(await CustomersPage()).container

const button = (root: ParentNode, name: string) =>
  [...root.querySelectorAll('button')].find(
    (b) => b.textContent === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement
const press = (el: HTMLElement) =>
  act(async () => {
    fireEvent.click(el)
  })
const type = (el: HTMLInputElement, value: string) =>
  act(async () => {
    fireEvent.input(el, { target: { value } })
    fireEvent.change(el, { target: { value } })
  })
const box = () => document.querySelector('dialog[open]') as HTMLElement
const toasts = () =>
  [...document.querySelectorAll('output, [role=alert]')]
    .map((o) => o.textContent)
    .join('|')

const field = (name: string) =>
  box().querySelector(`[name=${name}]`) as HTMLInputElement
let opened: { mockRestore: () => void }
let closed: { mockRestore: () => void }
beforeEach(() => {
  for (const m of [get, post, put, del, cookieJar.set]) m.mockReset()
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

describe('/customers (SCR-11)', () => {
  it('lists what each customer has', async () => {
    serve([own, other])
    const container = await page()
    expect(container.querySelector('h1')?.textContent).toBe('고객 관리')
    expect(
      [...container.querySelectorAll('tbody tr')].map((r) =>
        [...r.querySelectorAll('td')].slice(0, 5).map((td) => td.textContent),
      ),
    ).toEqual([
      ['데브파이브(사내)', '10개', '1건', '3개', 'Asia/Seoul'],
      ['가나다 복지관', '4개', '0건', '1개', 'Europe/London'],
    ])
  })

  it('has a failure block, with no settings either', async () => {
    get.mockResolvedValue({})
    expect((await page()).textContent).toContain('고객을 불러오지 못했습니다')
  })

  // The table from 1280, its ⋯ under it, and the phone's card with the sheet.
  describe.each([
    ['the table', 'td button[aria-label="데브파이브(사내) 삭제"]'],
    ['⋯', '[role=menu] button'],
    ['the sheet', 'li dialog button'],
  ])('삭제 of %s', (_, where) => {
    const reason = '고객이 하나뿐이라 지울 수 없습니다.'
    async function remove(customers: unknown[]) {
      serve(customers)
      const container = await page()
      // In view at every width, not in a tooltip the keyboard cannot reach.
      expect(container.textContent?.includes(reason)).toBe(!customers[1])
      fireEvent.click(button(container, '‘데브파이브(사내)’ 더 보기'))
      return [...document.querySelectorAll<HTMLButtonElement>(where)].find(
        (b) => b.textContent === '삭제',
      ) as HTMLButtonElement
    }

    it('the last customer stays: reached, read with the reason, does nothing', async () => {
      const last = await remove([own])
      expect(last.disabled).toBe(false)
      expect(last.getAttribute('aria-disabled')).toBe('true')
      const why = last.getAttribute('aria-describedby') ?? ''
      expect(document.getElementById(why)?.textContent).toBe(reason)
      await press(last)
      expect(document.querySelector('#delete-customer-title')).toBeNull()
    })

    it('one of two can go', async () => {
      const one = await remove([own, other])
      expect(one.getAttribute('aria-disabled')).toBeNull()
      await press(one)
      expect(document.querySelector('#delete-customer-title')).not.toBeNull()
    })
  })

  it('[열기] chooses the customer and goes to its 대시보드', async () => {
    serve([own, other])
    await press(button(await page(), '가나다 복지관 열기'))
    expect(cookieJar.set.mock.calls[0]?.slice(0, 2)).toEqual([
      'devup24_customer',
      '2',
    ])
    expect(leftFor()).toBe('/')
  })
})

describe('고객 추가 (11-2)', () => {
  async function open() {
    serve([own, other])
    await press(button(await page(), '고객 추가'))
  }
  const add = () => press(button(box(), '추가'))

  it("starts at the install's time zone and opens the new one's 대시보드", async () => {
    await open()
    expect(document.activeElement).toBe(field('name'))
    expect(field('timezone').value).toBe('Asia/Seoul')
    expect(box().textContent).toContain(
      '처음에는 설치 기본 시간대가 들어 있습니다.',
    )
    post.mockResolvedValue({ data: { id: 7 } })
    await type(field('name'), ' 마바사 병원 ')
    await type(field('description'), '유지관리 계약')
    await add()
    // The install's zone is kept as none, so it follows the install.
    expect(post).toHaveBeenCalledWith('/api/customers', {
      body: {
        description: '유지관리 계약',
        name: '마바사 병원',
        timezone: null,
      },
    })
    expect(cookieJar.set.mock.calls[0]?.[1]).toBe('7')
    expect(leftFor()).toBe('/')
  })

  it.each([
    ['no name', '', '', undefined, '고객 이름을 넣어 주세요.'],
    [
      'a name in use (11-2-2)',
      '가나다 복지관',
      '',
      { error: { code: 'duplicate_name' } },
      '이미 있는 고객 이름입니다.',
    ],
    [
      'anything else',
      '이름',
      '',
      { error: {} },
      '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    ],
  ])(
    'refuses %s and keeps what was typed',
    async (_, name, note, answer, says) => {
      await open()
      post.mockResolvedValue(answer)
      await type(field('name'), name)
      await type(field('description'), note)
      await add()
      expect(box().textContent).toContain(says)
      expect(field('name').value).toBe(name)
      expect(leftFor()).toBeUndefined()
      expect(post).toHaveBeenCalledTimes(answer ? 1 : 0)
    },
  )

  // The fields stop at these; the action does not rely on them.
  it.each([
    ['가'.repeat(51), '', { name: '고객 이름은 50자까지 쓸 수 있습니다.' }],
    [
      '이름',
      '가'.repeat(201),
      { description: '설명은 200자까지 쓸 수 있습니다.' },
    ],
  ])('the action refuses what is too long: %#', async (name, note, errors) => {
    const data = new FormData()
    data.set('name', name)
    data.set('description', note)
    expect(await saveCustomer(CUSTOMER_FORM, data)).toEqual({
      errors,
      message: null,
      saved: 0,
    })
    expect(post).not.toHaveBeenCalled()
  })

  it('asks before throwing away what was typed', async () => {
    await open()
    await press(button(box(), '취소'))
    expect(box()).toBeNull()
    await press(button(document, '고객 추가'))
    await type(field('name'), '마')
    await press(button(box(), '취소'))
    const ask = document.querySelector('[role=alertdialog]') as HTMLElement
    await press(button(ask, '계속 입력'))
    expect(field('name').value).toBe('마')
    await press(button(box(), '취소'))
    await press(
      button(
        document.querySelector('[role=alertdialog]') as HTMLElement,
        '닫기',
      ),
    )
    expect(box()).toBeNull()
  })
})

describe('고객 수정', () => {
  it('starts with what is saved and comes back to the list', async () => {
    serve([own, other])
    await press(button(await page(), '가나다 복지관 수정'))
    expect(box().querySelector('h2')?.textContent).toBe('고객 수정')
    expect([field('name').value, field('timezone').value]).toEqual([
      '가나다 복지관',
      'Europe/London',
    ])
    put.mockResolvedValue({ data: other })
    await press(button(box(), '저장'))
    expect(put).toHaveBeenCalledWith('/api/customers/{id}', {
      body: {
        description: null,
        name: '가나다 복지관',
        timezone: 'Europe/London',
      },
      params: { id: 2 },
    })
    expect(box()).toBeNull()
    expect(toasts()).toContain('저장했습니다')
    expect(leftFor()).toBeUndefined()
  })
})

describe('고객 삭제 (11-3)', () => {
  async function open(impact: unknown) {
    serve([own, other], impact)
    await press(button(await page(), '가나다 복지관 삭제'))
  }
  const typed = () => box().querySelector('input') as HTMLInputElement

  it.each([
    [
      { apiKeys: 4, channels: 2, maintenances: 3, monitors: 6, statusPages: 1 },
      [
        '감시 대상 6개와 확인 기록',
        '상태 페이지 1개',
        '점검 일정 3개',
        '알림 채널 2개',
        'API 키 4개',
      ],
    ],
    [{ ...NONE, channels: 1 }, ['알림 채널 1개']],
    [NONE, []],
  ])('counts what goes with it, without zeros: %p', (impact, lines) => {
    expect(impactLines(impact)).toEqual(lines)
  })

  it.each([
    [
      'some',
      { ...NONE, monitors: 4 },
      '함께 지워지는 것:· 감시 대상 4개와 확인 기록',
    ],
    ['none', NONE, '지우면 되돌릴 수 없습니다.확인을'],
    [
      'not counted',
      undefined,
      '함께 지워지는 것을 세지 못했습니다. 이 고객의 감시 대상, 상태 페이지, 점검 일정, 알림 채널, API 키가 모두 지워지고 되돌릴 수 없습니다.',
    ],
  ])('says so: %s', async (_, impact, says) => {
    await open(impact)
    expect(box().textContent).toContain(says)
  })

  it.each([
    ['', true],
    ['가나다', true],
    ['가나다 복지관', false],
    [' 가나다 복지관 ', false],
  ])('typed %p: [삭제] disabled %p', async (text, disabled) => {
    await open(NONE)
    await type(typed(), text)
    expect(button(box(), '삭제').disabled).toBe(disabled)
  })

  it.each([
    [true, { data: { id: 2 } }, '삭제했습니다'],
    [false, {}, '삭제하지 못했습니다. 지워진 것은 없습니다.'],
  ])('deleted %p', async (ok, answer, says) => {
    await open(NONE)
    del.mockResolvedValue(answer)
    await type(typed(), '가나다 복지관')
    await press(button(box(), '삭제'))
    expect(del).toHaveBeenCalledWith('/api/customers/{id}', {
      params: { id: 2 },
      query: { name: '가나다 복지관' },
    })
    expect(box()).toBeNull()
    expect(toasts()).toContain(says)
    // Only the failure stays until it is closed.
    const close = [...document.querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-label') === '닫기' && !b.closest('dialog'),
    )
    expect(Boolean(close)).toBe(!ok)
    if (close) await press(close)
    expect(toasts().includes(says)).toBe(ok)
  })

  it('does nothing when it is closed before the count arrives', async () => {
    serve([own, other])
    let arrive: (v: unknown) => void = () => undefined
    const container = await page()
    get.mockReturnValue(new Promise((resolve) => (arrive = resolve)))
    await press(button(container, '가나다 복지관 삭제'))
    expect(box().textContent).toContain('함께 지워지는 것을 세고 있습니다.')
    await press(button(box(), '취소'))
    await act(async () => arrive({ data: NONE }))
    expect(box()).toBeNull()
  })
})

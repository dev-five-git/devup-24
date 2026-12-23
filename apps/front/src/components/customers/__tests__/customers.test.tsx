import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

const push = mock()
const replace = mock()
let pathname = '/monitors/7'
mock.module('@/lib/api', () => ({ serverApi: async () => ({}) }))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: mock(),
  redirect: mock(),
  usePathname: () => pathname,
  useRouter: () => ({ push, refresh: mock(), replace }),
  useSearchParams: () => new URLSearchParams(),
}))

const { cookieJar, leftFor } = await import('../../../../test-preload')
const { ADMIN_MENU_ID } = await import('@/components/layout/menu')
const { AddForCustomer } = await import('@/components/customers/AddForCustomer')
const { AskCustomer } = await import('@/components/customers/AskCustomer')
const { ChosenCustomer } = await import('../ChosenCustomer')
const { CustomerSheet } = await import('../CustomerSheet')
const { CustomerSwitch } = await import('../CustomerSwitch')

const customer = (id: number, name: string, monitors = 4, down = 0) => ({
  downCount: down,
  id,
  monitorCount: monitors,
  name,
  statusPageCount: 1,
})
const three = [
  customer(1, '데브파이브(사내)', 10, 1),
  customer(2, '가나다 복지관', 4),
  customer(3, '라마바 쇼핑몰', 0),
]
const many = (n: number) =>
  Array.from({ length: n }, (_, i) => customer(i + 1, `고객 ${i + 1}`))

const hidePopover = mock()
let opened: { mockRestore: () => void }
let closed: { mockRestore: () => void }
beforeAll(() => {
  // happy-dom has no popover.
  Object.assign(HTMLElement.prototype, { hidePopover })
})
beforeEach(() => {
  pathname = '/monitors/7'
  for (const m of [push, replace, hidePopover, cookieJar.set]) m.mockReset()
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

const button = (root: ParentNode, name: string) =>
  [...root.querySelectorAll('button')].find(
    (b) => b.textContent === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement
const option = (root: ParentNode, name: string) =>
  [...root.querySelectorAll('button')].find((b) =>
    b.textContent?.startsWith(name),
  ) as HTMLButtonElement
const press = (el: HTMLElement) =>
  act(async () => {
    fireEvent.click(el)
  })
const type = (el: HTMLInputElement, value: string) =>
  act(async () => {
    fireEvent.change(el, { target: { value } })
  })
const search = (root: ParentNode) =>
  root.querySelector('input[type=search]') as HTMLInputElement | null

describe('CustomerSwitch (03-5)', () => {
  const list = (root: ParentNode) =>
    [...root.querySelectorAll('section button')]
      .map((b) => b.textContent)
      .filter(Boolean)

  it('lists every customer with 지금 상태, 전체 보기 and 고객 관리', () => {
    const { container } = render(
      <CustomerSwitch current={three[0]} customers={three} />,
    )
    const open = button(container, '고객 바꾸기: 데브파이브(사내)')
    const section = container.querySelector('section') as HTMLElement
    expect(open.getAttribute('popovertarget')).toBe(section.id)
    expect(section.getAttribute('popover')).toBe('auto')
    // Nothing is watched for the third: no 정상 to claim.
    expect(list(container)).toEqual([
      '데브파이브(사내)감시 10개장애 1',
      '가나다 복지관감시 4개정상',
      '라마바 쇼핑몰감시 0개',
      '전체 보기모든 고객 · 감시 14개',
    ])
    expect(
      section.querySelector('[aria-current=true]')?.textContent,
    ).toStartWith('데브파이브(사내)')
    expect(section.querySelector('a[href="/customers"]')?.textContent).toBe(
      '고객 관리',
    )
  })

  it.each([
    ['another customer', three[0], '가나다', '2', '/'],
    ['전체 보기', three[0], '전체 보기', 'all', '/'],
    ['a customer from 전체 보기', null, '데브파이브', '1', '/'],
  ])(
    'chooses %s and leaves the old one’s 감시 상세',
    async (_, current, name, kept, to) => {
      const { container } = render(
        <CustomerSwitch current={current} customers={three} />,
      )
      await press(option(container.querySelector('section')!, name))
      expect(hidePopover).toHaveBeenCalledTimes(1)
      expect(cookieJar.set).toHaveBeenCalledWith('devup24_customer', kept, {
        httpOnly: true,
        maxAge: 31_536_000,
        path: '/',
        sameSite: 'lax',
      })
      expect(leftFor()).toBe(to)
    },
  )

  it('stays on the list it was chosen from', async () => {
    pathname = '/incidents/9'
    const { container } = render(
      <CustomerSwitch current={three[0]} customers={three} />,
    )
    await press(option(container.querySelector('section')!, '라마바'))
    expect(leftFor()).toBe('/incidents')
  })

  it.each([
    ['the chosen customer', three[0], '데브파이브'],
    ['전체 보기', null, '전체 보기'],
  ])('only closes on %s again', async (_, current, name) => {
    const { container } = render(
      <CustomerSwitch current={current} customers={three} />,
    )
    await press(option(container.querySelector('section')!, name))
    expect(hidePopover).toHaveBeenCalledTimes(1)
    expect(leftFor()).toBeUndefined()
  })

  it.each([
    ['one customer: no 전체 보기', 1, false, false],
    ['8 customers: no search', 8, true, false],
    ['9 customers: search on top', 9, true, true],
  ])('%s', (_, n, every, searchable) => {
    const { container } = render(
      <CustomerSwitch current={null} customers={many(n)} />,
    )
    const section = container.querySelector('section') as HTMLElement
    expect(Boolean(option(section, '전체 보기'))).toBe(every)
    expect(search(section) !== null).toBe(searchable)
  })

  it('finds by name, and says when there is none', async () => {
    const { container } = render(
      <CustomerSwitch current={null} customers={many(9)} />,
    )
    await type(search(container)!, '고객 7')
    expect(list(container)).toEqual([
      '고객 7감시 4개정상',
      '전체 보기모든 고객 · 감시 36개',
    ])
    await type(search(container)!, '가온')
    expect(container.querySelector('output')?.textContent).toBe(
      '‘가온’과 맞는 고객이 없습니다이름을 다시 확인해 주세요.',
    )
    await press(button(container, '찾는 이름 지우기'))
    expect(list(container)).toHaveLength(10)
    expect(document.activeElement).toBe(search(container))
    expect(button(container, '찾는 이름 지우기')).toBeUndefined()
  })
})

describe('CustomerSheet (03-M2-2)', () => {
  function menu() {
    const { container } = render(
      <dialog id={ADMIN_MENU_ID} open>
        <CustomerSheet current={null} customers={three} />
      </dialog>,
    )
    const sheet = container.querySelector(
      'dialog[data-motion=sheet]',
    ) as HTMLDialogElement
    const drawer = container.querySelector(
      `#${ADMIN_MENU_ID}`,
    ) as HTMLDialogElement
    return { container, drawer, sheet }
  }

  it('opens from the bottom and closes on the dimmed area, not inside', async () => {
    const { container, drawer, sheet } = menu()
    await press(button(container, '고객 바꾸기: 전체 보기'))
    expect(sheet.open).toBe(true)
    await press(sheet.firstElementChild as HTMLElement)
    expect(sheet.open).toBe(true)
    await press(sheet)
    expect(sheet.open).toBe(false)
    expect(drawer.open).toBe(true)
  })

  it('closes with the menu behind it once one is chosen', async () => {
    const { container, drawer, sheet } = menu()
    await press(button(container, '고객 바꾸기: 전체 보기'))
    await press(option(sheet, '가나다'))
    expect([sheet.open, drawer.open]).toEqual([false, false])
    expect(cookieJar.set.mock.calls[0]?.[1]).toBe('2')
  })
})

describe('AddForCustomer', () => {
  const picker = () => document.querySelector('dialog[open]') as HTMLElement
  const next = () => press(button(picker(), '다음'))
  const radios = () => [
    ...picker().querySelectorAll<HTMLInputElement>('input[type=radio]'),
  ]
  async function open(customers = three) {
    const { container } = render(
      <AddForCustomer ask={customers} href="/monitors/new">
        감시 대상 추가
      </AddForCustomer>,
    )
    await press(button(container, '감시 대상 추가'))
  }

  it('is a plain link while one customer is chosen', () => {
    const { container } = render(
      <AddForCustomer ask={null} href="/monitors/new">
        감시 대상 추가
      </AddForCustomer>,
    )
    expect(container.querySelector('a')?.getAttribute('href')).toBe(
      '/monitors/new',
    )
  })

  it('asks which customer, with none picked ahead (03-6-2)', async () => {
    await open()
    expect(picker().querySelector('h2')?.textContent).toBe(
      '어느 고객에 추가할까요?',
    )
    expect(radios().map((r) => r.closest('label')?.textContent)).toEqual([
      '데브파이브(사내)감시 대상 10개',
      '가나다 복지관감시 대상 4개',
      '라마바 쇼핑몰감시 대상 0개',
    ])
    expect(radios().some((r) => r.checked)).toBe(false)
  })

  it('goes on with the picked one in the address', async () => {
    await open()
    await press(radios()[1])
    await next()
    expect(push).toHaveBeenCalledWith('/monitors/new?customer=2')
  })

  it('says so when none is picked, until one is (03-6-4)', async () => {
    await open()
    await next()
    expect(push).not.toHaveBeenCalled()
    const alert = picker().querySelector('[role=alert]')
    expect(alert?.textContent).toBe('고객을 골라 주세요.')
    expect(document.activeElement).toBe(radios()[0])
    expect(radios()[0].getAttribute('aria-describedby')).toBe(
      alert?.querySelector('[id]')?.id as string,
    )
    await press(radios()[2])
    expect(picker().querySelector('[role=alert]')).toBeNull()
  })

  it.each([
    [10, false],
    [11, true],
  ])('%d customers: search %p (03-6-5)', async (n, expected) => {
    await open(many(n))
    expect(search(picker()) !== null).toBe(expected)
  })

  it('does not go on with one the search has hidden (03-6-6)', async () => {
    await open(many(11))
    await press(radios()[4])
    await type(search(picker())!, '나라')
    expect(picker().textContent).toContain('‘나라’와 맞는 고객이 없습니다')
    await next()
    expect(push).not.toHaveBeenCalled()
    expect(picker().textContent).toContain('고객을 골라 주세요.')
    expect(document.activeElement).toBe(search(picker()))
  })

  it('says when the customers could not be loaded', async () => {
    await open([])
    expect(picker().textContent).toContain('고객을 불러오지 못했습니다')
  })

  it.each(['취소', '닫기'])('[%s] closes it', async (name) => {
    await open()
    await press(button(picker(), name))
    expect(picker()).toBeNull()
  })
})

describe('where a window from the bottom opens (검수 14:49)', () => {
  it('고객 고르는 창: its title, no keyboard over the list', async () => {
    const { container } = render(
      <AddForCustomer ask={many(11)} href="/monitors/new">
        추가
      </AddForCustomer>,
    )
    await press(button(container, '추가'))
    expect(document.activeElement?.textContent).toBe('어느 고객에 추가할까요?')
  })

  it('고객 바꾸기: the search box stays where it is while looking (검수 21:00)', async () => {
    const { container } = render(
      <CustomerSheet current={null} customers={many(9)} />,
    )
    await press(button(container, '고객 바꾸기: 전체 보기'))
    const list = container.querySelector('ul[aria-label="고객"]') as HTMLElement
    Object.defineProperty(list, 'offsetHeight', {
      configurable: true,
      value: 420,
    })
    const box = container.querySelector('input[type=search]') as HTMLElement
    fireEvent.change(box, { target: { value: '9' } })
    expect(list.getAttribute('style')).toContain('420px')
    // From then on it is as high as at first, not as the few that are left.
    Object.defineProperty(list, 'offsetHeight', { value: 48 })
    fireEvent.change(box, { target: { value: '98' } })
    expect(list.getAttribute('style')).toContain('420px')
  })

  it('고객 바꾸기: the window itself', async () => {
    const { container } = render(
      <CustomerSheet current={null} customers={many(9)} />,
    )
    await press(button(container, '고객 바꾸기: 전체 보기'))
    expect(document.activeElement?.tagName).toBe('DIALOG')
  })
})

describe('AskCustomer', () => {
  it.each([
    ['다음', replace, '/monitors/new?kind=http&customer=1'],
    ['취소', push, '/'],
  ])('[%s]', async (name, went, to) => {
    const { container } = render(
      <AskCustomer back="/" customers={three} href="/monitors/new?kind=http" />,
    )
    await press(container.querySelector('input[type=radio]') as HTMLElement)
    await press(button(container, name))
    expect(went).toHaveBeenCalledWith(to)
  })
})

describe('ChosenCustomer (05-C1)', () => {
  it('names the customer and what follows', () => {
    const { container } = render(
      <ChosenCustomer name="가나다 복지관" note="안내" />,
    )
    // The note in the size of a phone and of a PC, one at a time.
    expect(
      [...container.querySelectorAll('span, p')].map((e) => e.textContent),
    ).toEqual(['가나다 복지관', '안내', '안내'])
  })
})

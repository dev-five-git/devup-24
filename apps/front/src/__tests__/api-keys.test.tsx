import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
  test,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { cookieJar } from '../../test-preload'

const api = { delete: mock(), get: mock(), post: mock(), put: mock() }
mock.module('@/lib/api', () => ({ serverApi: async () => api }))
mock.module('next/navigation', () => ({
  notFound: mock(),
  redirect: mock(),
  usePathname: () => '/api-keys',
  useRouter: () => ({ push: mock(), refresh: mock(), replace: mock() }),
  useSearchParams: () => new URLSearchParams(),
}))

const { default: ApiKeysPage } = await import('../app/(admin)/api-keys/page')
// The one of test-preload.tsx.
const refresh = (await import('next/cache')).refresh as unknown as ReturnType<
  typeof mock
>

const CUSTOMERS = [
  { id: 1, monitorCount: 4, name: '데브파이브(사내)', timezone: null },
  {
    id: 2,
    monitorCount: 2,
    name: '가나다 복지관',
    timezone: 'America/New_York',
  },
]
const key = (over: object) => ({
  customerId: 1,
  daysLeft: null,
  expiresOn: null,
  id: 1,
  lastUsedAt: null,
  name: '배포 자동화',
  role: 'edit',
  startsWith: 'd24_7Fa2',
  state: 'on',
  ...over,
})
const KEYS = [
  key({ daysLeft: 319, expiresOn: '2027-11-06' }),
  key({
    customerId: 2,
    daysLeft: 6,
    expiresOn: '2026-12-28',
    id: 2,
    name: '고객 대시보드 연동',
    role: 'read',
    startsWith: 'd24_2bXm',
  }),
  key({ id: 3, name: '옛 스크립트', startsWith: 'd24_9Kp0', state: 'off' }),
  key({
    daysLeft: -12,
    expiresOn: '2026-12-10',
    id: 4,
    name: '예전 배포 연동',
    startsWith: 'd24_4Rt8',
    state: 'expired',
  }),
]
const RAW = 'd24_7Fa2Q9c1Lm4Zr8Tt2Wy6Hn3Bp5Kx0DvQ'

const spies: { mockRestore: () => void }[] = []
beforeEach(() => {
  for (const f of [...Object.values(api), refresh]) f.mockReset()
  spies.push(
    spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(
      function (this: HTMLDialogElement) {
        this.setAttribute('open', '')
      },
    ),
    spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute('open')
    }),
  )
})
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore()
})

async function open(keys: unknown = KEYS, customers: unknown = CUSTOMERS) {
  api.get.mockImplementation(async (path: string) => ({
    data: {
      '/api/auth/me': { username: 'admin' },
      '/api/customers': customers,
      '/api/keys': keys,
      '/api/settings': { timezone: 'Asia/Seoul' },
    }[path],
  }))
  const { container } = render(await ApiKeysPage())
  return container
}
const top = () => [...document.querySelectorAll('main dialog[open]')].at(-1)
const button = (name: string) =>
  [
    ...(top() ?? (document.querySelector('main') as Element)).querySelectorAll(
      'button',
    ),
  ].find(
    (b) => b.textContent === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement
const press = (name: string) =>
  act(async () => {
    fireEvent.click(button(name))
    await new Promise((done) => setTimeout(done, 200))
  })
const field = <T extends HTMLElement = HTMLInputElement>(name: string) =>
  top()?.querySelector(`[name="${name}"]`) as T
const said = () => document.querySelector('[data-motion="toast"]')?.textContent

describe('/api-keys (SCR-12)', () => {
  it('lists each key by what is kept of it, and what can be done with it', async () => {
    const container = await open()
    const rows = [...container.querySelectorAll('tbody tr')].map((r) =>
      [...r.querySelectorAll('td')].map((td) => td.textContent),
    )
    expect(rows).toEqual([
      [
        '배포 자동화데브파이브(사내)',
        '사용 중',
        '2027-11-06',
        'd24_7Fa2',
        '편집',
        '아직 없음',
        '끄기',
      ],
      [
        '고객 대시보드 연동가나다 복지관',
        '만료 6일 전',
        '2026-12-28',
        'd24_2bXm',
        '읽기 전용',
        '아직 없음',
        '끄기',
      ],
      [
        '옛 스크립트데브파이브(사내)',
        '꺼짐',
        '만료 없음',
        'd24_9Kp0',
        '편집',
        '아직 없음',
        '켜기삭제',
      ],
      [
        '예전 배포 연동데브파이브(사내)',
        '만료됨',
        '2026-12-10',
        'd24_4Rt8',
        '편집',
        '아직 없음',
        '삭제',
      ],
    ])
    const card = container.querySelector('ul[aria-label="API 키"] li')
    expect(card?.textContent).toContain('d24_7Fa2 · 편집')
  })

  it('has an empty state and a failure block', async () => {
    const empty = await open([])
    expect(empty.textContent).toContain('아직 발급한 API 키가 없습니다')
    expect(empty.querySelector('main a[href="/api-docs"]')?.textContent).toBe(
      'API 문서 보기',
    )
    expect(
      (await open(null)).querySelector('main [role=alert]')?.textContent,
    ).toContain('API 키를 불러오지 못했습니다')
  })

  test.each([
    ['배포 자동화 끄기', false, { data: {} }, '키를 껐습니다'],
    ['옛 스크립트 켜기', true, { data: {} }, '키를 켰습니다'],
    ['배포 자동화 끄기', false, { error: {} }, '끄지 못했습니다'],
    ['옛 스크립트 켜기', true, null, '켜지 못했습니다'],
  ])('[%s] asks nothing: %p %p', async (name, on, answer, toast) => {
    await open()
    if (answer) api.put.mockResolvedValue(answer)
    else api.put.mockRejectedValue(new Error('offline'))
    await press(name)
    expect(api.put.mock.calls[0]).toEqual([
      '/api/keys/{id}',
      { body: { on }, params: { id: on ? 3 : 1 } },
    ])
    expect(said()).toStartWith(toast)
    if (!answer || 'error' in answer) {
      expect(said()).toContain('잠시 뒤 다시 시도해 주세요.')
      await press('닫기')
      expect(said()).toBeUndefined()
    }
  })

  test.each([
    ['옛 스크립트', '지우면 되돌릴 수 없고', { data: {} }, '키를 지웠습니다'],
    [
      '예전 배포 연동',
      '이미 만료되어 쓸 수 없는 키입니다',
      null,
      '지우지 못했습니다',
    ],
  ])('asks before %s is deleted', async (name, body, answer, toast) => {
    await open()
    if (answer) api.delete.mockResolvedValue(answer)
    else api.delete.mockRejectedValue(new Error('offline'))
    await press(`${name} 삭제`)
    expect(top()?.textContent).toContain(`‘${name}’ 키를 지울까요?`)
    expect(top()?.textContent).toContain(body)
    expect(document.activeElement?.textContent).toBe('취소')
    await press('취소')
    expect(api.delete).not.toHaveBeenCalled()
    await press(`${name} 삭제`)
    await press('삭제')
    expect(top()).toBeUndefined()
    expect(said()).toStartWith(toast)
  })
})

describe('발급 (12-2)', () => {
  it('asks for a name and a customer, and starts at 읽기 전용 for a year', async () => {
    await open()
    await press('API 키 발급')
    expect(document.activeElement).toBe(field('name'))
    expect(
      field<HTMLSelectElement>('expiry').selectedOptions[0].text,
    ).toStartWith('1년 뒤 (')
    expect(
      top()?.querySelector<HTMLInputElement>('[name=role]:checked')?.value,
    ).toBe('read')
    await press('발급')
    expect(top()?.textContent).toContain('키 이름을 넣어 주세요.')
    expect(top()?.textContent).toContain('고객을 골라 주세요.')
    expect(document.activeElement).toBe(field('name'))
    fireEvent.change(field('name'), { target: { value: '배포 자동화' } })
    expect(top()?.textContent).not.toContain('키 이름을 넣어 주세요.')
    await press('발급')
    expect(document.activeElement).toBe(field('customer'))
    expect(api.post).not.toHaveBeenCalled()
  })

  it('tells the key once, and closes only when it is kept', async () => {
    const copied = mock(async (_: string) => undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: copied },
    })
    await open()
    await press('API 키 발급')
    fireEvent.change(field('name'), { target: { value: ' 배포 자동화 ' } })
    fireEvent.change(field('customer'), { target: { value: '2' } })
    fireEvent.click(top()?.querySelector('[value=edit]') as HTMLElement)
    fireEvent.change(field('expiry'), { target: { value: '3' } })
    expect(top()?.textContent).toContain('저절로 멈추지 않습니다.')
    api.post.mockResolvedValue({ data: { item: KEYS[0], key: RAW } })
    await press('발급')
    expect(api.post.mock.calls[0]).toEqual([
      '/api/keys',
      {
        body: {
          customerId: 2,
          expiresOn: null,
          name: '배포 자동화',
          role: 'edit',
        },
      },
    ])
    expect(refresh).toHaveBeenCalled()
    expect(document.activeElement?.textContent).toBe('API 키를 발급했습니다')
    expect(
      [...(top()?.querySelectorAll('code') ?? [])].map((c) => c.textContent),
    ).toEqual([RAW, `Authorization: Bearer ${RAW}`])
    // A new tab: in this one the key would be gone.
    const docs = top()?.querySelector('a[href="/api-docs"]')
    expect(docs?.getAttribute('target')).toBe('_blank')
    expect(button('다 했습니다').disabled).toBe(true)
    // A press outside asks, as ✕ does.
    await act(async () => {
      fireEvent.click(top() as Element)
    })
    expect(top()?.textContent).toContain('API 키를 보관하지 않고 닫을까요?')
    await press('계속 보기')
    expect(top()?.textContent).toContain('이 키는 지금 한 번만 보입니다')
    await press('닫기')
    expect(top()?.textContent).toContain('API 키를 보관하지 않고 닫을까요?')
    await press('계속 보기')
    fireEvent.click(top()?.querySelector('[type=checkbox]') as HTMLElement)
    // It is one line when copied, and can be selected whole on an http address.
    await press('키 복사')
    expect(copied.mock.calls).toEqual([[RAW]])
    copied.mockRejectedValue(new Error('http'))
    await press('머리글 복사')
    expect(top()?.querySelector('[role=alert]')?.textContent).toStartWith(
      '복사하지 못했습니다. 선택된 머리글을 ',
    )
    await press('다 했습니다')
    expect(top()).toBeUndefined()
    expect(document.body.textContent).not.toContain(RAW)
  })

  it('says when none was made and keeps what was typed', async () => {
    await open(KEYS, [CUSTOMERS[0]])
    await press('API 키 발급')
    // The only customer is there already.
    expect(field<HTMLSelectElement>('customer').value).toBe('1')
    fireEvent.change(field('name'), { target: { value: '배포' } })
    for (const fail of [
      () => api.post.mockResolvedValue({ error: {} }),
      () => api.post.mockRejectedValue(new Error('offline')),
    ]) {
      fail()
      await press('발급')
      expect(top()?.querySelector('[role=alert]')?.textContent).toContain(
        '발급하지 못했습니다.',
      )
    }
    expect(field('name').value).toBe('배포')
    await press('취소')
    expect(top()?.textContent).toContain('저장하지 않고 닫을까요?')
    await press('닫기')
    expect(top()).toBeUndefined()
  })

  it('has the chosen customer, whose names the list then leaves out', async () => {
    cookieJar.get.mockImplementation((name: string) =>
      name === 'devup24_customer' ? { value: '2' } : undefined,
    )
    const container = await open([KEYS[1]])
    cookieJar.get.mockReset()
    expect(container.querySelector('tbody td')?.textContent).toBe(
      '고객 대시보드 연동',
    )
    expect(api.get).toHaveBeenCalledWith('/api/keys', {
      query: { customerId: 2 },
    })
    await press('API 키 발급')
    expect(field<HTMLSelectElement>('customer').value).toBe('2')
    await press('취소')
    expect(top()).toBeUndefined()
  })
})

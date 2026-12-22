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
import { refresh } from 'next/cache'

import { cookieJar } from '../../test-preload'

const get = mock()
const post = mock()
const put = mock()
const del = mock()
const redirect = mock()
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: del, get, post, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect,
  usePathname: () => '/settings',
  useRouter: () => ({ push: mock(), refresh: mock(), replace: mock() }),
  useSearchParams: () => new URLSearchParams(),
}))

const { dismissAddressNotice } = await import('@/actions/settings')
const { UpdateCard } = await import('@/components/pages/settings/UpdateCard')
const { AddressCard } = await import('@/components/pages/settings/AddressCard')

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

const url = () => document.getElementById('external-url') as HTMLInputElement
const card = (saved: string | null, jobs = 3) =>
  render(<AddressCard jobs={jobs} saved={saved} timezone="Asia/Seoul" />)
    .container
const EMPTY = '비어 있으면 알림에 링크를 넣지 않습니다.'
let opened: { mockRestore: () => void }
let closed: { mockRestore: () => void }
beforeEach(() => {
  for (const m of [get, post, put, del, redirect, cookieJar.set]) m.mockReset()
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

describe('외부 접속 주소 (SCR-13-7)', () => {
  it.each([
    ['saved', 'https://monitor.devfive.kr', false],
    ['empty (13-7-2)', null, true],
  ])('%s: what it is used for', (_, saved, empty) => {
    const container = card(saved)
    expect(url().value).toBe(saved ?? '')
    expect(container.textContent).toContain(
      '이 주소를 쓰는 곳알림 속 링크상세 보기 · 상태 페이지배치 작업 신호 주소3개',
    )
    expect(container.textContent?.includes(EMPTY)).toBe(empty)
    // Never greyed out: with nothing typed it says what to type.
    expect(button(container, '연결 확인').disabled).toBe(false)
  })

  it.each([
    ['reachable', '닿습니다 · 15:10 확인'],
    [
      'unreachable',
      '이 서버에서는 이 주소에 닿지 않습니다서버가 자기 공개 주소로 나가지 못하는 망일 수 있어 바깥에서는 열릴 수 있습니다. 저장은 됩니다.',
    ],
    [
      'otherServer',
      '다른 Devup24 서버가 응답했습니다이 주소가 이 서버를 가리키는지 확인해 주세요. 설치 번호가 다릅니다.',
    ],
  ])('[연결 확인]: %s', async (result, says) => {
    const container = card('https://a.com/')
    post.mockResolvedValue({
      data: { checkedAt: '2026-12-22T06:10:00Z', result },
    })
    await press(button(container, '연결 확인'))
    expect(post).toHaveBeenCalledWith('/api/settings/external-url/check', {
      body: { url: 'https://a.com' },
    })
    const live = () => container.querySelector('[aria-live]')?.textContent
    expect(live()).toBe(says)
    // The answer is about the address that was asked.
    await type(url(), 'https://b.com')
    expect(live()).toBe('')
  })

  it('throws away an answer about an address no longer in the field', async () => {
    const container = card('https://a.com')
    let answer: (v: unknown) => void = () => undefined
    post.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await press(button(container, '연결 확인'))
    await type(url(), 'https://b.com')
    await act(async () =>
      answer({
        data: { checkedAt: '2026-12-22T06:10:00Z', result: 'reachable' },
      }),
    )
    expect(container.querySelector('[aria-live]')?.textContent).toBe('')
    expect(button(container, '연결 확인').disabled).toBe(false)
  })

  it.each(['연결 확인', '저장'])(
    '[%s] refuses a path under the field (13-7-5)',
    async (name) => {
      const container = card(null)
      await type(url(), 'https://devfive.kr/devup24')
      await press(button(container, name))
      expect(container.textContent).toContain(
        'https://도메인(:포트)까지만 넣어 주세요. 뒤에 경로는 쓸 수 없습니다.',
      )
      expect(document.activeElement).toBe(url())
      expect(post).not.toHaveBeenCalled()
      expect(put).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['연결 확인', '확인하지 못했습니다.'],
    ['저장', '외부 접속 주소를 저장하지 못했습니다.'],
  ])('[%s] says when the server did not answer', async (name, says) => {
    const container = card(null)
    for (const m of [post, put]) m.mockResolvedValue({})
    await type(url(), 'https://a.com')
    await press(button(container, name))
    expect(container.querySelector('[role=alert]')?.textContent).toContain(says)
  })

  it('saves the first one without asking, tidied', async () => {
    const container = card(null)
    put.mockResolvedValue({ data: {} })
    await type(url(), ' https://a.com/ ')
    await press(button(container, '저장'))
    expect(put).toHaveBeenCalledWith('/api/settings/external-url', {
      body: { url: 'https://a.com' },
    })
    expect(url().value).toBe('https://a.com')
    expect(toasts()).toContain('저장했습니다')
  })
})

describe('새 버전 확인 (SCR-13-7)', () => {
  it.each([
    ['off', true, { data: {} }, false, []],
    // Turned on, it does not wait for the next day's check.
    ['on', false, { data: {} }, false, ['/api/system/update/check']],
    ['on, not saved', false, {}, true, []],
  ])('switches %s at once', async (_, enabled, answer, fails, asks) => {
    const { container } = render(
      <UpdateCard
        now="2026-12-22T05:10:00Z"
        timezone="Asia/Seoul"
        update={{
          available: false,
          checkedAt: null,
          enabled,
          error: null,
          latest: null,
        }}
      />,
    )
    const toggle = container.querySelector(
      '[aria-label="새 버전 확인"]',
    ) as HTMLInputElement
    expect(toggle.checked).toBe(enabled)
    let save: (v: unknown) => void = () => undefined
    put.mockReturnValue(new Promise((resolve) => (save = resolve)))
    await press(toggle)
    expect([toggle.checked, toggle.disabled]).toEqual([!enabled, true])
    expect(container.textContent).toContain('저장하는 중…')
    await act(async () => save(answer))
    expect(put).toHaveBeenCalledWith('/api/system/update', {
      body: { enabled: !enabled },
    })
    expect(container.querySelector('[role=alert]') !== null).toBe(fails)
    expect(post.mock.calls.map(([path]) => path)).toEqual(asks)
    // The page made again brings the new value; until then the switch is as it was.
    expect([toggle.checked, toggle.disabled]).toEqual([enabled, false])
  })
})

describe('외부 접속 주소 띠 (SCR-03-D2)', () => {
  it('✕ closes it for good', async () => {
    post.mockResolvedValue({ data: {} })
    await dismissAddressNotice()
    expect(post).toHaveBeenCalledWith('/api/settings/external-url/dismiss')
    expect(refresh).toHaveBeenCalled()
  })
})

const KEPT = '· 이미 보낸 알림 속 링크는 바뀌지 않습니다.'
describe('바꾸기 확인 (SCR-13-8, 13-8-2)', () => {
  it.each([
    [
      'another address',
      'https://b.com',
      3,
      '바꾸기',
      `외부 접속 주소를 바꿀까요?https://a.comhttps://b.com· 배치 작업 3개의 신호 주소가 바뀝니다. 예약 작업에 새 주소를 넣어 주세요.${KEPT}`,
    ],
    [
      'another address, no batch jobs',
      'https://b.com',
      0,
      '바꾸기',
      `외부 접속 주소를 바꿀까요?https://a.comhttps://b.com${KEPT}`,
    ],
    [
      'taking it away',
      '',
      3,
      '비우기',
      `외부 접속 주소를 비울까요?https://a.com비워 둠· 앞으로 보내는 알림에는 링크를 넣지 않습니다.· 배치 작업 3개의 신호 주소는 관리 화면을 연 주소로 보입니다. 예약 작업에 넣은 주소를 확인해 주세요.${KEPT}`,
    ],
    [
      'taking it away, no batch jobs',
      '',
      0,
      '비우기',
      `외부 접속 주소를 비울까요?https://a.com비워 둠· 앞으로 보내는 알림에는 링크를 넣지 않습니다.${KEPT}`,
    ],
  ])('asks before %s', async (_, next, jobs, action, says) => {
    const container = card('https://a.com', jobs)
    put.mockResolvedValue({ data: {} })
    await type(url(), next)
    await press(button(container, '저장'))
    expect(box().textContent).toBe(`${says}취소${action}`)
    await press(button(box(), '취소'))
    expect(put).not.toHaveBeenCalled()
    await press(button(container, '저장'))
    await press(button(box(), action))
    expect(put).toHaveBeenCalledWith('/api/settings/external-url', {
      body: { url: next || null },
    })
    expect(box()).toBeNull()
  })

  it('does not ask when it is the same address', async () => {
    const container = card('https://a.com')
    put.mockResolvedValue({ data: {} })
    await type(url(), 'https://a.com/')
    await press(button(container, '저장'))
    expect(box()).toBeNull()
    expect(put).toHaveBeenCalledTimes(1)
  })
})

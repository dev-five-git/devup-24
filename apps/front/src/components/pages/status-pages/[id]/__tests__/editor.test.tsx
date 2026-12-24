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

import { days } from '@/components/public-status/__tests__/fixtures'

import { FakeXhr } from './fake-xhr'

const get = mock()
const put = mock()
const push = mock()
const refresh = mock()
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ get, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/status-pages/2',
  useRouter: () => ({ push, refresh }),
}))

const { default: EditStatusPage } =
  await import('@/app/(admin)/status-pages/[id]/page')
const { savePage } = await import('@/actions/status-page-editor')
const { EditorPreview } = await import('../EditorPreview')

const page = {
  customerId: 1,
  description: '데브파이브가 운영하는 서비스의 상태를 알려 드립니다.',
  footer: '문의: support@devfive.kr',
  id: 2,
  isPublished: true,
  language: 'ko',
  logo: { name: 'devfive-logo.svg', size: 18 * 1024 },
  logoAlt: '데브파이브 로고',
  logoUrl: '/api/public/files/1',
  monitors: [
    { displayName: null, groupName: '웹 서비스', monitorId: 4 },
    { displayName: 'Braillify Studio', groupName: '웹 서비스', monitorId: 27 },
    { displayName: 'Golden5 API', groupName: '외부 연동', monitorId: 1 },
  ],
  path: '/status/devfive',
  slug: 'devfive',
  timezone: null,
  title: '데브파이브 서비스 상태',
}
const monitors = [
  { customerId: 1, id: 4, name: '데브파이브 홈페이지' },
  { customerId: 1, id: 27, name: '데브파이브 블로그' },
  { customerId: 1, id: 1, name: 'Golden5 API' },
  { customerId: 1, id: 9, name: '쇼핑몰 결제 API' },
  { customerId: 2, id: 50, name: '다른 고객' },
]
const preview = {
  activeNotices: [],
  offsetMinutes: 540,
  maintenances: [],
  pastMaintenances: [],
  pastNotices: [],
  services: [4, 27, 1, 9].map((id) => ({
    days: days(),
    monitorId: id,
    name: String(id),
    state: id === 1 ? 'outage' : 'operational',
    uptime90d: 100,
  })),
  updatedAt: '2026-12-21T05:25:00Z',
}
function serve(over: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = {
    '/api/auth/me': { username: 'admin' },
    '/api/monitors': monitors,
    '/api/settings': { timezone: 'Asia/Seoul' },
    '/api/status-pages/{id}': page,
    '/api/status-pages/{id}/preview': preview,
    ...over,
  }
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}
const open = async (id = '2') =>
  render(await EditStatusPage({ params: Promise.resolve({ id }) })).container
const button = (label: string) =>
  [...document.querySelectorAll('button')].find(
    (b) =>
      b.textContent === label &&
      !b.closest('[inert]') &&
      !b.closest('dialog:not([open])'),
  ) as HTMLButtonElement
const field = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (el: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  fireEvent.change(el, { target: { value } })
const groups = (container: HTMLElement) =>
  [...container.querySelectorAll('main section[aria-label]')]
    .filter((s) => !s.closest('[inert]'))
    .map(
      (s) =>
        `${s.getAttribute('aria-label')}:${[...s.querySelectorAll('input')].map((i) => i.value).join('+')}`,
    )
const handle = (label: string) =>
  document.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement
const key = (el: Element, k: string) => fireEvent.keyDown(el, { key: k })
/** happy-dom drops clientY from a DragEvent init; React reads it from a MouseEvent. */
const dragOver = (el: Element, clientY = 0) =>
  fireEvent(
    el,
    new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY }),
  )
/** happy-dom's DataTransfer has no setDragImage. */
const dt = {
  effectAllowed: '',
  setData: () => undefined,
  setDragImage: () => undefined,
}
const addDialog = () =>
  document.querySelector(
    'dialog[aria-labelledby="add-services-title"]',
  ) as HTMLElement
const ask = () =>
  document.querySelector('dialog[role=alertdialog]') as HTMLElement
const answer = (label: string) =>
  act(async () => {
    fireEvent.click(
      [...ask().querySelectorAll('button')].find(
        (b) => b.textContent === label,
      ) as HTMLElement,
    )
  })
const said = (container: HTMLElement) =>
  [...container.querySelectorAll('output')].map((o) => o.textContent).join('')

const RealXhr = globalThis.XMLHttpRequest
let confirm: ReturnType<typeof spyOn>
let opened: ReturnType<typeof spyOn>
let dragImage: ReturnType<typeof spyOn>
let closed: ReturnType<typeof spyOn>
beforeEach(() => {
  get.mockReset()
  put.mockReset()
  push.mockClear()
  refresh.mockClear()
  // The browser's confirm() is not used any more (검수 19:48).
  confirm = spyOn(window, 'confirm')
  // happy-dom has no setDragImage.
  dragImage = spyOn(DataTransfer.prototype, 'setDragImage').mockImplementation(
    () => undefined,
  )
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
  expect(confirm).not.toHaveBeenCalled()
  confirm.mockRestore()
  opened.mockRestore()
  dragImage.mockRestore()
  closed.mockRestore()
  globalThis.XMLHttpRequest = RealXhr
})

describe('/status-pages/:id 편집 (08-2)', () => {
  it('leads to the switch while it is not published (08-8-4)', async () => {
    serve({ '/api/status-pages/{id}': { ...page, isPublished: false } })
    const container = await open()
    const main = container.querySelector('main')
    expect(main?.textContent).toContain('데브파이브 서비스 상태게시 안 함')
    expect(main?.textContent).toContain(
      '게시하지 않은 상태 페이지입니다이용자가 열면 ‘없는 주소’가 나옵니다. 아래 미리보기로 확인하고 ‘공개 설정’에서 게시해 주세요.',
    )
    expect(
      [...(main?.querySelectorAll('a') ?? [])]
        .find((a) => a.textContent === '공개 설정 열기')
        ?.getAttribute('href'),
    ).toBe('/status-pages/2/visibility?focus=publish')
    expect(main?.textContent).not.toContain('공개 화면 열기')
  })

  it('opens the saved page with the preview beside', async () => {
    serve()
    const container = await open()
    expect(container.querySelector('main h2')?.textContent).toBe(
      '데브파이브 서비스 상태',
    )
    expect(
      container.querySelector('a[href="/status/devfive"]')?.textContent,
    ).toBe('공개 화면 열기')
    const tabs = [
      ...container.querySelectorAll('nav[aria-label="상태 페이지 편집"] a'),
    ]
    expect(
      tabs.map((t) => [
        t.textContent,
        t.getAttribute('href'),
        t.getAttribute('aria-current'),
      ]),
    ).toEqual([
      ['내용', '/status-pages/2', 'page'],
      ['장애 공지', '/status-pages/2/notices', null],
      ['공개 설정', '/status-pages/2/visibility', null],
      ['정적 내보내기', '/status-pages/2/static', null],
    ])
    expect(field('page-title').value).toBe('데브파이브 서비스 상태')
    expect(field('page-slug').value).toBe('devfive')
    expect(container.textContent).toContain(
      'localhost/status/devfive · 영문 소문자·숫자·하이픈 3~40자',
    )
    expect(field('page-logoAlt').value).toBe('데브파이브 로고')
    expect(container.textContent).toContain('devfive-logo.svg18KB')
    expect(groups(container)).toEqual([
      '웹 서비스:데브파이브 홈페이지+Braillify Studio',
      '외부 연동:Golden5 API',
    ])
    // The preview draws the page as it would be.
    const shown = container.querySelector('[inert]') as HTMLElement
    expect(shown.querySelector('h1')?.textContent).toBe(
      '일부 서비스에 장애가 있습니다',
    )
    expect([...shown.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(
      ['데브파이브 홈페이지', 'Braillify Studio', 'Golden5 API'],
    )
    // Its query asked for the page's own offset.
    expect(
      get.mock.calls.find(
        (c) => c[0] === '/api/status-pages/{id}/preview',
      )?.[1],
    ).toEqual({
      params: { id: 2 },
      query: { offsetMinutes: 540 },
    })
  })

  it('is not there for a missing page or a wrong address', async () => {
    serve({ '/api/status-pages/{id}': undefined })
    await expect(open()).rejects.toThrow('notFound')
    await expect(open('abc')).rejects.toThrow('notFound')
  })

  it('changes the preview as the form changes', async () => {
    serve({ '/api/settings': undefined, '/api/auth/me': undefined })
    const container = await open()
    const shown = container.querySelector('[inert]') as HTMLElement
    type(field('page-title'), '새 제목')
    type(container.querySelector('textarea') as HTMLTextAreaElement, '설명')
    type(field('page-footer'), '전화 02-000-0000')
    fireEvent.change(document.querySelectorAll('select')[1], {
      target: { value: 'UTC' },
    })
    expect(shown.querySelector('footer')?.textContent).toContain(
      '전화 02-000-0000',
    )
    expect(shown.textContent).toContain('마지막 갱신 05:25 (GMT)')
    fireEvent.change(document.querySelectorAll('select')[0], {
      target: { value: 'ko' },
    })
    // 표시 이름 of a service.
    type(
      document.querySelector(
        'input[aria-label="Golden5 API 표시 이름"]',
      ) as HTMLInputElement,
      'Golden5',
    )
    expect(
      [...shown.querySelectorAll('h3')].map((h) => h.textContent),
    ).toContain('Golden5')
    // Without a logo the header names the page.
    fireEvent.click(button('지우기'))
    expect(shown.querySelector('header')?.textContent).toContain('새 제목')
    expect(field('page-logoAlt')).toBeNull()
  })

  it('checks before saving and moves to the first thing to fix', async () => {
    serve()
    await open()
    type(field('page-title'), ' ')
    type(field('page-slug'), 'Bad Slug')
    type(field('page-logoAlt'), '')
    type(field('page-footer'), '가'.repeat(501))
    fireEvent.click(button('저장'))
    expect(document.activeElement).toBe(field('page-title'))
    expect(field('page-title').getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).toContain(
      '영문 소문자·숫자·하이픈 3~40자로 써 주세요',
    )
    expect(document.body.textContent).toContain(
      '로고를 올렸으면 대체 글을 넣어 주세요',
    )
    expect(document.body.textContent).toContain(
      '아래쪽 글은 500자까지 쓸 수 있습니다',
    )
    expect(put).not.toHaveBeenCalled()
    // Typing again clears that field's error.
    type(field('page-title'), '제목')
    expect(field('page-title').getAttribute('aria-invalid')).toBeNull()
  })

  it('saves everything at once and says so', async () => {
    serve()
    const container = await open()
    put.mockResolvedValueOnce({ data: page })
    await act(async () => {
      fireEvent.click(button('저장'))
    })
    expect(put).toHaveBeenCalledWith('/api/status-pages/{id}', {
      body: {
        customerId: 1,
        description: '데브파이브가 운영하는 서비스의 상태를 알려 드립니다.',
        footer: '문의: support@devfive.kr',
        language: 'ko',
        logoAlt: '데브파이브 로고',
        logoUrl: '/api/public/files/1',
        monitors: [
          { displayName: null, groupName: '웹 서비스', monitorId: 4 },
          {
            displayName: 'Braillify Studio',
            groupName: '웹 서비스',
            monitorId: 27,
          },
          { displayName: null, groupName: '외부 연동', monitorId: 1 },
        ],
        slug: 'devfive',
        timezone: 'Asia/Seoul',
        title: '데브파이브 서비스 상태',
      },
      params: { id: 2 },
    })
    expect(refresh).toHaveBeenCalled()
    expect(said(container)).toContain('저장했습니다')
  })

  it('keeps what was typed when saving fails and says why at the top', async () => {
    serve()
    const container = await open()
    type(field('page-title'), '바꾼 제목')
    const scroll = spyOn(
      HTMLElement.prototype,
      'scrollIntoView',
    ).mockImplementation(() => undefined)
    put.mockResolvedValueOnce({ error: { message: 'internal' } })
    await act(async () => {
      fireEvent.click(button('저장'))
    })
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      '저장하지 못했습니다저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요. 공개 화면은 이전 내용 그대로입니다.',
    )
    expect(scroll).toHaveBeenCalled()
    expect(field('page-title').value).toBe('바꾼 제목')
    // A used 주소 이름 goes under its field.
    put.mockResolvedValueOnce({
      error: { message: '이미 쓰고 있는 주소 이름입니다' },
    })
    await act(async () => {
      fireEvent.click(button('저장'))
    })
    expect(document.activeElement).toBe(field('page-slug'))
    expect(document.body.textContent).toContain(
      '이미 쓰고 있는 주소 이름입니다',
    )
    scroll.mockRestore()
  })

  it('asks before leaving with unsaved changes', async () => {
    serve()
    const container = await open()
    // Nothing changed: 취소 leaves at once.
    await act(async () => {
      fireEvent.click(button('취소'))
    })
    expect(ask()).toBeNull()
    expect(push).toHaveBeenCalledWith('/status-pages')
    push.mockClear()
    type(field('page-title'), '바꾼 제목')
    fireEvent.click(button('취소'))
    expect(ask().textContent).toBe(
      '저장하지 않고 떠날까요?저장하지 않은 내용은 공개 화면에 반영되지 않고 사라집니다.계속 편집떠나기',
    )
    await answer('계속 편집')
    expect(push).not.toHaveBeenCalled()
    expect(field('page-title').value).toBe('바꾼 제목')
    // Closing the tab asks the browser's own question.
    const unload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unload)
    expect(unload.defaultPrevented).toBe(true)
    // A link inside the app asks and is followed on 떠나기; one to a new tab does not ask.
    const tab = container.querySelector('nav a') as HTMLAnchorElement
    const stay = new MouseEvent('click', { bubbles: true, cancelable: true })
    fireEvent(tab, stay)
    expect(stay.defaultPrevented).toBe(true)
    await answer('계속 편집')
    expect(push).not.toHaveBeenCalled()
    const away = new MouseEvent('click', { bubbles: true, cancelable: true })
    const external = container.querySelector(
      'a[target="_blank"]',
    ) as HTMLElement
    // Keep happy-dom from loading the page itself.
    external.addEventListener('click', (e) => e.preventDefault())
    fireEvent(external, away)
    expect(ask()).toBeNull()
    fireEvent(tab, new MouseEvent('click', { bubbles: true, cancelable: true }))
    await answer('떠나기')
    expect(push).toHaveBeenCalledWith('/status-pages/2')
    // A click outside any link is left alone.
    fireEvent.click(container.querySelector('main h2') as HTMLElement)
    expect(ask()).toBeNull()
    fireEvent.click(button('취소'))
    await answer('떠나기')
    expect(push).toHaveBeenCalledWith('/status-pages')
  })
})

describe('Back and Forward with unsaved changes (검수 19:50)', () => {
  // happy-dom has no Navigation API.
  const traverseTo = mock()
  /** Announces a move as the browser does; true when the page stopped it. */
  const announce = ({
    cancelable = true,
    key = 'back',
    navigationType = 'traverse',
    sameDocument = true,
  } = {}) => {
    const event = Object.assign(new Event('navigate', { cancelable }), {
      destination: { key, sameDocument },
      navigationType,
    })
    act(() => {
      window.navigation.dispatchEvent(event)
    })
    return event.defaultPrevented
  }
  beforeEach(() => {
    traverseTo.mockReset()
    // A move the page asks for is announced too.
    traverseTo.mockImplementation((key: string) => announce({ key }))
    Object.defineProperty(window, 'navigation', {
      configurable: true,
      value: Object.assign(new EventTarget(), { traverseTo }),
    })
  })
  afterEach(() => {
    Reflect.deleteProperty(window, 'navigation')
  })

  it('stays for 계속 편집 and goes on 떠나기', async () => {
    serve()
    await open()
    // Nothing changed: it just goes.
    expect(announce()).toBe(false)
    type(field('page-title'), '바꾼 제목')
    expect(announce()).toBe(true)
    expect(ask().textContent).toStartWith('저장하지 않고 떠날까요?')
    // Pressed again while it asks: still one question.
    expect(announce()).toBe(true)
    expect(document.querySelectorAll('[role=alertdialog]')).toHaveLength(1)
    await answer('계속 편집')
    expect(traverseTo).not.toHaveBeenCalled()
    expect(field('page-title').value).toBe('바꾼 제목')
    expect(announce({ key: 'forward' })).toBe(true)
    await answer('떠나기')
    expect(traverseTo.mock.calls).toEqual([['forward']])
    // Not stopped a second time.
    expect(traverseTo.mock.results[0].value).toBe(false)
  })

  it.each([
    ['another document: the browser asks', { sameDocument: false }],
    ['a link: asked about when pressed', { navigationType: 'push' }],
    ['a move the browser lets nobody stop', { cancelable: false }],
  ])('leaves alone %s', async (_, move) => {
    serve()
    await open()
    type(field('page-title'), '바꾼 제목')
    expect(announce(move)).toBe(false)
    expect(ask()).toBeNull()
  })
})

describe('보여 줄 서비스', () => {
  it('moves a service with the keyboard and puts it back with Esc', async () => {
    serve()
    const container = await open()
    const home = handle('데브파이브 홈페이지 옮기기')
    key(home, ' ')
    expect(home.getAttribute('aria-pressed')).toBe('true')
    expect(said(container)).toContain(
      '‘데브파이브 홈페이지’ 서비스를 들었습니다.',
    )
    key(home, 'ArrowDown')
    expect(groups(container)[0]).toBe(
      '웹 서비스:Braillify Studio+데브파이브 홈페이지',
    )
    expect(document.activeElement).toBe(handle('데브파이브 홈페이지 옮기기'))
    key(document.activeElement as Element, 'ArrowDown')
    expect(groups(container)).toEqual([
      '웹 서비스:Braillify Studio',
      '외부 연동:데브파이브 홈페이지+Golden5 API',
    ])
    expect(said(container)).toContain('외부 연동 묶음 1번째')
    // Nothing below the last place, nothing above the first.
    key(document.activeElement as Element, 'ArrowLeft')
    key(document.activeElement as Element, 'Escape')
    expect(groups(container)[0]).toBe(
      '웹 서비스:데브파이브 홈페이지+Braillify Studio',
    )
    expect(said(container)).toContain('옮기기를 취소했습니다.')
    // Lift, move up past the top (nothing), put down.
    const again = handle('데브파이브 홈페이지 옮기기')
    key(again, 'Enter')
    key(again, 'ArrowUp')
    key(again, 'Enter')
    expect(said(container)).toContain('웹 서비스 묶음 1번째에 놓았습니다.')
    // Keys other than Space/Enter do nothing while nothing is lifted.
    key(again, 'ArrowDown')
    expect(groups(container)[0]).toBe(
      '웹 서비스:데브파이브 홈페이지+Braillify Studio',
    )
    const golden = handle('Golden5 API 옮기기')
    key(golden, ' ')
    key(golden, 'ArrowDown')
    key(golden, 'ArrowUp')
    expect(groups(container)[0]).toBe(
      '웹 서비스:데브파이브 홈페이지+Braillify Studio+Golden5 API',
    )
    key(document.activeElement as Element, ' ')
  })

  it('moves a 묶음 with the keyboard', async () => {
    serve()
    const container = await open()
    const web = handle('웹 서비스 묶음 옮기기')
    key(web, ' ')
    expect(said(container)).toContain('웹 서비스 묶음을 들었습니다.')
    key(web, 'ArrowUp')
    key(web, 'ArrowDown')
    expect(groups(container).map((g) => g.split(':')[0])).toEqual([
      '외부 연동',
      '웹 서비스',
    ])
    expect(document.activeElement).toBe(handle('웹 서비스 묶음 옮기기'))
    key(document.activeElement as Element, 'Tab')
    key(document.activeElement as Element, 'Escape')
    expect(groups(container).map((g) => g.split(':')[0])).toEqual([
      '웹 서비스',
      '외부 연동',
    ])
    key(handle('외부 연동 묶음 옮기기'), 'Enter')
    key(handle('외부 연동 묶음 옮기기'), 'ArrowUp')
    key(handle('외부 연동 묶음 옮기기'), 'Enter')
    expect(said(container)).toContain('외부 연동 묶음을 1번째에 놓았습니다.')
    key(handle('외부 연동 묶음 옮기기'), 'ArrowDown')
    expect(groups(container).map((g) => g.split(':')[0])).toEqual([
      '외부 연동',
      '웹 서비스',
    ])
  })

  it('moves a service and a 묶음 by dragging, with the line where it lands', async () => {
    serve()
    const container = await open()
    const rowOf = (label: string) => handle(label).parentElement as HTMLElement
    const box = (el: HTMLElement, top: number) =>
      spyOn(el, 'getBoundingClientRect').mockReturnValue({
        height: 40,
        top,
      } as DOMRect)
    const lines = () =>
      [...container.querySelectorAll('main div[aria-hidden]')].filter((d) =>
        d.className.includes(''),
      ).length
    const before = lines()
    // Text the pointer crossed is unselected when the drag begins (검수 21:13).
    document.getSelection()?.selectAllChildren(container)
    expect(document.getSelection()?.rangeCount).toBe(1)
    fireEvent.dragStart(handle('Golden5 API 옮기기'), { dataTransfer: dt })
    expect(document.getSelection()?.rangeCount).toBe(0)
    expect(handle('Golden5 API 옮기기').getAttribute('aria-pressed')).toBe(
      'true',
    )
    const home = rowOf('데브파이브 홈페이지 옮기기')
    box(home, 100)
    dragOver(home, 130)
    expect(lines()).toBe(before + 1)
    fireEvent.drop(home)
    expect(groups(container)).toEqual([
      '웹 서비스:데브파이브 홈페이지+Golden5 API+Braillify Studio',
      '외부 연동:',
    ])
    expect(container.textContent).toContain(
      '감시 대상을 여기로 끌어다 놓거나 [감시 대상 추가]로 넣을 수 있습니다.',
    )
    // Into an empty 묶음.
    fireEvent.dragStart(handle('데브파이브 홈페이지 옮기기'), {
      dataTransfer: {},
    })
    const empty = container.querySelectorAll(
      'main section[aria-label]',
    )[1] as HTMLElement
    dragOver(empty)
    fireEvent.drop(empty)
    expect(groups(container)[1]).toBe('외부 연동:데브파이브 홈페이지')
    // Dragging over a row above its middle lands before it; a dragged 묶음 ignores rows.
    fireEvent.dragStart(handle('외부 연동 묶음 옮기기'), { dataTransfer: dt })
    dragOver(rowOf('Golden5 API 옮기기'))
    const web = container.querySelectorAll(
      'main section[aria-label]',
    )[0] as HTMLElement
    box(web, 0)
    dragOver(web, 10)
    fireEvent.drop(web)
    expect(groups(container).map((g) => g.split(':')[0])).toEqual([
      '외부 연동',
      '웹 서비스',
    ])
    // Ending a drag elsewhere changes nothing.
    fireEvent.dragStart(handle('Golden5 API 옮기기'), { dataTransfer: dt })
    fireEvent.dragEnd(handle('Golden5 API 옮기기'))
    dragOver(web)
    fireEvent.drop(web)
    expect(groups(container).map((g) => g.split(':')[0])).toEqual([
      '외부 연동',
      '웹 서비스',
    ])
    // A 묶음 dragged to the end.
    fireEvent.dragStart(handle('외부 연동 묶음 옮기기'), { dataTransfer: dt })
    box(web, 0)
    dragOver(web, 30)
    fireEvent.drop(web)
    expect(groups(container).map((g) => g.split(':')[0])).toEqual([
      '웹 서비스',
      '외부 연동',
    ])
  })

  it('renames, adds and removes 묶음 and services', async () => {
    serve()
    const container = await open()
    fireEvent.click(button('이름 바꾸기'))
    const name = document.querySelector(
      'input[aria-label="묶음 이름"]',
    ) as HTMLInputElement
    expect(document.activeElement).toBe(name)
    type(name, '웹')
    key(name, 'Escape')
    expect(groups(container)[0]).toMatch(/^웹 서비스:/)
    fireEvent.click(button('이름 바꾸기'))
    const again = document.querySelector(
      'input[aria-label="묶음 이름"]',
    ) as HTMLInputElement
    type(again, ' 웹 ')
    key(again, 'a')
    key(again, 'Enter')
    expect(groups(container)[0]).toMatch(/^웹:/)
    // 묶음 추가 opens its name at once; leaving it empty keeps a nameless group.
    fireEvent.click(button('묶음 추가'))
    const fresh = document.querySelector(
      'input[aria-label="묶음 이름"]',
    ) as HTMLInputElement
    expect(document.activeElement).toBe(fresh)
    fireEvent.blur(fresh)
    expect(groups(container)[2]).toBe('이름 없는 묶음:')
    // 감시 대상 추가 lists the customer's monitors not on the page and adds to the last 묶음.
    fireEvent.click(button('감시 대상 추가'))
    const dialog = addDialog()
    expect(
      [...dialog.querySelectorAll('label')].map((l) => l.textContent),
    ).toEqual(['쇼핑몰 결제 API'])
    expect(button('추가').disabled).toBe(true)
    fireEvent.click(dialog.querySelector('input') as HTMLInputElement)
    fireEvent.click(dialog.querySelector('input') as HTMLInputElement)
    fireEvent.click(dialog.querySelector('input') as HTMLInputElement)
    fireEvent.click(button('1개 추가'))
    expect(groups(container)[2]).toBe('이름 없는 묶음:쇼핑몰 결제 API')
    fireEvent.click(button('감시 대상 추가'))
    expect(addDialog().textContent).toContain(
      '넣을 수 있는 감시 대상이 없습니다.',
    )
    expect(button('추가').disabled).toBe(true)
    fireEvent.click(button('취소'))
    // ✕ takes a service off; removing a 묶음 with services asks first.
    fireEvent.click(handle('쇼핑몰 결제 API 빼기'))
    expect(groups(container)[2]).toBe('이름 없는 묶음:')
    // An empty 묶음 goes at once.
    await act(async () => {
      fireEvent.click(handle('이름 없는 묶음 지우기'))
    })
    expect(ask()).toBeNull()
    expect(groups(container)).toHaveLength(2)
    fireEvent.click(handle('웹 묶음 지우기'))
    expect(ask().textContent).toBe(
      '‘웹’ 묶음을 삭제할까요?안에 있는 서비스 2개도 이 상태 페이지에서 빠집니다. [저장]을 눌러야 공개 화면에 반영됩니다.취소삭제',
    )
    await answer('취소')
    expect(groups(container)).toHaveLength(2)
    fireEvent.click(handle('웹 묶음 지우기'))
    await answer('삭제')
    fireEvent.click(handle('외부 연동 묶음 지우기'))
    await answer('삭제')
    expect(groups(container)).toEqual([])
    // With no 묶음 left, added services go into a new '서비스' one.
    fireEvent.click(button('감시 대상 추가'))
    fireEvent.click(addDialog().querySelector('input') as HTMLInputElement)
    fireEvent.click(button('1개 추가'))
    expect(groups(container)).toEqual(['서비스:데브파이브 홈페이지'])
  })
})

describe('로고', () => {
  const file = (name: string, type: string, size = 10) => {
    const f = new File(['x'.repeat(size)], name, { type })
    return f
  }
  const pick = (f: File) => {
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    Object.defineProperty(input, 'files', { configurable: true, value: [f] })
    fireEvent.change(input)
  }
  /** How long reading a file takes depends on the machine, so wait for what comes of it. */
  const until = async (happened: () => unknown) => {
    while (!happened())
      await act(async () => {
        await new Promise((r) => setTimeout(r, 5))
      })
  }
  const sending = () => until(() => FakeXhr.last)
  beforeEach(() => {
    FakeXhr.last = null
  })

  it('uploads, shows how far, then the logo with 바꾸기 and 지우기', async () => {
    globalThis.XMLHttpRequest = FakeXhr as never
    serve()
    const container = await open()
    const logoCard = () =>
      [...container.querySelectorAll('main h3')]
        .find((h) => h.textContent === '로고 (선택)')
        ?.closest('div')?.parentElement as HTMLElement
    fireEvent.click(button('바꾸기'))
    pick(file('new-logo.svg', 'image/svg+xml'))
    await sending()
    expect(logoCard().textContent).toContain('new-logo.svg0%')
    act(() => (FakeXhr.last as FakeXhr).progress(6, 10))
    expect(logoCard().textContent).toContain('60%')
    expect(
      (
        logoCard().querySelector('progress') as HTMLProgressElement
      ).getAttribute('value'),
    ).toBe('60')
    await act(async () => {
      ;(FakeXhr.last as FakeXhr).answer(
        200,
        JSON.stringify({
          name: 'new-logo.svg',
          size: 2048,
          url: '/api/public/files/9',
        }),
      )
    })
    expect(logoCard().textContent).toContain('new-logo.svg2KB')
    expect(
      container.querySelector('[inert] header img')?.getAttribute('src'),
    ).toBe('/api/public/files/9')
    // 취소 while sending leaves the logo as it was.
    FakeXhr.last = null
    pick(file('other.png', 'image/png'))
    await sending()
    fireEvent.click(button('취소'))
    await until(() => logoCard().textContent?.includes('new-logo.svg'))
    expect(logoCard().textContent).toContain('new-logo.svg2KB')
    // A refused file keeps the logo and says why under it.
    pick(file('photo.jpg', 'image/jpeg'))
    await until(() => logoCard().querySelector('[role=alert]'))
    expect(logoCard().querySelector('[role=alert]')?.textContent).toBe(
      'PNG나 SVG 파일만 올릴 수 있습니다',
    )
    // The input empties after each pick, so the same file can be picked again; an empty pick does nothing.
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    Object.defineProperty(input, 'files', { configurable: true, value: [] })
    fireEvent.change(input)
  })

  it('takes a dropped file and says when the server refuses it', async () => {
    globalThis.XMLHttpRequest = FakeXhr as never
    serve({
      '/api/status-pages/{id}': {
        ...page,
        logo: null,
        logoAlt: null,
        logoUrl: null,
      },
    })
    const container = await open()
    const zone = button('파일 고르기').parentElement
      ?.parentElement as HTMLElement
    fireEvent.dragOver(zone)
    fireEvent.dragOver(zone)
    expect(zone.textContent).toBe('놓으면 올립니다')
    fireEvent.dragLeave(zone)
    expect(zone.textContent).toBe('여기에 끌어다 놓거나파일 고르기')
    fireEvent.dragOver(zone)
    fireEvent.drop(zone, { dataTransfer: { files: [] } })
    expect(zone.textContent).toBe('여기에 끌어다 놓거나파일 고르기')
    fireEvent.drop(zone, {
      dataTransfer: {
        files: [file('huge.png', 'image/png', 2.4 * 1024 * 1024)],
      },
    })
    await until(() => container.querySelector('[role=alert]'))
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      '1MB가 넘는 파일은 올릴 수 없습니다 (2.4MB). 크기를 줄여 다시 올려 주세요.',
    )
    fireEvent.drop(zone, {
      dataTransfer: { files: [file('logo.png', 'image/png')] },
    })
    await sending()
    await act(async () => {
      ;(FakeXhr.last as FakeXhr).answer(
        422,
        JSON.stringify({ message: '파일을 읽지 못했습니다. 다시 올려 주세요' }),
      )
    })
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      '파일을 읽지 못했습니다. 다시 올려 주세요',
    )
    // 파일 고르기 opens the chooser.
    const chooser = document.querySelector(
      'input[type=file]',
    ) as HTMLInputElement
    const click = spyOn(chooser, 'click').mockImplementation(() => undefined)
    fireEvent.click(button('파일 고르기'))
    expect(click).toHaveBeenCalled()
  })
})

describe('savePage', () => {
  const input = {
    customerId: 1,
    description: null,
    footer: null,
    language: 'ko',
    logoAlt: null,
    logoUrl: null,
    monitors: [],
    slug: 'devfive',
    timezone: 'Asia/Seoul',
    title: '제목',
  }
  it('says what the API said', async () => {
    put.mockResolvedValueOnce({ data: page })
    expect(await savePage(2, input)).toEqual({ ok: true })
    put.mockResolvedValueOnce({
      error: { message: '로고를 올리면 대체 글을 넣어 주세요' },
    })
    expect(await savePage(2, input)).toEqual({
      errors: { logoAlt: '로고를 올리면 대체 글을 넣어 주세요' },
      message: null,
      ok: false,
    })
    put.mockResolvedValueOnce({
      error: { message: '상태 페이지의 고객은 바꿀 수 없습니다' },
    })
    expect((await savePage(2, input)).ok).toBe(false)
    put.mockResolvedValueOnce({})
    expect(await savePage(2, input)).toEqual({
      errors: {},
      message: '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      ok: false,
    })
  })
})

describe('미리보기', () => {
  it('says when it could not be loaded', () => {
    const { container } = render(<EditorPreview page={null} />)
    expect(container.textContent).toContain('미리보기를 불러오지 못했습니다.')
  })
})

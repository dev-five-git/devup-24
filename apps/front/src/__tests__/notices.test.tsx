import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
  test,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

const get = mock()
const post = mock()
const put = mock()
const del = mock()
const push = mock()
const refresh = mock()

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: del, get, post, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/status-pages/2/notices',
  useRouter: () => ({ push, refresh }),
}))

const { default: NoticesPage } =
  await import('@/app/(admin)/status-pages/[id]/notices/page')
const { default: NewNoticePage } =
  await import('@/app/(admin)/status-pages/[id]/notices/new/page')
const { default: NoticePage } =
  await import('@/app/(admin)/status-pages/[id]/notices/[noticeId]/page')
const actions = await import('@/actions/notices')
const { leftFor } = await import('../../test-preload')

// 2026-12-21 14:30 KST.
const NOW = new Date('2026-12-21T05:30:00Z')
beforeAll(() => setSystemTime(NOW))
afterAll(() => setSystemTime())

const at = (hhmm: string, day = '2026-12-21') =>
  new Date(`${day}T${hhmm}:00+09:00`).toISOString()
const notices = [
  {
    affected: [1],
    createdAt: at('14:05'),
    id: 5,
    incidentId: 11,
    resolvedAt: null,
    state: 'monitoring',
    title: 'Golden5 API 응답 오류',
    updates: [
      {
        body: '원인을 찾았습니다.',
        createdAt: at('14:20'),
        id: 53,
        state: 'monitoring',
      },
      {
        body: '외부 연동 서버 쪽 문제로 보입니다.',
        createdAt: at('14:12'),
        id: 52,
        state: 'identified',
      },
      {
        body: 'Golden5 연동이 응답하지 않습니다.',
        createdAt: at('14:05'),
        id: 51,
        state: 'investigating',
      },
    ],
  },
  {
    affected: [],
    createdAt: at('11:16', '2026-11-06'),
    id: 4,
    incidentId: null,
    resolvedAt: at('11:25', '2026-11-06'),
    state: 'resolved',
    title: '고객 문의 접수 지연',
    updates: [
      {
        body: '정상입니다.',
        createdAt: at('11:25', '2026-11-06'),
        id: 42,
        state: 'resolved',
      },
    ],
  },
]
const api: Record<string, unknown> = {
  '/api/auth/me': { username: 'admin' },
  '/api/incidents/{id}': {
    incident: { monitorId: 1, monitorName: 'Golden5 API 상태' },
  },
  '/api/monitors': [
    { id: 1, name: 'Golden5 API 상태' },
    { id: 4, name: '데브파이브 홈페이지' },
  ],
  '/api/settings': { timezone: 'Asia/Seoul' },
  '/api/status-pages/{id}': {
    customerId: 1,
    id: 2,
    isPublished: true,
    monitors: [
      { displayName: 'Golden5 API', groupName: '외부 연동', monitorId: 1 },
      { displayName: null, groupName: '웹', monitorId: 4 },
    ],
    path: '/status/devfive',
    title: '데브파이브 서비스 상태',
  },
  '/api/status-pages/{id}/notices': notices,
}
function serve(over: Record<string, unknown> = {}) {
  const data = { ...api, ...over }
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}
/** 게시 안 함. */
const unpublished = {
  '/api/status-pages/{id}': {
    ...(api['/api/status-pages/{id}'] as object),
    isPublished: false,
  },
}
const BANNER =
  '게시하지 않은 상태 페이지입니다공지를 올려도 이용자가 볼 수 없습니다. 먼저 ‘공개 설정’에서 게시해 주세요.공개 설정 열기'
const said = () =>
  [...document.querySelectorAll('output')].map((o) => o.textContent).join('')
const params = (id = '2', noticeId?: string) =>
  Promise.resolve({ id, noticeId: noticeId ?? '' })
const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim()
const button = (label: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].find(
    (b) => b.textContent === label && !b.closest('dialog:not([open])'),
  ) as HTMLButtonElement
const ask = () =>
  document.querySelector('dialog[role=alertdialog]') as HTMLElement

let opened: ReturnType<typeof spyOn>
let closed: ReturnType<typeof spyOn>
beforeEach(() => {
  for (const m of [get, post, put, del, push, refresh]) m.mockClear()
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

describe('08-2 장애 공지 tab', () => {
  it('says that nobody sees them while the page is not published (08-8-4-2)', async () => {
    serve(unpublished)
    const { container } = render(
      await NoticesPage({
        params: params(),
        searchParams: Promise.resolve({ posted: '1' }),
      }),
    )
    const main = text(container.querySelector('main'))
    expect(main).toContain('데브파이브 서비스 상태게시 안 함')
    expect(main).toContain(BANNER)
    expect(main).not.toContain('공개 화면 열기')
    expect(said()).toContain('공지를 저장했습니다')
  })

  it('lists the notices going on and those of the last 90 days', async () => {
    serve()
    const { container } = render(
      await NoticesPage({
        params: params(),
        searchParams: Promise.resolve({ posted: '1' }),
      }),
    )
    const current = container.querySelector('nav a[aria-current="page"]')
    expect(text(current)).toBe('장애 공지')
    const [active, past] = (text(container.querySelector('main')) ?? '')
      .split('지난 공지 (최근 90일)')
      .map((t) => ({ textContent: t }) as Element)
    expect(text(active)).toContain(
      'Golden5 API 응답 오류조치 중14:20진행 기록 더하기수정',
    )
    expect(text(past)).toContain('고객 문의 접수 지연해결11/06 11:25보기수정')
    expect(
      container.querySelector(
        'a[href="/status-pages/2/notices/5#record-body"]',
      ),
    ).not.toBeNull()
    expect(
      container.querySelector('a[href="/status-pages/2/notices/new"]')
        ?.textContent,
    ).toBe('새 공지')
    expect(
      [...document.querySelectorAll('output')]
        .map((o) => o.textContent)
        .join(''),
    ).toContain('공지를 게시했습니다')
  })

  it('says when a table is empty, the list failed or the page is not there', async () => {
    serve({ '/api/status-pages/{id}/notices': [] })
    const empty = render(
      await NoticesPage({
        params: params(),
        searchParams: Promise.resolve({ deleted: '1' }),
      }),
    ).container
    expect(empty.textContent).toContain('진행 중인 공지가 없습니다.')
    expect(empty.textContent).toContain('최근 90일 동안 끝난 공지가 없습니다.')
    serve({ '/api/status-pages/{id}/notices': undefined })
    expect(
      render(await NoticesPage({ params: params() })).container.textContent,
    ).toContain('장애 공지를 불러오지 못했습니다')
    serve({ '/api/status-pages/{id}': undefined })
    await expect(NoticesPage({ params: params() })).rejects.toThrow('notFound')
    await expect(NoticesPage({ params: params('x') })).rejects.toThrow(
      'notFound',
    )
  })
})

describe('08-4 새 장애 공지', () => {
  test.each([
    ['published', {}, false],
    ['not published (08-8-6)', unpublished, true],
  ])('of a page %s', async (_, over, told) => {
    serve(over)
    const { container } = render(await NewNoticePage({ params: params() }))
    expect(container.textContent?.includes(BANNER)).toBe(told)
  })

  it('starts from the outage and posts with it', async () => {
    serve()
    const { container } = render(
      await NewNoticePage({
        params: params(),
        searchParams: Promise.resolve({ incident: '11' }),
      }),
    )
    const title = document.getElementById('notice-title') as HTMLInputElement
    expect(title.value).toBe('Golden5 API 응답 오류')
    expect(container.textContent).toContain(
      '감시 대상 이름으로 미리 채웠습니다',
    )
    const boxes = [
      ...container.querySelectorAll('fieldset input[type=checkbox]'),
    ] as HTMLInputElement[]
    expect(
      boxes.map((b) => [b.closest('label')?.textContent, b.checked]),
    ).toEqual([
      ['Golden5 API', true],
      ['데브파이브 홈페이지', false],
    ])
    // The preview follows as it is typed.
    const body = document.getElementById('notice-body') as HTMLTextAreaElement
    expect(text(container.querySelector('article'))).toContain(
      '내용을 쓰면 여기에 보입니다.',
    )
    fireEvent.change(body, { target: { value: '확인하고 있습니다.' } })
    fireEvent.click(
      container.querySelector('input[value="identified"]') as HTMLElement,
    )
    fireEvent.click(boxes[1])
    fireEvent.click(boxes[0])
    expect(text(container.querySelector('article'))).toBe(
      'Golden5 API 응답 오류영향데브파이브 홈페이지원인 파악14:30확인하고 있습니다.',
    )
    expect(container.textContent).toContain('10 / 2,000자')
    post.mockResolvedValueOnce({ data: { id: 6 } })
    await act(async () => {
      fireEvent.click(button('게시'))
    })
    expect(post).toHaveBeenCalledWith('/api/status-pages/{id}/notices', {
      body: {
        affected: [4],
        body: '확인하고 있습니다.',
        incidentId: 11,
        state: 'identified',
        title: 'Golden5 API 응답 오류',
      },
      params: { id: 2 },
    })
    expect(leftFor()).toBe('/status-pages/2/notices?posted=1')
  })

  it('checks before posting and says why it was not posted', async () => {
    serve({
      '/api/status-pages/{id}': {
        ...(api['/api/status-pages/{id}'] as object),
        monitors: [],
      },
    })
    const { container } = render(await NewNoticePage({ params: params() }))
    expect(container.textContent).toContain(
      '이 상태 페이지에 보여 줄 서비스가 아직 없습니다.',
    )
    expect(container.textContent).not.toContain(
      '감시 대상 이름으로 미리 채웠습니다',
    )
    fireEvent.click(button('게시'))
    expect(document.activeElement?.id).toBe('notice-title')
    expect(container.textContent).toContain('제목을 넣어 주세요')
    expect(container.textContent).toContain('내용을 넣어 주세요')
    fireEvent.change(
      document.getElementById('notice-title') as HTMLInputElement,
      {
        target: { value: '점검' },
      },
    )
    fireEvent.click(button('게시'))
    expect(document.activeElement?.id).toBe('notice-body')
    const body = document.getElementById('notice-body') as HTMLTextAreaElement
    fireEvent.change(body, { target: { value: '가'.repeat(2001) } })
    expect(button('게시').disabled).toBe(true)
    fireEvent.change(body, { target: { value: '점검합니다.' } })
    post.mockResolvedValueOnce({
      error: { message: '영향받는 서비스를 찾을 수 없습니다' },
    })
    await act(async () => {
      fireEvent.click(button('게시'))
    })
    expect(text(container.querySelector('[role=alert]'))).toBe(
      '영향받는 서비스를 찾을 수 없습니다',
    )
    post.mockResolvedValueOnce({ error: { message: 'boom' } })
    await act(async () => {
      fireEvent.click(button('게시'))
    })
    expect(text(container.querySelector('[role=alert]'))).toBe(
      '게시하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    fireEvent.click(button('취소'))
    expect(push).toHaveBeenCalledWith('/status-pages/2/notices')
  })

  it('opens without an outage it cannot find, and not for a missing page', async () => {
    serve({ '/api/incidents/{id}': undefined })
    render(
      await NewNoticePage({
        params: params(),
        searchParams: Promise.resolve({ incident: '99' }),
      }),
    )
    expect(
      (document.getElementById('notice-title') as HTMLInputElement).value,
    ).toBe('')
    serve({
      '/api/incidents/{id}': {
        incident: { monitorId: 77, monitorName: '빠진 감시' },
      },
    })
    render(
      await NewNoticePage({
        params: params(),
        searchParams: Promise.resolve({ incident: '12' }),
      }),
    )
    expect(
      [...document.querySelectorAll<HTMLInputElement>('#notice-title')].at(-1)
        ?.value,
    ).toBe('빠진 감시 응답 오류')
    serve({ '/api/status-pages/{id}': undefined })
    await expect(NewNoticePage({ params: params() })).rejects.toThrow(
      'notFound',
    )
    await expect(NewNoticePage({ params: params('x') })).rejects.toThrow(
      'notFound',
    )
  })
})

describe('08-5 공지', () => {
  const open = async () =>
    render(await NoticePage({ params: params('2', '5') as never })).container

  it('keeps a 기록 of a page not published, and says that nobody sees it', async () => {
    serve(unpublished)
    const container = await open()
    expect(text(container.querySelector('main'))).toContain(BANNER)
    fireEvent.change(
      document.getElementById('record-body') as HTMLTextAreaElement,
      { target: { value: '정상입니다.' } },
    )
    post.mockResolvedValueOnce({ data: notices[0] })
    await act(async () => {
      fireEvent.click(button('게시'))
    })
    expect(said()).toContain('기록을 저장했습니다')
  })

  it('keeps its toast while the list grows, and goes on at the new 단계', async () => {
    serve()
    const { container, rerender } = render(
      await NoticePage({ params: params('2', '5') as never }),
    )
    const chosen = () =>
      container.querySelector<HTMLInputElement>('input[name=state]:checked')
        ?.value
    expect(chosen()).toBe('monitoring')
    fireEvent.click(
      container.querySelector(
        'input[name=state][value="resolved"]',
      ) as HTMLElement,
    )
    fireEvent.change(
      document.getElementById('record-body') as HTMLTextAreaElement,
      { target: { value: '정상입니다.' } },
    )
    post.mockResolvedValueOnce({ data: notices[0] })
    await act(async () => {
      fireEvent.click(button('게시'))
    })
    const [first, ...rest] = notices
    const added = { ...first.updates[0], id: 54, state: 'resolved' }
    serve({
      '/api/status-pages/{id}/notices': [
        { ...first, state: 'resolved', updates: [added, ...first.updates] },
        ...rest,
      ],
    })
    rerender(await NoticePage({ params: params('2', '5') as never }))
    expect(container.querySelector('main ol')?.children).toHaveLength(4)
    expect(said()).toContain('기록을 게시했습니다')
    expect(chosen()).toBe('resolved')
  })

  it('shows the 기록 newest first and adds one', async () => {
    serve()
    const container = await open()
    expect(container.textContent).not.toContain(BANNER)
    // Title, 단계, and [제목·영향 고치기] to its right (명세 11:20670).
    expect(text(container.querySelector('main h2')?.parentElement)).toBe(
      'Golden5 API 응답 오류조치 중제목·영향 고치기',
    )
    const records = [...container.querySelectorAll('main ol > li')].slice(0, 3)
    expect(records.map((r) => text(r))).toEqual([
      '조치 중14:20원인을 찾았습니다.수정',
      '원인 파악14:12외부 연동 서버 쪽 문제로 보입니다.수정',
      '확인 중14:05Golden5 연동이 응답하지 않습니다.수정',
    ])
    // The preview puts the new 기록 on top.
    fireEvent.click(
      container.querySelector(
        'input[name=state][value="resolved"]',
      ) as HTMLElement,
    )
    fireEvent.change(
      document.getElementById('record-body') as HTMLTextAreaElement,
      {
        target: { value: '정상입니다.' },
      },
    )
    expect(text(container.querySelector('article li'))).toBe(
      '해결14:30정상입니다.',
    )
    post.mockResolvedValueOnce({ data: notices[0] })
    await act(async () => {
      fireEvent.click(button('게시'))
    })
    expect(post).toHaveBeenCalledWith('/api/notices/{id}/updates', {
      body: { body: '정상입니다.', state: 'resolved' },
      params: { id: 5 },
    })
    expect(refresh).toHaveBeenCalled()
    expect(
      (document.getElementById('record-body') as HTMLTextAreaElement).value,
    ).toBe('')
    expect(
      [...document.querySelectorAll('output')]
        .map((o) => o.textContent)
        .join(''),
    ).toContain('기록을 게시했습니다')
    // Empty: it asks for 내용; a refusal is said.
    fireEvent.click(button('게시'))
    expect(container.textContent).toContain('내용을 넣어 주세요')
    fireEvent.change(
      document.getElementById('record-body') as HTMLTextAreaElement,
      {
        target: { value: '다시' },
      },
    )
    post.mockResolvedValueOnce({ error: {} })
    await act(async () => {
      fireEvent.click(button('게시'))
    })
    expect(text(container.querySelector('main [role=alert]'))).toBe(
      '게시하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    fireEvent.click(button('취소'))
    expect(push).toHaveBeenCalledWith('/status-pages/2/notices')
  })

  it('fixes a 기록 in place', async () => {
    serve()
    const container = await open()
    const first = () => container.querySelector('main ol > li') as HTMLElement
    fireEvent.click(button('수정', first()))
    const area = first().querySelector('textarea') as HTMLTextAreaElement
    expect(area.value).toBe('원인을 찾았습니다.')
    fireEvent.change(area, { target: { value: '바꿈' } })
    fireEvent.click(button('취소', first()))
    expect(text(first())).toBe('조치 중14:20원인을 찾았습니다.수정')
    fireEvent.click(button('수정', first()))
    fireEvent.change(first().querySelector('textarea') as HTMLTextAreaElement, {
      target: { value: ' ' },
    })
    fireEvent.click(button('저장', first()))
    expect(text(first())).toContain('내용을 넣어 주세요')
    fireEvent.change(first().querySelector('textarea') as HTMLTextAreaElement, {
      target: { value: '인증서 문제입니다.' },
    })
    fireEvent.click(
      first().querySelector('input[value="identified"]') as HTMLElement,
    )
    put.mockResolvedValueOnce({ error: {} })
    await act(async () => {
      fireEvent.click(button('저장', first()))
    })
    expect(text(first())).toContain(
      '고치지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    put.mockResolvedValueOnce({ data: notices[0] })
    await act(async () => {
      fireEvent.click(button('저장', first()))
    })
    expect(put).toHaveBeenLastCalledWith(
      '/api/notices/{id}/updates/{updateId}',
      {
        body: { body: '인증서 문제입니다.', state: 'identified' },
        params: { id: 5, updateId: 53 },
      },
    )
    expect(first().querySelector('textarea')).toBeNull()
  })

  it('fixes the title and 영향받는 서비스 without touching the 기록', async () => {
    serve()
    const container = await open()
    const dialog = () =>
      document.querySelector(
        'dialog[aria-labelledby="notice-edit-title-heading"]',
      ) as HTMLElement
    const title = () =>
      document.getElementById('notice-edit-title') as HTMLInputElement
    const box = (name: string) =>
      [...dialog().querySelectorAll('label')]
        .find((l) => l.textContent === name)
        ?.querySelector('input') as HTMLInputElement
    expect(dialog().hasAttribute('open')).toBe(false)
    fireEvent.click(button('제목·영향 고치기'))
    expect(dialog().hasAttribute('open')).toBe(true)
    expect(text(dialog().querySelector('h2'))).toBe('제목·영향 고치기')
    expect(title().value).toBe('Golden5 API 응답 오류')
    expect(box('Golden5 API').checked).toBe(true)
    expect(box('데브파이브 홈페이지').checked).toBe(false)
    // Empty title: asked for, nothing sent.
    fireEvent.change(title(), { target: { value: ' ' } })
    fireEvent.click(button('저장', dialog()))
    expect(put).not.toHaveBeenCalled()
    expect(text(dialog())).toContain('제목을 넣어 주세요')
    expect(document.activeElement).toBe(title())
    // A refusal stays in the window with what was typed.
    fireEvent.change(title(), {
      target: { value: 'Golden5·홈페이지 응답 오류' },
    })
    fireEvent.click(box('데브파이브 홈페이지'))
    put.mockResolvedValueOnce({ error: {} })
    await act(async () => {
      fireEvent.click(button('저장', dialog()))
    })
    expect(text(dialog().querySelector('[role=alert]'))).toBe(
      '고치지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    expect(title().value).toBe('Golden5·홈페이지 응답 오류')
    put.mockResolvedValueOnce({ data: notices[0] })
    await act(async () => {
      fireEvent.click(button('저장', dialog()))
    })
    expect(put).toHaveBeenLastCalledWith('/api/notices/{id}', {
      body: { affected: [1, 4], title: 'Golden5·홈페이지 응답 오류' },
      params: { id: 5 },
    })
    expect(dialog().hasAttribute('open')).toBe(false)
    expect(
      [...document.querySelectorAll('output')]
        .map((o) => o.textContent)
        .join(''),
    ).toContain('공지를 고쳤습니다')
    expect(post).not.toHaveBeenCalled()
    expect(text(container.querySelector('main ol > li'))).toBe(
      '조치 중14:20원인을 찾았습니다.수정',
    )
    // Reopening starts from the notice again.
    fireEvent.click(button('제목·영향 고치기'))
    expect(title().value).toBe('Golden5 API 응답 오류')
    fireEvent.click(button('취소', dialog()))
    expect(dialog().hasAttribute('open')).toBe(false)
    // 취소 asks when something was changed, as ✕ does.
    fireEvent.click(button('제목·영향 고치기'))
    fireEvent.change(title(), { target: { value: '바꾼 제목' } })
    fireEvent.click(button('취소', dialog()))
    expect(text(ask())).toContain('저장하지 않고 닫을까요?')
    await act(async () => {
      fireEvent.click(button('계속 입력', ask()))
    })
    expect(title().value).toBe('바꾼 제목')
    fireEvent.click(button('취소', dialog()))
    await act(async () => {
      fireEvent.click(button('닫기', ask()))
    })
    expect(dialog().hasAttribute('open')).toBe(false)
    // ✕ closes it too while nothing changed.
    fireEvent.click(button('제목·영향 고치기'))
    await act(async () => {
      fireEvent.click(
        dialog().querySelector('button[aria-label="닫기"]') as HTMLElement,
      )
    })
    expect(dialog().hasAttribute('open')).toBe(false)
  })

  it('deletes the notice after asking', async () => {
    serve()
    await open()
    fireEvent.click(button('공지 삭제'))
    expect(text(ask())).toBe(
      '‘Golden5 API 응답 오류’ 공지를 삭제할까요?공개 화면에서 이 공지와 지금까지의 기록이 모두 사라집니다. 되돌릴 수 없습니다.취소삭제',
    )
    await act(async () => {
      fireEvent.click(button('취소', ask()))
    })
    expect(del).not.toHaveBeenCalled()
    fireEvent.click(button('공지 삭제'))
    del.mockResolvedValueOnce({ error: {} })
    await act(async () => {
      fireEvent.click(button('삭제', ask()))
    })
    expect(text(document.querySelector('main [role=alert]'))).toBe(
      '삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    fireEvent.click(button('공지 삭제'))
    del.mockResolvedValueOnce({ data: { id: 5 } })
    await act(async () => {
      fireEvent.click(button('삭제', ask()))
    })
    expect(leftFor()).toBe('/status-pages/2/notices?deleted=1')
  })

  it('is not there for a missing notice or page', async () => {
    serve()
    await expect(
      NoticePage({ params: params('2', '9') as never }),
    ).rejects.toThrow('notFound')
    await expect(
      NoticePage({ params: params('x', '5') as never }),
    ).rejects.toThrow('notFound')
    serve({ '/api/status-pages/{id}/notices': undefined })
    await expect(
      NoticePage({ params: params('2', '5') as never }),
    ).rejects.toThrow('notFound')
  })

  it('says what the API said for each action', async () => {
    post.mockResolvedValueOnce({
      error: { message: '공지를 찾을 수 없습니다' },
    })
    expect(
      await actions.addRecord(2, 5, { body: 'a', state: 'monitoring' }),
    ).toEqual({
      message: '공지를 찾을 수 없습니다',
      ok: false,
    })
  })
})

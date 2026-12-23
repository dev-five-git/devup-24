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

import { requestHeaders } from '../../test-preload'

const get = mock()
const post = mock()
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ get, post }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect,
  usePathname: () => '/status-pages',
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}))

const { default: StatusPagesPage } =
  await import('@/app/(admin)/status-pages/page')
const { createPage } = await import('@/actions/status-pages')
const { slugError } = await import('@/lib/status-pages')

const two = [
  { id: 2, monitorCount: 7, name: '기본' },
  { id: 5, monitorCount: 0, name: '가나다 복지관' },
]
const api = {
  '/api/auth/me': { username: 'admin' },
  '/api/customers': [{ id: 2 }],
  '/api/status-pages': [
    {
      id: 1,
      isPublished: true,
      monitorCount: 6,
      overall: 'degraded',
      slug: 'devfive',
      title: '데브파이브 서비스 상태',
    },
    {
      id: 2,
      isPublished: true,
      monitorCount: 2,
      overall: 'operational',
      slug: 'braillify',
      title: 'Braillify 상태',
    },
    {
      id: 3,
      isPublished: true,
      monitorCount: 2,
      overall: 'maintenance',
      slug: 'internal',
      title: '사내 시스템',
    },
    {
      id: 4,
      isPublished: true,
      monitorCount: 1,
      overall: 'outage',
      slug: 'golden5',
      title: 'Golden5',
    },
  ],
}
function serve(data: Record<string, unknown>) {
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}
const page = async () => render(await StatusPagesPage()).container
const dialog = () => document.querySelector('dialog[open]') as HTMLDialogElement

let opened: { mockRestore: () => void }
let closed: { mockRestore: () => void }
beforeEach(() => {
  get.mockReset()
  post.mockReset()
  redirect.mockClear()
  requestHeaders.set('host', 'monitor.devfive.kr')
  requestHeaders.set('x-forwarded-proto', 'https')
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
  requestHeaders.delete('host')
  requestHeaders.delete('x-forwarded-proto')
  opened.mockRestore()
  closed.mockRestore()
})

describe('/status-pages (SCR-08)', () => {
  it('lists the pages with their public address and 지금 상태', async () => {
    serve(api)
    const container = await page()
    expect(container.querySelector('h1')?.textContent).toBe('상태 페이지')
    const rows = [...container.querySelectorAll('tbody tr')].map((r) =>
      [...r.querySelectorAll('td')].map((td) => td.textContent),
    )
    expect(rows[0]).toEqual([
      '데브파이브 서비스 상태',
      'monitor.devfive.kr/status/devfive',
      '일부 장애',
      '6개',
      '편집공지 올리기',
    ])
    expect(rows.map((r) => r[2])).toEqual([
      '일부 장애',
      '정상',
      '점검 중',
      '장애',
    ])
    const link = container.querySelector('tbody a[target=_blank]')
    expect(link?.getAttribute('href')).toBe(
      'https://monitor.devfive.kr/status/devfive',
    )
    // The cell may cut the address at its start: all of it on hover and read out.
    expect(link?.getAttribute('aria-label')).toBe(
      'monitor.devfive.kr/status/devfive 새 탭에서 열기',
    )
    expect(link?.querySelector('[title]')?.getAttribute('title')).toBe(
      'monitor.devfive.kr/status/devfive',
    )
    expect(
      container.querySelector('a[href="/status-pages/1"]')?.textContent,
    ).toBe('편집')
    expect(
      container.querySelector('a[href="/status-pages/1/notices/new"]')
        ?.textContent,
    ).toBe('공지 올리기')
  })

  it.each([
    [
      '08-7: connected, its own domain',
      { domain: 'status.devfive.kr', domainState: 'connected' },
      ['데브파이브 서비스 상태', 'status.devfive.kr'],
      'https://status.devfive.kr',
    ],
    [
      '08-7: not opening, the first address and why',
      { domain: 'status.devfive.kr', domainState: 'needsSetup' },
      [
        '데브파이브 서비스 상태',
        'monitor.devfive.kr/status/devfive자체 도메인 설정이 필요합니다',
      ],
      'https://monitor.devfive.kr/status/devfive',
    ],
    [
      'a 설정 파일 came without its password: nobody can open it',
      { isPrivate: true, needsPassword: true },
      [
        '데브파이브 서비스 상태비공개',
        'monitor.devfive.kr/status/devfive비밀번호를 넣어야 열립니다',
      ],
      'https://monitor.devfive.kr/status/devfive',
    ],
    [
      'being looked at, the first address alone',
      { domain: 'status.devfive.kr', domainState: 'checking' },
      ['데브파이브 서비스 상태', 'monitor.devfive.kr/status/devfive'],
      'https://monitor.devfive.kr/status/devfive',
    ],
    [
      '08-7: 비공개 beside the name',
      { isPrivate: true },
      ['데브파이브 서비스 상태비공개', 'monitor.devfive.kr/status/devfive'],
      'https://monitor.devfive.kr/status/devfive',
    ],
  ])('%s', async (_, over, cells, href) => {
    serve({
      ...api,
      '/api/status-pages': [{ ...api['/api/status-pages'][0], ...over }],
    })
    const container = await page()
    expect(
      [...container.querySelectorAll('tbody td')]
        .slice(0, 2)
        .map((td) => td.textContent),
    ).toEqual(cells)
    // The card of the phone says and opens the same.
    const card = container.querySelector('ul[aria-label="상태 페이지"] li')
    for (const words of cells
      .join('')
      .split(/(?=monitor|status\.|자체|비공개)/))
      expect(card?.textContent).toContain(words)
    expect(
      [...container.querySelectorAll('a[target=_blank][aria-label]')]
        .filter((a) => a.getAttribute('aria-label')?.endsWith('새 탭에서 열기'))
        .map((a) => a.getAttribute('href')),
    ).toEqual([href, href])
  })

  it.each([
    [{}, 'monitor.devfive.kr/status/devfive'],
    // 게시 안 함 alone: what else keeps it closed does not matter yet.
    [
      { isPrivate: true, needsPassword: true },
      'monitor.devfive.kr/status/devfive',
    ],
    [
      { domain: 'status.devfive.kr', domainState: 'connected' },
      'status.devfive.kr',
    ],
  ])(
    '08-9: not published, its address is no link %#',
    async (over, address) => {
      const row = {
        ...api['/api/status-pages'][0],
        isPublished: false,
        ...over,
      }
      serve({ ...api, '/api/status-pages': [row] })
      const container = await page()
      expect(
        [...container.querySelectorAll('tbody td')]
          .slice(0, 2)
          .map((td) => td.textContent),
      ).toEqual(['데브파이브 서비스 상태게시 안 함', address])
      expect(
        container.querySelector('tbody [title]')?.getAttribute('title'),
      ).toBe(address)
      const card = container.querySelector('ul[aria-label="상태 페이지"] li')
      expect(card?.textContent).toContain(`게시 안 함${address}서비스`)
      expect(container.querySelector('main a[target=_blank]')).toBeNull()
    },
  )

  it('has an empty state and a failure block', async () => {
    serve({ ...api, '/api/status-pages': [] })
    expect((await page()).textContent).toContain('아직 상태 페이지가 없습니다')
    serve({})
    expect((await page()).querySelector('[role=alert]')?.textContent).toContain(
      '상태 페이지를 불러오지 못했습니다',
    )
  })

  it('asks whose the page is in 전체 보기, then names it (08-1-3)', async () => {
    const address = spyOn(window.history, 'replaceState')
    const button = (root: ParentNode, name: string) =>
      [...root.querySelectorAll('button')].find(
        (b) => b.textContent === name,
      ) as HTMLElement
    serve({ ...api, '/api/customers': two })
    const container = await page()
    fireEvent.click(button(container, '상태 페이지 만들기'))
    expect(dialog().textContent).toContain('어느 고객에 추가할까요?')
    fireEvent.click(
      dialog().querySelector('input[type=radio][value="5"]') as HTMLElement,
    )
    fireEvent.click(button(dialog(), '다음'))
    expect(address.mock.lastCall?.[2]).toBe('/status-pages?new=1&customer=5')
    expect(dialog().textContent).toContain(
      '가나다 복지관이 고객의 상태 페이지로 만듭니다.',
    )
    expect(
      dialog().querySelector<HTMLInputElement>('[name=customerId]')?.value,
    ).toBe('5')
    await act(async () => {
      fireEvent.click(button(dialog(), '취소'))
    })
    expect(address.mock.lastCall?.[2]).toBe('/status-pages')
    address.mockRestore()
  })

  it.each([
    ['a customer', '5', '상태 페이지 만들기'],
    ['one that is gone', '9', '어느 고객에 추가할까요?'],
  ])('/status-pages?new=1 with %s', async (_, customer, title) => {
    serve({ ...api, '/api/customers': two })
    render(
      await StatusPagesPage({
        searchParams: Promise.resolve({ customer, new: '1' }),
      }),
    )
    expect(dialog().querySelector('h2')?.textContent).toBe(title)
  })

  it('makes a page and opens its editor (08-1)', async () => {
    serve(api)
    const container = await page()
    fireEvent.click(
      [...container.querySelectorAll('button')].find(
        (b) => b.textContent === '상태 페이지 만들기',
      ) as HTMLElement,
    )
    expect(dialog().querySelector('h2')?.textContent).toBe('상태 페이지 만들기')
    const slug = dialog().querySelector('[name=slug]') as HTMLInputElement
    expect(dialog().textContent).toContain(
      'monitor.devfive.kr/status/customer · 영문 소문자·숫자·하이픈 3~40자',
    )
    fireEvent.change(slug, { target: { value: 'golden5' } })
    expect(dialog().textContent).toContain('monitor.devfive.kr/status/golden5')
    fireEvent.change(
      dialog().querySelector('[name=title]') as HTMLInputElement,
      { target: { value: 'Golden5 상태' } },
    )
    post.mockResolvedValueOnce({
      error: { message: '이미 쓰고 있는 주소 이름입니다' },
    })
    await act(async () => {
      fireEvent.click(
        [...dialog().querySelectorAll('button')].find(
          (b) => b.textContent === '만들고 편집하기',
        ) as HTMLElement,
      )
    })
    expect(dialog().textContent).toContain('이미 쓰고 있는 주소 이름입니다')
    post.mockResolvedValueOnce({
      error: { message: '고객을 찾을 수 없습니다' },
    })
    await act(async () => {
      fireEvent.click(
        [...dialog().querySelectorAll('button')].find(
          (b) => b.textContent === '만들고 편집하기',
        ) as HTMLElement,
      )
    })
    expect(dialog().querySelector('[role=alert]')?.textContent).toBe(
      '고객을 찾을 수 없습니다',
    )
    // 취소 after typing asks first, in the 04-6 frame.
    fireEvent.input(slug)
    fireEvent.click(
      [...dialog().querySelectorAll('button')].find(
        (b) => b.textContent === '취소',
      ) as HTMLElement,
    )
    const ask = document.querySelector(
      'dialog[role=alertdialog]',
    ) as HTMLElement
    await act(async () => {
      fireEvent.click(
        [...ask.querySelectorAll('button')].find(
          (b) => b.textContent === '닫기',
        ) as HTMLElement,
      )
    })
    expect(dialog()).toBeNull()
    // Nothing typed: 취소 closes at once.
    fireEvent.click(
      [...container.querySelectorAll('button')].find(
        (b) => b.textContent === '상태 페이지 만들기',
      ) as HTMLElement,
    )
    fireEvent.click(
      [...dialog().querySelectorAll('button')].find(
        (b) => b.textContent === '취소',
      ) as HTMLElement,
    )
    expect(dialog()).toBeNull()
  })
})

describe('createPage', () => {
  const form = (fields: Record<string, string>) => {
    const data = new FormData()
    for (const [k, v] of Object.entries(fields)) data.set(k, v)
    return data
  }
  const start = { errors: {}, message: null }

  it('checks the title and 주소 이름 first', async () => {
    expect(await createPage(start, form({ slug: '', title: '' }))).toEqual({
      errors: { slug: '주소 이름을 넣어 주세요', title: '제목을 넣어 주세요' },
      message: null,
    })
    expect(
      (await createPage(start, form({ slug: 'Bad', title: '가'.repeat(101) })))
        .errors,
    ).toEqual({
      slug: '영문 소문자·숫자·하이픈 3~40자로 써 주세요',
      title: '제목은 100자까지 쓸 수 있습니다',
    })
    expect(slugError('-ab')).not.toBeNull()
    expect(slugError('ab-')).not.toBeNull()
    expect(slugError('a-b')).toBeNull()
    expect(post).not.toHaveBeenCalled()
  })

  it('makes it and opens 08-2, or says why not', async () => {
    const ok = form({ customerId: '2', slug: 'golden5', title: 'Golden5' })
    post.mockResolvedValueOnce({ data: { id: 9 } })
    expect((await createPage(start, ok)).to).toBe('/status-pages/9')
    expect(post).toHaveBeenCalledWith('/api/status-pages', {
      body: { customerId: 2, monitors: [], slug: 'golden5', title: 'Golden5' },
    })
    post.mockResolvedValueOnce({
      error: { message: '고객을 찾을 수 없습니다' },
    })
    expect((await createPage(start, ok)).message).toBe(
      '고객을 찾을 수 없습니다',
    )
    post.mockResolvedValueOnce({})
    expect((await createPage(start, ok)).message).toBe(
      '만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  })
})

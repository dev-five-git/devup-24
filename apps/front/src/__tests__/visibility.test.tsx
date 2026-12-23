import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  test,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import type { PageDomain, PageVisibility } from '@/lib/domain-text'

const api = { get: mock(), post: mock(), put: mock() }
mock.module('@/lib/api', () => ({ serverApi: async () => api }))
const notFound = mock(() => {
  throw new Error('notFound')
})
const push = mock()
mock.module('next/navigation', () => ({
  notFound,
  redirect: mock(),
  usePathname: () => '/status-pages/1/visibility',
  useRouter: () => ({ push, refresh: mock(), replace: mock() }),
  useSearchParams: () => new URLSearchParams(),
}))

const { default: VisibilityPage } =
  await import('../app/(admin)/status-pages/[id]/visibility/page')
const { DOMAIN_DOC } =
  await import('@/components/pages/status-pages/[id]/visibility/DomainCard')

const WANTED = { kind: 'CNAME', value: 'monitor.devfive.kr' }
const DOMAIN: PageDomain = {
  checkedAt: '2026-12-20T06:40:00Z',
  domain: 'status.devfive.kr',
  goesOn: true,
  reason: 'dns',
  records: { cname: null, ips: [] },
  state: 'checking',
}
const CONNECTED: PageDomain = { ...DOMAIN, reason: null, state: 'connected' }

function visibility(over: Partial<PageVisibility> = {}): PageVisibility {
  return {
    activeNoticeCount: 0,
    domain: null,
    hasPassword: false,
    isPrivate: false,
    isPublished: true,
    poweredBy: true,
    wanted: WANTED,
    ...over,
  }
}

const realFetch = globalThis.fetch
beforeEach(() => {
  for (const f of [api.get, api.post, api.put, push]) f.mockReset()
  globalThis.fetch = mock(async () =>
    Response.json({ proof: 'enc:v1:x' }),
  ) as unknown as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
})

/** The screen with this saved, and a 외부 접속 주소 when there is a value for the DNS. */
async function open(saved: PageVisibility, focus?: string) {
  api.get.mockImplementation(async (path: string) => ({
    data: {
      '/api/auth/me': { username: 'admin' },
      '/api/customers': [{ id: 1, name: '데브파이브', timezone: null }],
      '/api/settings': {
        externalUrl: saved.wanted ? 'https://monitor.devfive.kr' : null,
        timezone: 'Asia/Seoul',
      },
      '/api/status-pages/{id}': {
        connectedDomain:
          saved.domain?.state === 'connected' ? saved.domain.domain : null,
        customerId: 1,
        isPublished: saved.isPublished,
        path: '/status/devfive',
        slug: 'devfive',
        title: '데브파이브 서비스 상태',
      },
      '/api/status-pages/{id}/visibility': saved,
    }[path],
  }))
  const view = render(
    await VisibilityPage({
      params: Promise.resolve({ id: '1' }),
      searchParams: Promise.resolve({ focus }),
    }),
  )
  const box = (label: string) => view.getByLabelText(label) as HTMLInputElement
  // The account menu above has buttons of the same names in its own window.
  const button = (name: string) =>
    [
      ...(
        asked() ?? (view.container.querySelector('main') as Element)
      ).querySelectorAll('button'),
    ].find((b) => b.textContent === name) as HTMLButtonElement
  return {
    ...view,
    box,
    button,
    press: (name: string) =>
      act(async () => {
        fireEvent.click(button(name))
      }),
    says: (label: string) =>
      document.getElementById(box(label).getAttribute('aria-describedby') ?? '')
        ?.textContent,
    type: (label: string, value: string) =>
      fireEvent.change(box(label), { target: { value } }),
  }
}
/** The question on top, if one is asked. */
const asked = () => document.querySelector('main dialog[open]')
const sent = () => api.put.mock.calls.map(([, options]) => options.body)

describe('/status-pages/:id/visibility 공개 설정 (08-6)', () => {
  it('is a tab of the editor and has four cards', async () => {
    const { container } = await open(visibility())
    expect(
      container.querySelector('nav [aria-current="page"]')?.textContent,
    ).toBe('공개 설정')
    expect(
      [...container.querySelectorAll('h3')].map((h) => h.textContent),
    ).toEqual(['게시', '자체 도메인', '비공개로 보기', '아래쪽 표시'])
  })

  it('puts the focus on the switch from [공개 설정 열기] (08-8-4)', async () => {
    const { box } = await open(visibility({ isPublished: false }), 'publish')
    expect(document.activeElement).toBe(box('게시'))
  })

  it('puts the focus on the password when that is what is missing', async () => {
    const empty = visibility({ isPrivate: true })
    const { box, unmount } = await open(empty, 'password')
    expect(document.activeElement).toBe(box('비밀번호'))
    unmount()
    const other = await open(empty)
    expect(document.activeElement).not.toBe(other.box('비밀번호'))
  })

  test.each([
    ['its first address', DOMAIN, '/status/devfive'],
    ['its domain once connected', CONNECTED, 'https://status.devfive.kr'],
  ])('[공개 화면 열기] goes to %s', async (_, domain, href) => {
    const { getByText } = await open(visibility({ domain }))
    expect(getByText('공개 화면 열기').closest('a')?.getAttribute('href')).toBe(
      href,
    )
  })

  test.each([
    ['no number', 'x', visibility()],
    ['no such page', '9', undefined],
  ])('is not there: %s', async (_, id, saved) => {
    api.get.mockResolvedValue({ data: saved })
    if (!saved) api.get.mockResolvedValue({})
    await expect(
      VisibilityPage({ params: Promise.resolve({ id }) }),
    ).rejects.toThrow('notFound')
  })
})

describe('자체 도메인', () => {
  it('08-6: shows the value for the DNS and copies it', async () => {
    const copied = mock(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: copied },
    })
    const { container, getByText, press } = await open(
      visibility({ domain: DOMAIN }),
    )
    expect(getByText('연결 확인 중')).toBeTruthy()
    expect(
      [...container.querySelectorAll('dd')].map((d) => d.textContent),
    ).toEqual(['CNAME', 'status.devfive.kr', 'monitor.devfive.kr'])
    expect(container.textContent).toContain('지금 값: 없음 · 12월 20일 15:40')
    expect(
      getByText('보안 인증서(HTTPS) 설정 안내 보기')
        .closest('a')
        ?.getAttribute('href'),
    ).toBe(DOMAIN_DOC)
    await press('값 복사')
    expect(copied).toHaveBeenCalledWith('monitor.devfive.kr')
    expect(getByText('복사했습니다')).toBeTruthy()
  })

  it('has the value selected when the browser does not copy', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    const { container, press } = await open(visibility({ domain: DOMAIN }))
    await press('값 복사')
    expect(container.textContent).toContain('선택된 값을 Ctrl+C로')
  })

  it('08-6-2: says since when it is known to open', async () => {
    const { container, getByText } = await open(
      visibility({ domain: CONNECTED }),
    )
    expect(getByText('연결됨')).toBeTruthy()
    expect(container.textContent).toContain(
      'https://status.devfive.kr 에서 열립니다 · 12월 20일 15:40 확인. 하루에 한 번 다시 확인합니다.',
    )
    expect(container.textContent).not.toContain('지금 다시 확인')
  })

  test.each([
    ['checking', '연결 확인 중'],
    ['needsSetup', '설정이 필요합니다'],
  ] as const)('08-6-7: tells the reason, %s', async (state, badge) => {
    const { container, getByText } = await open(
      visibility({ domain: { ...DOMAIN, reason: 'certificate', state } }),
    )
    expect(getByText(badge)).toBeTruthy()
    expect(getByText('DNS는 맞지만 https로 열리지 않습니다')).toBeTruthy()
    // The DNS is right: nothing to put in there.
    expect(container.querySelector('dl')).toBeNull()
  })

  it('hides what was found while another domain stands in the box', async () => {
    const { container, queryByText, type } = await open(
      visibility({ domain: DOMAIN }),
    )
    type('도메인', 'help.devfive.kr')
    expect([
      queryByText('연결 확인 중'),
      container.querySelector('dl'),
    ]).toEqual([null, null])
    type('도메인', 'https://Status.devfive.kr/')
    expect(queryByText('연결 확인 중')).toBeTruthy()
  })

  test.each([
    ['as saved', 'status.devfive.kr', undefined],
    [
      'another one',
      'help.devfive.kr',
      'https:// 없이 넣어 주세요. 저장하면 고객 DNS에 넣을 값이 나옵니다.',
    ],
    ['none', '', '저장하면 연결을 끊습니다.'],
  ])('says what saving does with %s in the box', async (_, value, helper) => {
    const { box, says, type } = await open(visibility({ domain: DOMAIN }))
    type('도메인', value)
    expect(says('도메인')).toBe(helper)
    expect(box('도메인').value).toBe(value)
  })

  it('08-6-6: without a 외부 접속 주소 nothing can be typed', async () => {
    const { box, container, getByText } = await open(
      visibility({ wanted: null }),
    )
    expect(box('도메인').disabled).toBe(true)
    expect(getByText('외부 접속 주소를 먼저 넣어 주세요')).toBeTruthy()
    expect(
      getByText('외부 접속 주소 넣기').closest('a')?.getAttribute('href'),
    ).toBe('/settings#external-url')
    expect(container.textContent).not.toContain('지금 연결된 도메인은')
  })

  it('08-6-6-2: one that is there can only be taken away', async () => {
    const { box, button, press, says } = await open(
      visibility({ domain: CONNECTED, wanted: null }),
    )
    expect([box('도메인').readOnly, box('도메인').disabled]).toEqual([
      true,
      false,
    ])
    expect(says('도메인')).toStartWith('지금은 지우기만 할 수 있습니다.')
    expect(document.body.textContent).toContain(
      '지금 연결된 도메인은 계속 열립니다.',
    )
    await press('지우기')
    expect(box('도메인').value).toBe('')
    expect(says('도메인')).toBe('저장하면 연결을 끊습니다.')
    expect(document.body.textContent).not.toContain('계속 열립니다.')
    await press('되돌리기')
    expect([box('도메인').value, button('지우기').textContent]).toEqual([
      'status.devfive.kr',
      '지우기',
    ])
    // Taken away: asked first, without an address in brackets.
    await press('지우기')
    await press('저장')
    expect(asked()?.textContent).toContain('원래 주소로는 계속 열립니다.')
  })

  it('[지금 다시 확인]: this browser looks too, once, and the focus stays', async () => {
    const { button, getByText, press } = await open(
      visibility({ domain: DOMAIN }),
    )
    const { promise, resolve } = Promise.withResolvers<unknown>()
    api.post.mockReturnValue(promise)
    button('지금 다시 확인').focus()
    await press('지금 다시 확인')
    await press('확인하는 중…')
    expect(api.post.mock.calls).toEqual([
      [
        '/api/status-pages/{id}/domain/check',
        { body: { proof: 'enc:v1:x' }, params: { id: 1 } },
      ],
    ])
    expect(document.activeElement).toBe(button('확인하는 중…'))
    await act(async () => resolve({ data: visibility({ domain: CONNECTED }) }))
    expect(getByText('연결됨')).toBeTruthy()
  })

  test.each([
    ['the API refuses', () => api.post.mockResolvedValue({ error: {} })],
    ['the server is away', () => api.post.mockRejectedValue(new Error('away'))],
  ])('says when it could not be looked at: %s', async (_, answer) => {
    const { getByRole, press } = await open(visibility({ domain: DOMAIN }))
    answer()
    await press('지금 다시 확인')
    expect(getByRole('alert').textContent).toContain('확인하지 못했습니다.')
  })
})

describe('비공개로 보기', () => {
  it('08-6-10: asks for a password once turned on', async () => {
    const { box, queryByLabelText, says } = await open(visibility())
    expect(queryByLabelText('비밀번호')).toBeNull()
    fireEvent.click(box('비공개로 보기'))
    expect(says('비밀번호')).toBe(
      '8자 이상. 저장한 뒤에는 다시 보이지 않습니다.',
    )
    expect(document.body.textContent).toContain(
      '로그인한 관리자에게는 비밀번호를 묻지 않습니다.',
    )
  })

  test.each([
    ['', '비밀번호를 넣어 주세요'],
    ['일곱글자입니다', '8자 이상 넣어 주세요'],
  ])('08-6-10-2, -3: %p is not enough', async (password, error) => {
    const { box, press, says, type } = await open(visibility())
    fireEvent.click(box('비공개로 보기'))
    type('비밀번호', password)
    await press('저장')
    expect(says('비밀번호')).toBe(error)
    expect(document.activeElement).toBe(box('비밀번호'))
    expect(api.put).not.toHaveBeenCalled()
    type('비밀번호', `${password}!`)
    expect(box('비밀번호').getAttribute('aria-invalid')).toBeNull()
  })

  it('08-6-10: a saved one is kept unless another is typed', async () => {
    const saved = visibility({ hasPassword: true, isPrivate: true })
    const { box, press, type } = await open(saved)
    expect(box('비밀번호').placeholder).toBe('저장됨 · 바꿀 때만 입력')
    api.put.mockResolvedValue({ data: saved })
    await press('저장')
    type('비밀번호', '새 비밀번호 12')
    await press('저장')
    expect(sent().map((body) => body.password)).toEqual([
      null,
      '새 비밀번호 12',
    ])
    expect(box('비밀번호').value).toBe('')
  })

  it('tells that the domain asks admins too', async () => {
    await open(
      visibility({ domain: CONNECTED, hasPassword: true, isPrivate: true }),
    )
    expect(document.body.textContent).toContain(
      '자체 도메인에서는 관리자에게도 묻습니다.',
    )
  })
})

describe('[저장]', () => {
  it('sends the four cards and looks at a new domain at once', async () => {
    const { box, getByText, press, type } = await open(visibility())
    type('도메인', 'https://Status.devfive.kr/')
    fireEvent.click(box('‘Powered by Devup24’ 보이기'))
    api.put.mockResolvedValue({
      data: visibility({
        domain: { ...DOMAIN, checkedAt: null, reason: null, records: null },
        poweredBy: false,
      }),
    })
    api.post.mockResolvedValue({ data: visibility({ domain: CONNECTED }) })
    await press('저장')
    expect(sent()).toEqual([
      {
        domain: 'status.devfive.kr',
        isPrivate: false,
        isPublished: true,
        password: null,
        poweredBy: false,
      },
    ])
    expect(getByText('저장했습니다')).toBeTruthy()
    expect(box('도메인').value).toBe('status.devfive.kr')
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(getByText('연결됨')).toBeTruthy()
  })

  it('stops at what is no domain', async () => {
    const { box, press, says, type } = await open(visibility())
    type('도메인', 'status.devfive.kr/page')
    await press('저장')
    expect(says('도메인')).toBe('도메인만 넣어 주세요. 예: status.devfive.kr')
    expect(document.activeElement).toBe(box('도메인'))
    expect(api.put).not.toHaveBeenCalled()
    type('도메인', 'status.devfive.kr')
    expect(box('도메인').getAttribute('aria-invalid')).toBeNull()
  })

  test.each([
    [
      'under the box',
      {
        code: 'domain_taken',
        message: '‘사내 시스템’ 상태 페이지가 이미 쓰는 도메인입니다.',
      },
      '‘사내 시스템’ 상태 페이지가 이미 쓰는 도메인입니다.',
    ],
    [
      'above the cards',
      { code: 'internal', message: '' },
      '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요. 공개 화면은 이전 내용 그대로입니다.',
    ],
    [
      'above the cards, without an answer',
      undefined,
      '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요. 공개 화면은 이전 내용 그대로입니다.',
    ],
  ])('says why it was not saved %s', async (_, error, said) => {
    Element.prototype.scrollIntoView = mock()
    const { box, press, type } = await open(visibility())
    type('도메인', 'help.devfive.kr')
    api.put.mockResolvedValue({ error })
    await press('저장')
    expect(document.body.textContent).toContain(said)
    expect(box('도메인').value).toBe('help.devfive.kr')
  })

  const both = visibility({
    domain: CONNECTED,
    hasPassword: true,
    isPrivate: true,
  })
  test.each([
    [
      '08-6-9',
      'help.devfive.kr',
      '도메인을 바꿀까요?',
      'help.devfive.kr지금 도메인: status.devfive.kr',
      '바꾸기',
    ],
    [
      '08-6-9-2',
      '',
      '자체 도메인 연결을 끊을까요?',
      '원래 주소(monitor.devfive.kr/status/devfive)로는 계속 열립니다.',
      '연결 끊기',
    ],
  ])(
    '%s: asks about the domain, then about 비공개',
    async (_, to, title, body, go) => {
      const { box, press, type } = await open(both)
      type('도메인', to)
      fireEvent.click(box('비공개로 보기'))
      await press('저장')
      expect(asked()?.querySelector('h2')?.textContent).toBe(title)
      expect(asked()?.textContent).toContain(body)
      // The answer that changes nothing has the focus, and nothing is saved with it.
      expect(document.activeElement?.textContent).toBe('그대로 두기')
      await press('그대로 두기')
      expect(asked()).toBeNull()
      await press('저장')
      await press(go)
      expect(asked()?.querySelector('h2')?.textContent).toBe(
        '누구나 볼 수 있게 바꿀까요?',
      )
      await press('그대로 두기')
      // ✕ is the same answer.
      await press('저장')
      await act(async () => {
        fireEvent.click(
          asked()?.querySelector('[aria-label="닫기"]') as Element,
        )
      })
      expect(api.put).not.toHaveBeenCalled()
      await press('저장')
      await press(go)
      api.put.mockResolvedValue({ data: visibility() })
      await press('공개로 바꾸기')
      expect(sent()).toEqual([
        {
          domain: to || null,
          isPrivate: false,
          isPublished: true,
          password: null,
          poweredBy: true,
        },
      ])
    },
  )

  it.each([
    [
      both,
      '비밀번호와 자체 도메인 설정은 남아 있고, 언제든 다시 게시할 수 있습니다.',
      0,
    ],
    [
      visibility({ activeNoticeCount: 2, hasPassword: true, isPrivate: true }),
      '비밀번호는 남아 있고, 언제든 다시 게시할 수 있습니다.',
      2,
    ],
    [
      visibility({ domain: DOMAIN }),
      '자체 도메인 설정은 남아 있고, 언제든 다시 게시할 수 있습니다.',
      0,
    ],
    [visibility(), '보이지 않습니다. 언제든 다시 게시할 수 있습니다.', 0],
  ])(
    '08-8-3: asks before the page is published no more %#',
    async (saved, kept, notices) => {
      const { box, container, press } = await open(saved)
      expect(container.textContent).not.toContain('미리보기로 볼 수 있습니다')
      fireEvent.click(box('게시'))
      expect(container.textContent).toContain(
        '게시하지 않은 페이지는 ‘내용’ 탭의 미리보기로 볼 수 있습니다.',
      )
      // The mark at the title is of what is saved.
      expect(container.textContent).not.toContain('게시 안 함')
      await press('저장')
      expect(asked()?.querySelector('h2')?.textContent).toBe(
        '게시를 그만둘까요?',
      )
      expect(asked()?.textContent).toContain(kept)
      expect(
        asked()?.textContent?.includes(
          `진행 중인 장애 공지 ${notices}개도 이용자가 볼 수 없게 됩니다.`,
        ),
      ).toBe(notices > 0)
      expect(document.activeElement?.textContent).toBe('그대로 두기')
      await press('그대로 두기')
      expect(api.put).not.toHaveBeenCalled()
      await press('저장')
      api.put.mockResolvedValue({ data: { ...saved, isPublished: false } })
      await press('게시 그만두기')
      expect(sent()[0].isPublished).toBe(false)
      expect(document.body.textContent).toContain('게시를 그만뒀습니다')
    },
  )

  it('asks about the domain, 비공개 and 게시 in this order', async () => {
    const { box, press, type } = await open(both)
    type('도메인', '')
    fireEvent.click(box('비공개로 보기'))
    fireEvent.click(box('게시'))
    await press('저장')
    await press('연결 끊기')
    await press('비공개 끄기')
    // Neither of the two is left once this is saved.
    expect(asked()?.textContent).toContain(
      '보이지 않습니다. 언제든 다시 게시할 수 있습니다.',
    )
    await press('그대로 두기')
    expect(api.put).not.toHaveBeenCalled()
  })

  // Nobody sees it once it is saved, so nothing is said to open.
  test.each([
    ['not published', false],
    ['published until now', true],
  ])('08-8-5 ~ 08-8-5-3: asks of a page %s', async (_, isPublished) => {
    const { box, press, type } = await open({ ...both, isPublished })
    const question = () => [
      asked()?.querySelector('h2')?.textContent,
      asked()?.textContent,
    ]
    if (isPublished) fireEvent.click(box('게시'))
    fireEvent.click(box('비공개로 보기'))
    type('도메인', 'help.devfive.kr')
    await press('저장')
    expect(question()).toEqual([
      '도메인을 바꿀까요?',
      expect.stringContaining(
        '저장하면 지금 도메인의 연결이 끊깁니다. 새 도메인은 DNS를 연결하고 이 페이지를 게시해야 열립니다.그대로 두기바꾸기',
      ),
    ])
    await press('그대로 두기')
    type('도메인', '')
    await press('저장')
    expect(question()).toEqual([
      '자체 도메인 연결을 끊을까요?',
      expect.stringContaining(
        '저장하면 이 도메인의 연결이 끊깁니다. 이 페이지를 게시하면 원래 주소(monitor.devfive.kr/status/devfive)로 열립니다.그대로 두기연결 끊기',
      ),
    ])
    await press('연결 끊기')
    expect(question()).toEqual([
      '비공개를 끌까요?',
      expect.stringContaining(
        '이 페이지를 게시하면 비밀번호 없이 열리고 검색 엔진에도 나올 수 있습니다. 저장한 비밀번호는 지우므로, 다시 비공개로 바꿀 때 새로 넣어야 합니다.그대로 두기비공개 끄기',
      ),
    ])
    expect(api.put).not.toHaveBeenCalled()
  })

  it('asks as ever when it is published with the same [저장]', async () => {
    const { box, press } = await open({ ...both, isPublished: false })
    fireEvent.click(box('게시'))
    fireEvent.click(box('비공개로 보기'))
    await press('저장')
    expect(asked()?.querySelector('h2')?.textContent).toBe(
      '누구나 볼 수 있게 바꿀까요?',
    )
    expect(asked()?.textContent).not.toContain('이 페이지를 게시하면')
  })

  it('does not say that a page not published goes on opening', async () => {
    const lost: PageDomain = {
      ...DOMAIN,
      lostAt: DOMAIN.checkedAt,
      state: 'needsSetup',
    }
    for (const saved of [
      visibility({ domain: CONNECTED, isPublished: false, wanted: null }),
      visibility({ domain: lost, isPublished: false }),
    ]) {
      const { container, unmount } = await open(saved)
      expect(container.textContent).toMatch(
        /외부 접속 주소를 먼저 넣어 주세요|열리지 않는 것을 확인했습니다/,
      )
      expect(container.textContent).not.toContain('계속 열립니다')
      unmount()
    }
  })

  it('publishes without asking (08-8-2)', async () => {
    const off = visibility({ domain: CONNECTED, isPublished: false })
    const { box, container, press } = await open(off)
    expect(container.querySelector('main')?.textContent).toContain(
      '데브파이브 서비스 상태게시 안 함',
    )
    expect(container.textContent).not.toContain('공개 화면 열기')
    expect(container.textContent).toContain(
      '도메인은 연결되어 있습니다 · 12월 20일 15:40 확인. 게시하면 https://status.devfive.kr 에서 열립니다.',
    )
    fireEvent.click(box('게시'))
    api.put.mockResolvedValue({ data: { ...off, isPublished: true } })
    await press('저장')
    expect(sent()[0].isPublished).toBe(true)
    expect(document.body.textContent).toContain('상태 페이지를 게시했습니다')
    expect(container.textContent).toContain(
      'https://status.devfive.kr 에서 열립니다 · ',
    )
  })

  it('does not ask about a domain not connected yet', async () => {
    const { press, type } = await open(visibility({ domain: DOMAIN }))
    api.put.mockResolvedValue({ data: visibility() })
    type('도메인', '')
    await press('저장')
    expect(sent()).toHaveLength(1)
  })
})

describe('[취소]', () => {
  test.each([
    ['nothing changed', false, undefined, true],
    ['left with changes', true, '떠나기', true],
    ['stayed', true, '계속 편집', false],
  ])('%s', async (_, changed, answer, leaves) => {
    const { box, press } = await open(visibility())
    if (changed) fireEvent.click(box('‘Powered by Devup24’ 보이기'))
    await press('취소')
    if (answer) await press(answer)
    expect(push).toHaveBeenCalledTimes(leaves ? 1 : 0)
  })
})

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

const get = mock()
const post = mock()
const put = mock()
const replace = mock()
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: mock(), get, post, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect,
  usePathname: () => '/monitors/new',
  useRouter: () => ({
    push: () => undefined,
    refresh: () => undefined,
    replace,
  }),
}))

const { monitorAction } = await import('@/actions/monitor-form')
const { default: NewMonitorPage } =
  await import('@/app/(admin)/monitors/new/page')
const { focusFirstError } =
  await import('@/components/monitor-form/ErrorSummary')
const { MonitorForm } = await import('@/components/monitor-form/MonitorForm')
const { blankValues } = await import('@/lib/monitor-form')
const { SelectField } = await import('@/components/common/SelectField')
const { TextAreaField } = await import('@/components/common/TextAreaField')
const { default: EditMonitorPage } =
  await import('@/app/(admin)/monitors/[id]/edit/page')
const { resultNote } = await import('@/components/monitor-form/result-note')
const { TestResultBox } =
  await import('@/components/monitor-form/TestResultBox')

const NOW = new Date('2026-12-21T05:05:41Z')

function serve(data: Record<string, unknown>) {
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}

const form = (fields: [string, string][]) => {
  const data = new FormData()
  for (const [k, v] of fields) data.append(k, v)
  return data
}

const filled: [string, string][] = [
  ['kind', 'http'],
  ['customerId', '1'],
  ['name', '블로그'],
  ['target', 'https://devfive.kr'],
  ['intervalSeconds', '60'],
  ['timeoutSeconds', '30'],
  ['failureThreshold', '3'],
  ['recoveryThreshold', '2'],
]

const initial = {
  errors: {},
  message: null,
  peek: null,
  test: null,
  values: blankValues('http', []),
  version: 0,
}

beforeAll(() => setSystemTime(NOW))
afterAll(() => setSystemTime())
beforeEach(() => {
  get.mockReset()
  post.mockReset()
  put.mockReset()
  redirect.mockClear()
})

describe('monitorAction (SCR-05)', () => {
  it('keeps every value and says what to fix (05-6)', async () => {
    const state = await monitorAction(
      {
        ...initial,
        test: {
          at: '',
          lead: null,
          ok: true,
          text: '성공',
        },
      },
      form([
        ['kind', 'http'],
        ['name', ''],
        ['target', 'devfive.kr'],
        ['intervalSeconds', '60'],
        ['timeoutSeconds', '90'],
      ]),
    )
    expect(Object.keys(state.errors)).toEqual([
      'name',
      'target',
      'timeoutSeconds',
    ])
    expect(state.values.target).toBe('devfive.kr')
    expect(state.version).toBe(1)
    expect(state.test).not.toBeNull()
    expect(post).not.toHaveBeenCalled()
    const tried = await monitorAction(
      {
        ...initial,
        test: {
          at: '',
          lead: null,
          ok: true,
          text: '성공',
        },
      },
      form([...filled.slice(0, 2), ['intent', 'test']]),
    )
    expect(tried.test).toBeNull()
  })

  it('tries once with what is typed (지금 시험)', async () => {
    post.mockResolvedValueOnce({
      data: {
        certExpiresAt: '2027-05-22T05:05:41Z',
        latencyMs: 127,
        ok: true,
        statusCode: 200,
        testedAt: '2026-12-21T05:05:41Z',
      },
    })
    const ok = await monitorAction(
      initial,
      form([...filled, ['intent', 'test']]),
    )
    expect(post.mock.calls[0][0]).toBe('/api/monitors/test')
    expect(ok.test).toEqual({
      at: '2026-12-21T05:05:41Z',
      lead: null,
      ok: true,
      text: '성공 · 응답 코드 200 · 127ms · 인증서 만료 152일 남음',
    })
    post.mockResolvedValueOnce({
      data: { latencyMs: 0, ok: true, testedAt: '2026-12-21T05:05:41Z' },
    })
    expect(
      (await monitorAction(initial, form([...filled, ['intent', 'test']]))).test
        ?.text,
    ).toBe('성공 · 1ms 미만')
    post.mockResolvedValueOnce({
      data: { ok: true, testedAt: '2026-12-21T05:05:41Z' },
    })
    expect(
      (await monitorAction(initial, form([...filled, ['intent', 'test']]))).test
        ?.text,
    ).toBe('성공')
    post.mockResolvedValueOnce({
      data: {
        ok: false,
        summary: '연결 거부',
        testedAt: '2026-12-21T05:05:41Z',
      },
    })
    expect(
      (await monitorAction(initial, form([...filled, ['intent', 'test']]))).test
        ?.text,
    ).toBe('실패 · 연결 거부')
    post.mockResolvedValueOnce({
      data: { ok: false, testedAt: '2026-12-21T05:05:41Z' },
    })
    expect(
      (await monitorAction(initial, form([...filled, ['intent', 'test']]))).test
        ?.text,
    ).toBe('실패 · 접속 실패')
    post.mockResolvedValueOnce({
      error: { message: '배치 작업은 시험할 수 없습니다' },
    })
    const refused = await monitorAction(
      initial,
      form([...filled, ['intent', 'test']]),
    )
    expect(refused.message).toBe('배치 작업은 시험할 수 없습니다')
    expect(refused.test).toBeNull()
  })

  it('creates, then opens 감시 상세 with the 04-4 toast', async () => {
    post.mockResolvedValueOnce({ data: { id: 27 } })
    const made = await monitorAction(initial, form(filled))
    expect(made.to).toBe('/monitors/27?created=1')
    // Drawn until the page opens: nothing typed goes away.
    expect(made.values.name).toBe('블로그')
    expect(post.mock.calls[0][0]).toBe('/api/monitors')
    expect(post.mock.calls[0][1].body).toMatchObject({
      customerId: 1,
      kind: 'http',
      name: '블로그',
    })
  })

  it('updates when editing (05-7)', async () => {
    put.mockResolvedValueOnce({ data: { id: 7 } })
    const saved = await monitorAction(initial, form([...filled, ['id', '7']]))
    expect(saved.to).toBe('/monitors/7?saved=1')
    expect(put.mock.calls[0][0]).toBe('/api/monitors/{id}')
    expect(put.mock.calls[0][1].params).toEqual({ id: 7 })
  })

  it('puts an API refusal under its field, or above the form', async () => {
    post.mockResolvedValueOnce({
      error: { errors: [{ message: '주소가 너무 깁니다', path: 'target' }] },
    })
    const placed = await monitorAction(initial, form(filled))
    expect(placed.errors).toEqual({ target: '주소가 너무 깁니다' })
    expect(placed.message).toBeNull()
    post.mockResolvedValueOnce({
      error: {
        errors: [{ message: '고객사를 찾을 수 없습니다', path: 'customerId' }],
      },
    })
    expect((await monitorAction(initial, form(filled))).message).toBe(
      '고객사를 찾을 수 없습니다',
    )
    post.mockResolvedValueOnce({})
    expect((await monitorAction(initial, form(filled))).message).toBe(
      '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  })
})

describe('/monitors/new', () => {
  const api = {
    '/api/auth/me': { username: 'admin' },
    '/api/channels': [
      { id: 1, isDefault: true, name: 'Slack #장애알림' },
      { id: 2, isDefault: false, name: '운영팀 메일' },
    ],
    '/api/customers': [{ id: 3 }],
    '/api/monitors': [{ tags: ['운영', '웹'] }, { tags: ['배치'] }],
    '/api/settings': { timezone: 'Asia/Seoul' },
  }

  const two = [
    { id: 3, monitorCount: 2, name: '기본' },
    { id: 5, monitorCount: 0, name: '가나다 복지관' },
  ]

  it('asks what to watch first (SCR-05)', async () => {
    serve(api)
    const { container } = render(
      await NewMonitorPage({ searchParams: Promise.resolve({}) }),
    )
    expect(container.querySelector('legend')?.textContent).toBe(
      '무엇을 감시할까요?',
    )
    const radios = [
      ...container.querySelectorAll('input[name=kind]'),
    ] as HTMLInputElement[]
    expect(radios.map((r) => r.value)).toEqual([
      'http',
      'json',
      'port',
      'ping',
      'dns',
      'heartbeat',
    ])
    expect(radios.find((r) => r.checked)?.value).toBe('http')
    const back = render(
      await NewMonitorPage({
        searchParams: Promise.resolve({ change: 'dns' }),
      }),
    ).container
    expect(
      (
        [...back.querySelectorAll('input[name=kind]')] as HTMLInputElement[]
      ).find((r) => r.checked)?.value,
    ).toBe('dns')
    // The server can send Ping (or did not say): Ping stays open.
    expect(radios.find((r) => r.value === 'ping')?.disabled).toBe(false)
  })

  it('greys Ping out where this server cannot send it (명세 11:13604)', async () => {
    serve({ ...api, '/api/system/capabilities': { ping: false } })
    const page = async (query: Record<string, string>) =>
      render(await NewMonitorPage({ searchParams: Promise.resolve(query) }))
        .container
    const picker = await page({})
    const ping = picker.querySelector('input[value="ping"]') as HTMLInputElement
    expect(ping.disabled).toBe(true)
    const card = ping.closest('label') as HTMLElement
    expect(card.textContent).toBe('Ping이 서버에서는 쓸 수 없음 ·설정 방법')
    const help = card.querySelector('a') as HTMLAnchorElement
    expect(help.getAttribute('href')).toBe(
      'https://github.com/dev-five-git/devup-24#ping-권한',
    )
    expect(help.getAttribute('target')).toBe('_blank')
    // Asked for by address, or coming back to change from it: the picker, on 웹.
    const asked: Record<string, string>[] = [
      { kind: 'ping' },
      { change: 'ping' },
    ]
    for (const query of asked) {
      const back = await page(query)
      expect(back.querySelector('legend')?.textContent).toBe(
        '무엇을 감시할까요?',
      )
      expect(
        (back.querySelector('input[name=kind]:checked') as HTMLInputElement)
          .value,
      ).toBe('http')
    }
    // Other kinds open as usual.
    expect((await page({ kind: 'port' })).querySelector('legend')).toBeNull()
  })

  it('shows the form of the kind with the default channels checked (05-2)', async () => {
    serve(api)
    const { container } = render(
      await NewMonitorPage({ searchParams: Promise.resolve({ kind: 'http' }) }),
    )
    expect(container.textContent).toContain('종류: 웹바꾸기')
    expect(
      container.querySelector('a[href="/monitors/new?change=http"]'),
    ).not.toBeNull()
    const checked = [
      ...container.querySelectorAll('input[name=channelIds]'),
    ].map((c) => (c as HTMLInputElement).checked)
    expect(checked).toEqual([true, false])
    expect(container.textContent).toContain('Slack #장애알림 (기본)')
    expect(
      (container.querySelector('input[name=customerId]') as HTMLInputElement)
        .value,
    ).toBe('3')
    expect(
      [...container.querySelectorAll('datalist option')].map(
        (o) => o.textContent,
      ),
    ).toEqual(['배치', '운영', '웹'])
  })

  it.each([
    ['no customer', {}, '/monitors/new'],
    ['one that is gone', { customer: '9' }, '/monitors/new'],
    [
      'no customer but a kind',
      { customer: '9', kind: 'dns' },
      '/monitors/new?kind=dns',
    ],
  ])('asks whose it is in 전체 보기: %s', async (_, query, href) => {
    serve({ ...api, '/api/customers': two })
    const { container } = render(
      await NewMonitorPage({ searchParams: Promise.resolve(query) }),
    )
    const five = container.querySelector('input[value="5"]') as HTMLElement
    expect(container.textContent).toContain('어느 고객에 추가할까요?')
    expect(container.querySelector('input[name=name]')).toBeNull()
    fireEvent.click(five)
    fireEvent.submit(five.closest('form') as HTMLFormElement)
    expect(replace).toHaveBeenCalledWith(
      `${href}${href.includes('?') ? '&' : '?'}customer=5`,
    )
  })

  it('names the customer picked in 전체 보기 and shows only its own (05-C1, 05-C2)', async () => {
    serve({ ...api, '/api/customers': two })
    const open = async (query: Record<string, string>) =>
      render(await NewMonitorPage({ searchParams: Promise.resolve(query) }))
        .container
    const named = '가나다 복지관알림 채널과 태그는 이 고객 것만 나옵니다.'
    const kinds = await open({ customer: '5' })
    expect(kinds.textContent).toContain(named)
    // [다음] takes the customer on to the form's address.
    expect(
      kinds.querySelector<HTMLInputElement>('input[name=customer]')?.value,
    ).toBe('5')
    const form = await open({ customer: '5', kind: 'http' })
    expect(form.textContent).toContain(named)
    expect(
      form.querySelector<HTMLInputElement>('input[name=customerId]')?.value,
    ).toBe('5')
    expect(
      form.querySelector('a[href="/monitors/new?change=http&customer=5"]'),
    ).not.toBeNull()
    const asked = new Map(get.mock.calls.map(([path, o]) => [path, o?.query]))
    expect({
      channels: asked.get('/api/channels'),
      tags: asked.get('/api/monitors'),
    }).toEqual({ channels: { customerId: 5 }, tags: { customerId: 5 } })
  })

  // 복제 (FR-018, 49:48414): the form filled in, for the original's customer.
  const copied = {
    certExpiryAlertDays: [30],
    channelIds: [2],
    customerId: 5,
    failureThreshold: 3,
    id: 7,
    intervalSeconds: 60,
    keywordCaseSensitive: false,
    kind: 'http',
    name: '결제 API',
    recoveryThreshold: 2,
    requestHeaders: {},
    tags: ['운영'],
    target: 'https://pay.example.com',
    timeoutSeconds: 30,
  }
  const NOT_COPIED = '복사되지 않습니다. 다시 넣어 주세요.'
  it.each([
    ['no 인증', { requestHeaders: {} }, undefined, null],
    [
      'a token',
      { requestHeaders: { Authorization: 'Bearer ••••••••' } },
      'authToken',
      `원래 감시의 토큰은 ${NOT_COPIED}`,
    ],
    [
      'a password',
      {
        authUser: 'admin',
        requestHeaders: { Authorization: 'Basic ••••••••' },
      },
      'authPassword',
      `원래 감시의 비밀번호는 ${NOT_COPIED}`,
    ],
  ])('copies a monitor with %s', async (_, auth, field, said) => {
    serve({
      ...api,
      '/api/customers': two,
      '/api/monitors/{id}': { ...copied, ...auth },
    })
    const { container } = render(
      await NewMonitorPage({
        searchParams: Promise.resolve({ copy: '7' }),
      }),
    )
    const box = (name: string) =>
      container.querySelector(`[name="${name}"]`) as HTMLInputElement
    expect(box('name').value).toBe('결제 API (복사본)')
    expect(box('target').value).toBe('https://pay.example.com')
    expect(box('customerId').value).toBe(String(copied.customerId))
    // Not asked for whom; whose it is stands on top.
    expect(container.textContent).toContain('가나다 복지관알림 채널과 태그는')
    expect(container.querySelector('input[name=id]')).toBeNull()
    // The dots of the original's do not go into the form as if they were a token.
    expect(container.innerHTML).not.toContain('••••••••')
    // Folded unless there is a secret to type again.
    expect(container.querySelector('details')?.open).toBe(Boolean(field))
    if (field) {
      expect(box(field).value).toBe('')
      expect(container.querySelector('details')?.textContent).toContain(
        said ?? '',
      )
    }
  })

  it.each([
    [
      '복제',
      () => NewMonitorPage({ searchParams: Promise.resolve({ copy: '7' }) }),
      { requestHeaders: { 'X-Api-Key': '••••••••' } },
      'X-Api-Key: ',
      true,
      '원래 감시의 비밀값은 복사되지 않습니다. 값을 다시 넣어 주세요.',
    ],
    [
      '수정',
      () => EditMonitorPage({ params: Promise.resolve({ id: '7' }) }),
      { requestHeaders: { 'X-Api-Key': '••••••••' } },
      'X-Api-Key: ••••••••',
      false,
      '점으로 보이는 값은 저장되어 있습니다. 바꿀 때만 새로 넣어 주세요.',
    ],
    [
      '수정, value lost',
      () => EditMonitorPage({ params: Promise.resolve({ id: '7' }) }),
      {
        lost: { auth: null, headers: ['X-Api-Key'] },
        requestHeaders: { 'X-Api-Key': '' },
      },
      'X-Api-Key: ',
      true,
      'X-Api-Key 값을 읽지 못했습니다. 다시 넣어 주세요.',
    ],
  ])(
    'says what became of a secret header: %s',
    async (_, open, m, line, unfolded, said) => {
      serve({
        ...api,
        '/api/customers': two,
        '/api/monitors/{id}': { ...copied, ...m },
      })
      const { container } = render(await open())
      const box = container.querySelector('textarea[name=requestHeaders]')
      expect((box as HTMLTextAreaElement).value).toBe(line)
      expect(container.querySelector('details')?.open).toBe(unfolded)
      expect(container.querySelector('details')?.textContent).toContain(said)
    },
  )

  it.each([
    ['secret', 'authToken'],
    [undefined, undefined],
  ])(
    'focus=%s puts the focus on the first box to fill again',
    async (focus, name) => {
      serve({
        ...api,
        '/api/customers': two,
        '/api/monitors/{id}': {
          ...copied,
          lost: { auth: 'bearer', headers: [] },
          requestHeaders: { Authorization: '' },
        },
      })
      const { container } = render(
        await EditMonitorPage({
          params: Promise.resolve({ id: '7' }),
          searchParams: Promise.resolve({ focus }),
        }),
      )
      expect(document.activeElement?.getAttribute('name') ?? undefined).toBe(
        name,
      )
      // Nothing was refused yet: no 고칠 곳 above the form.
      expect(container.textContent).not.toContain('고칠 곳이')
    },
  )

  it.each([
    [
      'after the first name without a value',
      { Accept: 'text/plain', 'X-Api-Key': '', 'X-Site': '' },
      ['X-Api-Key', 'X-Site'],
      'Accept: text/plain\nX-Api-Key: '.length,
    ],
    ['where the browser puts it, none blank', { Accept: 'a' }, ['Accept'], 0],
  ])(
    'the caret in 요청 머리글 waits %s',
    async (_, requestHeaders, headers, at) => {
      serve({
        ...api,
        '/api/customers': two,
        '/api/monitors/{id}': {
          ...copied,
          lost: { auth: null, headers },
          requestHeaders,
        },
      })
      const { container } = render(
        await EditMonitorPage({
          params: Promise.resolve({ id: '7' }),
          searchParams: Promise.resolve({}),
        }),
      )
      const box = container.querySelector(
        'textarea[name=requestHeaders]',
      ) as HTMLTextAreaElement
      box.setSelectionRange(0, 0)
      focusFirstError()
      expect(document.activeElement).toBe(box)
      expect([box.selectionStart, box.selectionEnd]).toEqual([at, at])
    },
  )

  it('opens the empty form when the one to copy is gone', async () => {
    serve(api)
    const { container } = render(
      await NewMonitorPage({
        searchParams: Promise.resolve({ copy: '7', kind: 'http' }),
      }),
    )
    expect(
      (container.querySelector('[name=name]') as HTMLInputElement).value,
    ).toBe('')
  })

  it('falls back when the API has nothing but the customer', async () => {
    serve({ '/api/customers': [{ id: 1 }] })
    const { container } = render(
      await NewMonitorPage({ searchParams: Promise.resolve({ kind: 'ping' }) }),
    )
    expect(container.textContent).toContain('아직 알림 채널이 없습니다.')
    expect(container.textContent).not.toContain(
      '기본 채널이 미리 골라져 있습니다.',
    )
    expect(
      (container.querySelector('input[name=customerId]') as HTMLInputElement)
        .value,
    ).toBe('1')
    // Ping asks for 서버 주소 in its own card (05-5-3), and has no 고급 설정.
    expect(container.querySelector('input[name=target]')).not.toBeNull()
    expect(container.textContent).toContain('보낼 횟수')
    expect(container.textContent).not.toContain('고급 설정')
  })
})

describe('MonitorForm', () => {
  const props = {
    cancelHref: '/',
    channels: [],
    customerId: 1,
    tagSuggestions: ['운영'],
    timezone: 'Asia/Seoul',
  }

  it('tries with what is typed, keeping it (지금 시험)', async () => {
    post.mockResolvedValue({
      data: {
        latencyMs: 236,
        ok: true,
        statusCode: 200,
        testedAt: '2026-12-21T05:05:41Z',
      },
    })
    const { container } = render(<MonitorForm initial={initial} {...props} />)
    const field = (name: string) =>
      container.querySelector(`[name=${name}]`) as HTMLInputElement
    fireEvent.change(field('name'), { target: { value: '블로그' } })
    fireEvent.change(field('target'), {
      target: { value: 'https://devfive.kr' },
    })
    const test = [...container.querySelectorAll('button[type=submit]')].find(
      (b) => (b as HTMLButtonElement).value === 'test',
    ) as HTMLButtonElement
    await act(async () => {
      fireEvent.click(test)
    })
    expect(post.mock.calls[0][0]).toBe('/api/monitors/test')
    expect(container.querySelector('output')?.textContent).toBe(
      '시험 결과 · 성공 · 응답 코드 200 · 236ms14:05:41에 시험했습니다. 아직 저장되지 않았습니다.',
    )
    expect(field('name').value).toBe('블로그')
  })

  it('lists what to fix and moves to the first field (05-6)', async () => {
    const { container } = render(<MonitorForm initial={initial} {...props} />)
    const save = [...container.querySelectorAll('button[type=submit]')].find(
      (b) => (b as HTMLButtonElement).value === 'save',
    ) as HTMLButtonElement
    await act(async () => {
      fireEvent.click(save)
    })
    expect(container.querySelector('[role=alert]')?.textContent).toContain(
      '고칠 곳이 2개 있습니다',
    )
    fireEvent.click(
      [...container.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('첫 번째 칸으로 이동'),
      ) as HTMLElement,
    )
    expect(document.activeElement).toBe(container.querySelector('[name=name]'))
    // Typing in a field takes its error away.
    fireEvent.input(container.querySelector('[name=name]') as HTMLElement, {
      target: { value: '블' },
    })
    expect(container.textContent).not.toContain('이름을 넣어 주세요')
  })

  it('takes the error off a select or text area once it changes', () => {
    const { container } = render(
      <MonitorForm
        initial={{
          ...initial,
          errors: { requestHeaders: '틀림', timeoutSeconds: '짧게' },
        }}
        {...props}
      />,
    )
    // Events from something other than a field change nothing.
    fireEvent.input(container.querySelector('details') as HTMLElement)
    expect(container.textContent).toContain('짧게')
    fireEvent.input(
      container.querySelector('[name=timeoutSeconds]') as HTMLElement,
    )
    expect(container.textContent).not.toContain('짧게')
    fireEvent.input(
      container.querySelector('[name=requestHeaders]') as HTMLElement,
    )
    expect(container.textContent).not.toContain('틀림')
  })

  it('shows a refusal above the form', () => {
    const { container } = render(
      <MonitorForm
        id={7}
        initial={{ ...initial, message: '저장하지 못했습니다' }}
        {...props}
      />,
    )
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      '저장하지 못했습니다',
    )
    expect(
      (container.querySelector('input[name=id]') as HTMLInputElement).value,
    ).toBe('7')
  })

  it('adds and removes tags', () => {
    const { container } = render(<MonitorForm initial={initial} {...props} />)
    const input = container.querySelector('input[list]') as HTMLInputElement
    const tags = () =>
      [...container.querySelectorAll('input[name=tags]')].map(
        (t) => (t as HTMLInputElement).value,
      )
    fireEvent.change(input, { target: { value: '운영' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.change(input, { target: { value: '웹' } })
    fireEvent.keyDown(input, { key: ',' })
    fireEvent.change(input, { target: { value: '운영' } })
    fireEvent.blur(input)
    expect(tags()).toEqual(['운영', '웹'])
    fireEvent.click(
      container.querySelector(
        'button[aria-label="운영 태그 빼기"]',
      ) as HTMLElement,
    )
    expect(tags()).toEqual(['웹'])
    fireEvent.keyDown(input, { key: 'Backspace' })
    expect(tags()).toEqual([])
    fireEvent.keyDown(input, { key: 'Backspace' })
    fireEvent.keyDown(input, { key: 'a' })
    expect(tags()).toEqual([])
  })

  it('turns on 응답 글자 확인 (05-2-2)', () => {
    const { container } = render(<MonitorForm initial={initial} {...props} />)
    expect(container.querySelector('[name=keyword]')).toBeNull()
    const toggle = [...container.querySelectorAll('label')]
      .find((l) => l.textContent?.includes('응답 글자 확인'))
      ?.querySelector('input') as HTMLInputElement
    fireEvent.click(toggle)
    expect(container.querySelector('[name=keyword]')).not.toBeNull()
    expect(
      [...container.querySelectorAll('input[name=keywordRule]')].map(
        (r) => (r as HTMLInputElement).checked,
      ),
    ).toEqual([true, false])
  })

  it('opens 고급 설정 and follows the method and 인증', () => {
    const { container } = render(
      <MonitorForm
        initial={{ ...initial, errors: { requestHeaders: '틀림' } }}
        {...props}
      />,
    )
    const details = container.querySelector('details') as HTMLDetailsElement
    expect(details.open).toBe(true)
    expect(container.textContent).toContain('접기')
    details.open = false
    fireEvent(details, new Event('toggle'))
    expect(container.textContent).toContain('펼치기')
    const body = container.querySelector(
      '[name=requestBody]',
    ) as HTMLTextAreaElement
    expect(body.disabled).toBe(true)
    fireEvent.change(
      container.querySelector('[name=httpMethod]') as HTMLSelectElement,
      {
        target: { value: 'post' },
      },
    )
    expect(body.disabled).toBe(false)
    const auth = container.querySelector('[name=authKind]') as HTMLSelectElement
    fireEvent.change(auth, { target: { value: 'bearer' } })
    expect(container.querySelector('[name=authToken]')).not.toBeNull()
    fireEvent.change(auth, { target: { value: 'basic' } })
    expect(container.querySelector('[name=authUser]')).not.toBeNull()
    expect(container.querySelector('[name=authPassword]')).not.toBeNull()
  })
})

describe('form parts', () => {
  it('draws a failed test red', () => {
    const { container } = render(
      <TestResultBox
        test={{
          at: '',
          lead: null,
          ok: false,
          text: '실패 · 연결 거부',
        }}
        time="14:05:41"
      />,
    )
    expect(container.textContent).toContain('시험 결과 · 실패 · 연결 거부')
  })

  it('labels selects and text areas with their line', () => {
    const select = render(
      <SelectField
        error="골라 주세요"
        label="확인 주기"
        options={[{ label: '60초', value: '60' }]}
      />,
    ).container
    expect(select.querySelector('select')?.getAttribute('aria-invalid')).toBe(
      'true',
    )
    expect(select.textContent).toContain('골라 주세요')
    expect(
      render(<SelectField label="방식" options={[]} />).container.querySelector(
        '[id$=-message]',
      ),
    ).toBeNull()
    const area = render(<TextAreaField helper="2000자까지" label="설명" />)
    expect(area.container.textContent).toContain('2000자까지')
    // The error takes the helper's place, and the field says it is wrong (56:57304).
    area.rerender(
      <TextAreaField error="틀림" helper="2000자까지" label="설명" />,
    )
    const field = area.container.querySelector('textarea')
    expect(field?.getAttribute('aria-invalid')).toBe('true')
    const said = field?.getAttribute('aria-describedby') as string
    expect(document.getElementById(said)?.textContent).toBe('틀림')
    expect(area.container.textContent).not.toContain('2000자까지')
  })
})

describe('지금 시험 by kind (05-3 ~ 05-5-3)', () => {
  const base: [string, string][] = [
    ['customerId', '1'],
    ['name', '대상'],
    ['intervalSeconds', '60'],
    ['timeoutSeconds', '30'],
    ['failureThreshold', '3'],
    ['recoveryThreshold', '2'],
    ['intent', 'test'],
  ]
  const at = '2026-12-21T05:05:41Z'
  async function tryKind(fields: [string, string][], data: object) {
    post.mockResolvedValueOnce({ data: { testedAt: at, ...data } })
    return (await monitorAction(initial, form([...base, ...fields]))).test
  }

  it('DNS: the first answer, how many came, and 조회', async () => {
    const dns: [string, string][] = [
      ['kind', 'dns'],
      ['target', 'devfive.kr'],
      ['dnsResolver', '1.1.1.1'],
    ]
    expect(
      await tryKind(dns, {
        latencyMs: 35,
        observed: ['211.45.12.30'],
        ok: true,
      }),
    ).toEqual({
      at,
      lead: 'A 레코드 1개를 받았습니다.',
      ok: true,
      text: '성공 · 211.45.12.30 · 35ms',
    })
    const mx = await tryKind([...dns, ['dnsRecordType', 'mx']], {
      latencyMs: 12,
      observed: ['10 a.mx.', '20 b.mx.', '30 c.mx.'],
      ok: true,
    })
    expect(mx?.text).toBe('성공 · 10 a.mx. 외 2개 · 12ms')
    expect(mx?.lead).toBe('MX 레코드 3개를 받았습니다.')
    expect((await tryKind(dns, { ok: true }))?.text).toBe('성공')
  })

  it('포트: 연결됨 and where it connected, without a time line', async () => {
    expect(
      await tryKind(
        [
          ['kind', 'port'],
          ['target', 'mail.devfive.kr'],
          ['port', '587'],
        ],
        { latencyMs: 21, ok: true },
      ),
    ).toEqual({
      at,
      lead: 'mail.devfive.kr:587에 연결했습니다. 데이터는 보내지 않습니다.',
      ok: true,
      text: '성공 · 연결됨 · 21ms',
    })
  })

  it('Ping: 응답 n/m, also when nothing answered', async () => {
    const ping: [string, string][] = [
      ['kind', 'ping'],
      ['target', '10.0.0.12'],
      ['pingCount', '3'],
    ]
    expect(
      await tryKind(ping, { latencyMs: 2, ok: true, replies: 1, sent: 1 }),
    ).toMatchObject({
      lead: '10.0.0.12 서버가 응답했습니다.',
      text: '성공 · 응답 1/1 · 2ms',
    })
    expect(
      (
        await tryKind(ping, {
          ok: false,
          replies: 0,
          sent: 3,
          summary: '응답 없음',
        })
      )?.text,
    ).toBe('실패 · 응답 없음 · 응답 0/3')
    expect(
      (await tryKind(ping, { ok: false, sent: 2, summary: '응답 없음' }))?.text,
    ).toBe('실패 · 응답 없음 · 응답 0/2')
    expect(await tryKind(ping, { ok: false })).toMatchObject({
      lead: null,
      text: '실패 · 접속 실패',
    })
  })

  it('JSON: the value found, said by 비교 방법', async () => {
    const json: [string, string][] = [
      ['kind', 'json'],
      ['target', 'https://api.golden5.kr/health'],
      ['jsonPath', 'status.indicator'],
      ['jsonExpected', 'none'],
    ]
    expect(
      await tryKind(json, {
        latencyMs: 141,
        observed: ['none'],
        ok: true,
        statusCode: 200,
      }),
    ).toEqual({
      at,
      lead: '꺼낸 값이 기대값과 같습니다 (none).',
      ok: true,
      text: '성공 · 응답 코드 200 · 141ms',
    })
    const leads = {
      contains: '꺼낸 값에 기대값이 들어 있습니다 (none).',
      ne: '꺼낸 값이 기대값과 다릅니다 (none).',
    }
    for (const [op, lead] of Object.entries(leads))
      expect(
        (
          await tryKind([...json, ['jsonOperator', op]], {
            observed: ['none'],
            ok: true,
          })
        )?.lead,
      ).toBe(lead)
    const numbers: [string, string][] = [
      ...json.slice(0, 3),
      ['jsonExpected', '3'],
    ]
    expect(
      (
        await tryKind([...numbers, ['jsonOperator', 'gt']], {
          observed: ['5'],
          ok: true,
        })
      )?.lead,
    ).toBe('꺼낸 값이 기대값보다 큽니다 (5).')
    expect(
      (await tryKind([...numbers, ['jsonOperator', 'lt']], { ok: true }))?.lead,
    ).toBe('꺼낸 값이 기대값보다 작습니다 ().')
    expect(
      (
        await tryKind([...json, ['jsonOperator', 'between']], {
          observed: ['x'],
          ok: true,
        })
      )?.lead,
    ).toBe('꺼낸 값이 기대값과 같습니다 (x).')
  })

  it('웹 with 응답 글자 확인: what was found joins the headline (05-2-2)', async () => {
    expect(
      (
        await tryKind(
          [
            ['kind', 'http'],
            ['target', 'https://studio.braillify.kr/login'],
            ['keyword', '로그인'],
          ],
          {
            latencyMs: 310,
            message: '‘로그인’ 글자를 찾았습니다',
            ok: true,
            statusCode: 200,
          },
        )
      )?.text,
    ).toBe('성공 · 응답 코드 200 · 310ms · ‘로그인’ 글자를 찾았습니다')
  })
})

describe('응답 보기 (05-3)', () => {
  const json: [string, string][] = [
    ['kind', 'json'],
    ['customerId', '1'],
    ['target', 'https://api.golden5.kr/health'],
    ['intervalSeconds', '60'],
    ['timeoutSeconds', '30'],
    ['intent', 'peek'],
  ]

  it('needs only the address, and keeps the last 시험 결과', async () => {
    const tested = {
      ...initial,
      test: {
        at: '',
        lead: null,
        ok: true,
        text: '성공',
      },
    }
    post.mockResolvedValueOnce({
      data: { body: '{"status":"up"}', ok: true, testedAt: '' },
    })
    const shown = await monitorAction(tested, form(json))
    // No name yet: the address stands in for the API.
    expect(post.mock.calls.at(-1)?.[1].body.name).toBe(
      'https://api.golden5.kr/health',
    )
    expect(shown.errors).toEqual({})
    expect(shown.peek).toEqual({ body: '{"status":"up"}', failure: null })
    expect(shown.test).toBe(tested.test)
    // No answer: why, in the words of 실패 이유.
    post.mockResolvedValueOnce({
      data: { ok: false, summary: '연결 거부', testedAt: '' },
    })
    expect((await monitorAction(initial, form(json))).peek).toEqual({
      body: null,
      failure: '연결 거부',
    })
    post.mockResolvedValueOnce({ data: { ok: false, testedAt: '' } })
    expect((await monitorAction(initial, form(json))).peek?.failure).toBe(
      '응답을 받지 못했습니다',
    )
    const before = { body: '{}', failure: null }
    const noAddress = await monitorAction(
      { ...initial, peek: before },
      form(json.filter(([k]) => k !== 'target')),
    )
    expect(Object.keys(noAddress.errors)).toEqual(['target'])
    expect(noAddress.peek).toBe(before)
    // A header that would not be sent as typed is asked for first.
    const asked = post.mock.calls.length
    const badHeader = await monitorAction(
      initial,
      form([...json, ['requestHeaders', 'X-Site-Id 1024']]),
    )
    expect(Object.keys(badHeader.errors)).toEqual(['requestHeaders'])
    expect(post.mock.calls).toHaveLength(asked)
  })

  const values = {
    ...blankValues('json', []),
    jsonPath: 'status',
    target: 'https://a.kr',
  }
  const props = {
    cancelHref: '/',
    channels: [],
    customerId: 1,
    tagSuggestions: [],
    timezone: 'Asia/Seoul',
  }
  const show = (
    peek: { body: string | null; failure: string | null },
    v = values,
  ) =>
    render(<MonitorForm initial={{ ...initial, peek, values: v }} {...props} />)
      .container

  it('lays the answer out with 꺼낸 값 on top, following 값 위치 as it is typed', () => {
    const container = show({
      body: '{"status":"none","items":[{"name":"a"}]}',
      failure: null,
    })
    const box = () =>
      container.querySelector('section[aria-label="받은 응답"]') as HTMLElement
    expect(box().querySelector('pre')?.textContent).toBe(
      '{\n  "status": "none",\n  "items": [\n    {\n      "name": "a"\n    }\n  ]\n}',
    )
    expect(box().querySelector('output')?.textContent).toBe('꺼낸 값: none')
    const path = container.querySelector(
      'input[name="jsonPath"]',
    ) as HTMLInputElement
    fireEvent.input(path, { target: { value: 'items[0]' } })
    expect(box().querySelector('output')?.textContent).toBe(
      '꺼낸 값: {"name":"a"}',
    )
    fireEvent.input(path, { target: { value: 'nope' } })
    expect(box().querySelector('output')?.textContent).toBe(
      '이 위치에 값이 없습니다',
    )
    fireEvent.input(path, { target: { value: '' } })
    expect(box().querySelector('output')).toBeNull()
    // Only a cut answer says so.
    expect(container.textContent).not.toContain('앞 4KB만 보여 줍니다')
    // [응답 접기] folds it without asking again.
    const fold = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === '응답 접기',
    ) as HTMLElement
    fireEvent.click(fold)
    expect(box()).toBeNull()
    expect(container.querySelector('button[value=peek]')?.textContent).toBe(
      '응답 보기',
    )
  })

  it('says when the answer is cut, not JSON, empty or missing', () => {
    const long = JSON.stringify({ text: '가'.repeat(3000) })
    expect(show({ body: long, failure: null }).textContent).toContain(
      '앞 4KB만 보여 줍니다',
    )
    const html = show({ body: '<html>', failure: null })
    expect(html.textContent).toContain('응답이 JSON이 아닙니다')
    expect(html.querySelector('pre')?.textContent).toBe('<html>')
    expect(
      show({ body: '', failure: null }).querySelector('pre')?.textContent,
    ).toBe('(빈 응답)')
    const failed = show({ body: null, failure: '연결 거부' })
    expect(failed.querySelector('[role=alert]')?.textContent).toBe('연결 거부')
  })

  it('needs an address before [응답 보기]', async () => {
    const container = render(
      <MonitorForm
        initial={{ ...initial, values: { ...values, target: '' } }}
        {...props}
      />,
    ).container
    const peek = container.querySelector(
      'button[value=peek]',
    ) as HTMLButtonElement
    expect(peek.disabled).toBe(true)
    const target = container.querySelector(
      'input[name="target"]',
    ) as HTMLInputElement
    target.value = 'https://a.kr'
    fireEvent.input(target)
    expect(peek.disabled).toBe(false)
    // Pressed: it asks once, says so itself and not [저장], and opens the box.
    const { promise, resolve } = Promise.withResolvers<object>()
    post.mockReturnValueOnce(promise)
    await act(async () => {
      fireEvent.click(peek)
    })
    expect(peek.textContent).toBe('불러오는 중…')
    expect(peek.getAttribute('aria-busy')).toBe('true')
    const save = container.querySelector(
      'button[value=save]',
    ) as HTMLButtonElement
    expect(save.textContent).toBe('저장')
    expect(save.getAttribute('aria-busy')).toBe('false')
    await act(async () =>
      resolve({
        data: { body: '{"status":"none"}', ok: true, testedAt: '' },
      }),
    )
    expect(
      container.querySelector('section[aria-label="받은 응답"] output')
        ?.textContent,
    ).toBe('꺼낸 값: none')
  })
})

describe('API refusals on the form', () => {
  it('places snake_case paths and keeps English off the screen', async () => {
    post.mockResolvedValueOnce({
      error: {
        errors: [
          { message: 'greater than 300', path: 'timeout_seconds' },
          { message: 'DNS 서버는 IP 주소로 입력합니다', path: 'dns_resolver' },
        ],
      },
    })
    const placed = await monitorAction(initial, form(filled))
    expect(placed.errors).toEqual({
      dnsResolver: 'DNS 서버는 IP 주소로 입력합니다',
      timeoutSeconds: '이 값을 다시 확인해 주세요',
    })
    expect(placed.message).toBeNull()
    post.mockResolvedValueOnce({ error: { message: 'unexpected EOF' } })
    expect((await monitorAction(initial, form(filled))).message).toBe(
      '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  })
})

describe('배치 작업 (05-4)', () => {
  const props = {
    cancelHref: '/',
    channels: [],
    customerId: 1,
    tagSuggestions: [],
    timezone: 'Asia/Seoul',
  }
  const job = { ...initial, values: blankValues('heartbeat', []) }
  const marks = (container: HTMLElement) =>
    [...container.querySelectorAll('main *, div')]
      .filter(
        (e) =>
          /^(지금|마지막 신호|다음 예상|유예 끝)/.test(e.textContent ?? '') &&
          e.children.length === 2,
      )
      .map((e) => e.textContent)
  /** The phone's list under the bar (05-4-M). */
  const parts = (container: HTMLElement) =>
    [...container.querySelectorAll('ul > li')]
      .map((e) => e.textContent)
      .filter((text) => /예상 주기|유예 시간|실패/.test(text ?? ''))

  it('has no 지금 시험 and says where the 신호 주소 comes from', () => {
    const { container } = render(<MonitorForm initial={job} {...props} />)
    expect(container.querySelector('button[value=test]')).toBeNull()
    expect(container.textContent).toContain(
      '신호 주소는 저장하면 만들어집니다.',
    )
    expect(container.textContent).not.toContain('확인 방법')
    expect(
      (
        container.querySelector(
          'input[name=failureThreshold]',
        ) as HTMLInputElement
      ).value,
    ).toBe('1')
    const editing = render(
      <MonitorForm id={9} initial={job} {...props} />,
    ).container
    expect(editing.textContent).not.toContain(
      '신호 주소는 저장하면 만들어집니다.',
    )
  })

  it('draws the window from now and follows the selects', () => {
    // 14:05:41 KST: 하루 later is 내일 14:05, plus 5분 of grace.
    const { container } = render(<MonitorForm initial={job} {...props} />)
    expect(marks(container)).toEqual([
      '지금14:05',
      '다음 예상내일 14:05',
      '유예 끝내일 14:10',
    ])
    expect(parts(container)).toEqual([
      '예상 주기오늘 14:05 ~ 내일 14:05',
      '유예 시간내일 14:05 ~ 14:10',
      '신호가 없으면 실패내일 14:10부터',
    ])
    fireEvent.change(
      container.querySelector('[name=intervalSeconds]') as HTMLSelectElement,
      {
        target: { value: '3600' },
      },
    )
    fireEvent.change(
      container.querySelector('[name=timeoutSeconds]') as HTMLSelectElement,
      {
        target: { value: '86400' },
      },
    )
    expect(marks(container)).toEqual([
      '지금14:05',
      '다음 예상15:05',
      '유예 끝내일 15:05',
    ])
    expect(parts(container)).toEqual([
      '예상 주기오늘 14:05 ~ 15:05',
      '유예 시간오늘 15:05 ~ 내일 15:05',
      '신호가 없으면 실패내일 15:05부터',
    ])
  })

  it('counts from the last signal when editing (05-7)', () => {
    const { container } = render(
      <MonitorForm
        countFrom={{ at: '2026-12-20T18:12:00Z', label: '마지막 신호' }}
        id={9}
        initial={job}
        {...props}
      />,
    )
    expect(marks(container)).toEqual([
      // 03:12 today (KST), so the next one is tomorrow's.
      '마지막 신호03:12',
      '다음 예상내일 03:12',
      '유예 끝내일 03:17',
    ])
  })
})

describe('resultNote', () => {
  const line = { at: '', ok: true, text: '' }
  it('puts the sentence of the kind before the two fixed ones (명세 11:13604)', () => {
    expect(resultNote({ ...line, lead: null }, '14:05:41')).toBe(
      '14:05:41에 시험했습니다. 아직 저장되지 않았습니다.',
    )
    expect(
      resultNote(
        { ...line, lead: '꺼낸 값이 기대값과 같습니다 (none).' },
        '14:05:41',
      ),
    ).toBe(
      '꺼낸 값이 기대값과 같습니다 (none). 14:05:41에 시험했습니다. 아직 저장되지 않았습니다.',
    )
  })
})

describe('kind cards', () => {
  const props = {
    cancelHref: '/',
    channels: [],
    customerId: 1,
    tagSuggestions: [],
    timezone: 'Asia/Seoul',
  }
  const names = (container: HTMLElement) =>
    [...container.querySelectorAll('[name]')]
      .map((e) => e.getAttribute('name'))
      .filter(
        (n) =>
          !['kind', 'customerId', 'tags', 'channelIds', 'intent'].includes(
            n ?? '',
          ),
      )

  it('포트 연결 asks for the server and the port (05-5-2)', () => {
    const { container } = render(
      <MonitorForm
        initial={{
          ...initial,
          errors: { port: '포트는 1~65535 사이의 숫자로 넣어 주세요' },
          values: blankValues('port', []),
        }}
        {...props}
      />,
    )
    expect(container.textContent).toContain('포트 연결')
    expect(names(container).slice(0, 3)).toEqual(['name', 'target', 'port'])
    expect(container.textContent).toContain(
      '포트는 1~65535 사이의 숫자로 넣어 주세요',
    )
  })

  it('DNS 조회 starts with 1.1.1.1 and A (05-5)', () => {
    const { container } = render(
      <MonitorForm
        initial={{ ...initial, values: blankValues('dns', []) }}
        {...props}
      />,
    )
    expect(names(container).slice(0, 5)).toEqual([
      'name',
      'target',
      'dnsRecordType',
      'dnsResolver',
      'dnsExpected',
    ])
    expect(
      (container.querySelector('[name=dnsResolver]') as HTMLInputElement).value,
    ).toBe('1.1.1.1')
    expect(
      [...container.querySelectorAll('[name=dnsRecordType] option')].map(
        (o) => o.textContent,
      ),
    ).toEqual(['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS'])
    expect(
      container
        .querySelector('[name=dnsExpected]')
        ?.getAttribute('placeholder'),
    ).toBe('비우면 결과가 하나라도 있으면 성공')
  })

  it('says how a 기대값 is compared as the record is picked (05-5)', () => {
    const { container } = render(
      <MonitorForm
        initial={{ ...initial, values: blankValues('dns', []) }}
        {...props}
      />,
    )
    const field = container.querySelector('[name=dnsExpected]')
    const help = () =>
      document.getElementById(field?.getAttribute('aria-describedby') as string)
        ?.textContent
    const all = '여러 값이면 쉼표로 구분합니다. 모두 있어야 성공입니다.'
    expect(help()).toBe(all)
    for (const [type, says] of [
      ['txt', '값의 일부만 적어도 됩니다. ' + all],
      ['mx', '메일 서버 이름만 적어도 됩니다. ' + all],
      ['cname', all],
    ]) {
      fireEvent.change(
        container.querySelector('[name=dnsRecordType]') as HTMLElement,
        { target: { value: type } },
      )
      expect(help()).toBe(says)
    }
  })
})

describe('/monitors/:id/edit (05-7)', () => {
  const saved = {
    acceptedStatusCodes: '200~299',
    certExpiryAlertDays: [14],
    channelIds: [2],
    createdAt: '2026-12-01T00:00:00Z',
    customerId: 3,
    failureThreshold: 3,
    id: 7,
    ignoreTlsErrors: false,
    intervalSeconds: 60,
    keywordCaseSensitive: false,
    kind: 'http',
    name: 'Braillify Studio',
    recoveryThreshold: 2,
    requestHeaders: { Authorization: 'Bearer ••••••••', 'X-Key': '1' },
    tags: ['운영'],
    target: 'https://studio.braillify.kr',
    timeoutSeconds: 30,
  }
  const api = (monitor: unknown) => ({
    '/api/auth/me': { username: 'admin' },
    '/api/channels': [{ id: 2, isDefault: false, name: '운영팀 메일' }],
    '/api/customers': [{ id: 1 }],
    '/api/monitors': [],
    '/api/monitors/{id}': monitor,
    '/api/settings': { timezone: 'Asia/Seoul' },
  })

  it('opens the add form filled in, the kind fixed', async () => {
    serve(api(saved))
    const { container } = render(
      await EditMonitorPage({ params: Promise.resolve({ id: '7' }) }),
    )
    expect(container.querySelector('h1')?.textContent).toBe('감시 대상 수정')
    expect(container.querySelector('main h2')?.textContent).toBe(
      'Braillify Studio 수정',
    )
    expect(container.textContent).toContain('종류: 웹')
    expect(container.querySelector('a[href*="change="]')).toBeNull()
    expect(
      container.querySelector('a[href="/monitors/7"]')?.textContent,
    ).toContain('감시 상세')
    const value = (name: string) =>
      (container.querySelector(`[name=${name}]`) as HTMLInputElement).value
    expect(value('id')).toBe('7')
    expect(value('customerId')).toBe('3')
    expect(value('target')).toBe('https://studio.braillify.kr')
    expect(value('authKind')).toBe('bearer')
    // The token never comes to the screen: the box says one is saved (명세 11:23384).
    expect(value('authToken')).toBe('')
    expect(
      container.querySelector('[name=authToken]')?.getAttribute('placeholder'),
    ).toBe('••••••••  저장됨')
    expect(container.textContent).toContain(
      '비워 두면 저장된 값을 그대로 씁니다',
    )
    expect(value('authSaved')).toBe('bearer')
    expect(container.innerHTML).not.toContain('Bearer ••••••••')
    expect(container.textContent).toContain('체크한 채널로 알림을 보냅니다.')
    expect(value('requestHeaders')).toBe('X-Key: 1')
    expect(
      (container.querySelector('input[name=channelIds]') as HTMLInputElement)
        .checked,
    ).toBe(true)
  })

  it('counts a batch job from its last signal, or from when watching began', async () => {
    const job = {
      ...saved,
      intervalSeconds: 86_400,
      kind: 'heartbeat',
      requestHeaders: {},
      target: null,
      timeoutSeconds: 3600,
    }
    serve(api({ ...job, lastSignal: { at: '2026-12-20T18:12:00Z', ok: true } }))
    const signalled = render(
      await EditMonitorPage({ params: Promise.resolve({ id: '7' }) }),
    ).container
    expect(signalled.textContent).toContain('마지막 신호03:12')
    expect(signalled.textContent).not.toContain('신호 주소는 저장하면')
    serve(api(job))
    const quiet = render(
      await EditMonitorPage({ params: Promise.resolve({ id: '7' }) }),
    ).container
    expect(quiet.textContent).toContain('감시 시작09:00')
  })

  it('keeps the saved secret when 저장 leaves it empty', async () => {
    const edit: [string, string][] = [
      ...filled,
      ['id', '7'],
      ['authKind', 'bearer'],
      ['authSaved', 'bearer'],
    ]
    serve(api(saved))
    put.mockResolvedValueOnce({ data: { id: 7 } })
    expect((await monitorAction(initial, form(edit))).to).toBe(
      '/monitors/7?saved=1',
    )
    expect(put.mock.calls[0][1].body.requestHeaders).toEqual({
      Authorization: 'Bearer ••••••••',
    })
    // A new token replaces it; 지금 시험 uses the saved one too (savedId says whose).
    put.mockResolvedValueOnce({ data: { id: 7 } })
    await monitorAction(initial, form([...edit, ['authToken', 'new']]))
    expect(put.mock.calls[1][1].body.requestHeaders).toEqual({
      Authorization: 'Bearer new',
    })
    post.mockResolvedValueOnce({
      data: { ok: true, testedAt: '2026-12-21T05:05:41Z' },
    })
    await monitorAction(initial, form([...edit, ['intent', 'test']]))
    expect(post.mock.calls[0][1].body).toMatchObject({
      requestHeaders: { Authorization: 'Bearer ••••••••' },
      savedId: 7,
    })
  })

  it('asks for the password again when the 기본 인증 user changes', async () => {
    const basic = 'Basic ••••••••'
    serve(
      api({
        ...saved,
        authUser: 'admin',
        requestHeaders: { Authorization: basic },
      }),
    )
    const edit: [string, string][] = [
      ...filled,
      ['id', '7'],
      ['authKind', 'basic'],
      ['authSaved', 'basic'],
    ]
    const changed = await monitorAction(
      initial,
      form([...edit, ['authUser', 'root']]),
    )
    expect(changed.errors).toEqual({
      authPassword: '아이디를 바꾸면 비밀번호도 새로 넣어 주세요',
    })
    expect(put).not.toHaveBeenCalled()
    put.mockResolvedValueOnce({ data: { id: 7 } })
    await monitorAction(initial, form([...edit, ['authUser', 'admin']]))
    expect(put.mock.calls[0][1].body.requestHeaders).toEqual({
      Authorization: basic,
    })
    // Nothing saved any more (removed on the server): nothing to add.
    serve(api({ ...saved, requestHeaders: {} }))
    put.mockResolvedValueOnce({ data: { id: 7 } })
    await monitorAction(
      initial,
      form([
        ...filled,
        ['id', '7'],
        ['authKind', 'bearer'],
        ['authSaved', 'bearer'],
      ]),
    )
    expect(put.mock.calls[1][1].body.requestHeaders).toEqual({})
  })

  it('is not found for a missing monitor', async () => {
    serve(api(undefined))
    await expect(
      EditMonitorPage({ params: Promise.resolve({ id: '99' }) }),
    ).rejects.toThrow('notFound')
  })
})

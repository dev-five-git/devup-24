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
import { revalidatePath } from 'next/cache'

const get = mock()
const post = mock()
const put = mock()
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
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}))

const { monitorAction } = await import('../monitors/form-actions')
const { default: NewMonitorPage } = await import('../monitors/new/page')
const { MonitorForm } = await import('@/components/monitor-form/MonitorForm')
const { blankValues } = await import('@/lib/monitor-form')
const { SelectField } = await import('@/components/common/SelectField')
const { TextAreaField } = await import('@/components/common/TextAreaField')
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
      { ...initial, test: { at: '', ok: true, text: '성공' } },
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
      { ...initial, test: { at: '', ok: true, text: '성공' } },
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
    await expect(monitorAction(initial, form(filled))).rejects.toThrow(
      'redirect:/monitors/27?created=1',
    )
    expect(post.mock.calls[0][0]).toBe('/api/monitors')
    expect(post.mock.calls[0][1].body).toMatchObject({
      customerId: 1,
      kind: 'http',
      name: '블로그',
    })
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('updates when editing (05-7)', async () => {
    put.mockResolvedValueOnce({ data: { id: 7 } })
    await expect(
      monitorAction(initial, form([...filled, ['id', '7']])),
    ).rejects.toThrow('redirect:/monitors/7?saved=1')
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

  it('falls back when the API has nothing', async () => {
    serve({})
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
    // Ping has no address on the web form part and no 고급 설정 yet.
    expect(container.querySelector('input[name=target]')).toBeNull()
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
      '시험 결과 · 성공 · 응답 코드 200 · 236ms14:05:41에 한 번 접속해 본 결과입니다. 아직 저장되지 않았습니다.',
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
        test={{ at: '', ok: false, text: '실패 · 연결 거부' }}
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
    expect(
      render(<TextAreaField helper="2000자까지" label="설명" />).container
        .textContent,
    ).toContain('2000자까지')
  })
})

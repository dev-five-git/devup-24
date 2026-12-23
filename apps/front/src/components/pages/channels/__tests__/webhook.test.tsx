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
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

const get = mock()
const post = mock()
const put = mock()
const del = mock()
const refresh = mock()

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: del, get, post, put }),
}))
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: () => undefined,
  usePathname: () => '/channels',
  useRouter: () => ({ push: () => undefined, refresh }),
}))

const { default: ChannelsPage } = await import('@/app/(admin)/channels/page')

const URL_TYPED = 'https://hooks.ganada.or.kr/devup24'
const hook = {
  customerId: 2,
  destination: 'https://hooks.ganada.or.kr/devu…',
  id: 6,
  isDefault: false,
  kind: 'webhook',
  lastReason: '주소가 옮겨짐',
  lastSentAt: '2026-11-06T05:03:00Z',
  lastSuccess: false,
  monitorCount: 2,
  name: '사내 알림 서버',
  requestHeaders: {
    Authorization: 'Bearer ••••••••',
    'X-Site-Id': '••••••••',
  },
  secretEmpty: false,
  secretLost: false,
}

function serve(channel: object = hook) {
  const data: Record<string, unknown> = {
    '/api/auth/me': { username: 'admin' },
    '/api/channels': [channel],
    '/api/customers': [{ id: 2 }],
    '/api/settings': { smtp: null, timezone: 'Asia/Seoul' },
  }
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}
const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll('button')].find(
    (b) =>
      b.textContent?.trim() === text || b.getAttribute('aria-label') === text,
  ) as HTMLButtonElement
const dialog = () => document.querySelector('dialog[open]') as HTMLDialogElement
const field = (name: string) =>
  dialog().querySelector(`[name=${name}]`) as HTMLInputElement
const saidOf = (name: string) =>
  (field(name).getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
const wrong = () =>
  [...dialog().querySelectorAll('[aria-invalid=true]')].map((box) => [
    box.getAttribute('name'),
    ...saidOf(box.getAttribute('name') as string),
  ])
const press = (text: string) =>
  act(async () => {
    fireEvent.click(button(dialog(), text))
  })
const fill = (name: string, value: string) =>
  act(async () => {
    fireEvent.input(field(name), { target: { value } })
    fireEvent.change(field(name), { target: { value } })
  })

async function add() {
  serve()
  const { container } = render(await ChannelsPage())
  fireEvent.click(button(container, '알림 채널 추가'))
  fireEvent.click(
    [...dialog().querySelectorAll('button')].find((b) =>
      b.textContent?.startsWith('웹훅'),
    ) as HTMLElement,
  )
}
async function edit(channel: object = hook) {
  serve(channel)
  const { container } = render(await ChannelsPage())
  fireEvent.click(button(container, '사내 알림 서버 수정'))
  return container
}
const answer = (message: string, hint: string, of?: string) => ({
  data: { field: of, hint, message, ok: false, retryAfterSeconds: 0 },
})

let opened: { mockRestore: () => void }
let closed: { mockRestore: () => void }
beforeAll(() => setSystemTime(new Date('2026-11-06T05:14:00Z')))
afterAll(() => setSystemTime())
beforeEach(() => {
  for (const m of [get, post, put, del, refresh]) m.mockReset()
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

describe('웹훅 알림 채널 (SCR-07-10)', () => {
  it('shows the JSON instead of a message, beside the fields and folded under them', async () => {
    await add()
    expect(dialog().querySelector('h2')?.textContent).toBe('웹훅 알림 채널')
    const shown = [...dialog().querySelectorAll('pre')].map((p) =>
      JSON.parse(p.textContent ?? ''),
    )
    expect(shown).toHaveLength(2)
    expect(shown[0].event).toBe('down')
    expect(shown[1]).toEqual(shown[0])
    expect(dialog().querySelector('details summary')?.textContent).toBe(
      '보내는 내용 보기보내는 내용 접기',
    )
    // In a new tab: what is typed stays.
    expect(
      [...dialog().querySelectorAll('a')].map((a) => [
        a.getAttribute('href'),
        a.getAttribute('target'),
      ]),
    ).toEqual([
      ['/api-docs/webhook', '_blank'],
      ['/api-docs/webhook', '_blank'],
    ])
    expect(dialog().textContent).not.toContain('미리보기')
  })

  it('saves the address and the headers', async () => {
    await add()
    expect(saidOf('webhookUrl')).toEqual(['저장하면 앞부분만 보입니다'])
    await fill('name', '사내 알림 서버')
    await fill('webhookUrl', URL_TYPED)
    await fill('requestHeaders', 'Authorization: Bearer k3y\nX-Site-Id: 1024')
    post.mockResolvedValueOnce({ data: { id: 9 } })
    await press('저장')
    expect(post.mock.calls).toEqual([
      [
        '/api/channels',
        {
          body: {
            customerId: 2,
            emailTo: [],
            isDefault: false,
            kind: 'webhook',
            name: '사내 알림 서버',
            requestHeaders: {
              Authorization: 'Bearer k3y',
              'X-Site-Id': '1024',
            },
            webhookUrl: URL_TYPED,
          },
        },
      ],
    ])
    expect(dialog()).toBeNull()
  })

  it('says of http:// that nothing is encrypted, and takes it (07-10-3)', async () => {
    await add()
    await fill('webhookUrl', 'http://10.0.0.31:8080/alerts')
    expect(saidOf('webhookUrl')).toEqual([
      '내용과 머리글이 암호화되지 않습니다. 내부망에서만 쓰세요.',
      '저장하면 앞부분만 보입니다',
    ])
    expect(field('webhookUrl').getAttribute('aria-invalid')).toBeNull()
    await fill('webhookUrl', 'https://10.0.0.31')
    expect(saidOf('webhookUrl')).toEqual(['저장하면 앞부분만 보입니다'])
    // What is wrong with it goes before.
    await fill('webhookUrl', 'http://a:b@10.0.0.31')
    await press('저장')
    expect(saidOf('webhookUrl')).toEqual([
      '아이디와 비밀번호는 주소에 넣을 수 없습니다. 요청 머리글에 넣어 주세요.',
    ])
  })

  it.each(['저장', '시험 보내기'])(
    '[%s] says what is wrong with each at once (07-10-4, 07-10-5)',
    async (pressed) => {
      await add()
      await press(pressed)
      expect(wrong()).toEqual([
        ['name', '채널 이름을 넣어 주세요'],
        ['webhookUrl', '받을 주소를 넣어 주세요'],
      ])
      expect(document.activeElement).toBe(field('name'))
      await fill('name', '사내')
      await fill('webhookUrl', 'hooks.ganada.or.kr')
      await fill('requestHeaders', 'k3yV8s2Qw7')
      await press(pressed)
      expect(wrong()).toEqual([
        ['webhookUrl', 'http:// 또는 https://로 시작하는 주소를 넣어 주세요'],
        ['requestHeaders', '한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요'],
      ])
      expect(post).not.toHaveBeenCalled()
      expect(dialog().querySelector('output')).toBeNull()
    },
  )

  it.each([
    [
      '주소가 다른 곳으로 옮겨졌습니다 (301)',
      'webhookUrl',
      [['webhookUrl', '이 주소로 보내지 못했습니다']],
    ],
    [
      '받는 쪽이 거절했습니다 (401)',
      'requestHeaders',
      [['requestHeaders', '받는 쪽이 이 값을 받아 주지 않았습니다']],
    ],
    ['받는 쪽에서 문제가 났습니다 (500)', undefined, []],
  ])('a test: %s (07-10-2)', async (message, of, fields) => {
    await add()
    await fill('name', '사내')
    await fill('webhookUrl', URL_TYPED)
    post.mockResolvedValueOnce(answer(message, '할 일', of))
    await press('시험 보내기')
    expect(post.mock.calls[0][0]).toBe('/api/channels/try')
    expect(dialog().querySelector('output')?.textContent).toBe(
      `시험 실패: ${message}할 일`,
    )
    expect(wrong()).toEqual(fields)
    // Under the fields: the answer, then [보내는 내용 보기] (07-10-2-M).
    expect(
      dialog().querySelector('output')?.nextElementSibling?.firstElementChild
        ?.tagName,
    ).toBe('DETAILS')
    // Another value, another answer.
    await fill('requestHeaders', 'Authorization: Bearer k3y')
    expect(dialog().querySelector('output')).toBeNull()
    expect(wrong()).toEqual([])
  })

  it('leaves the field alone when the test was sent', async () => {
    await edit()
    post.mockResolvedValueOnce({
      data: {
        hint: '받은 곳에서 event가 test인 요청을 확인해 주세요.',
        message: '시험 메시지를 보냈습니다',
        ok: true,
        retryAfterSeconds: 0,
      },
    })
    await press('시험 보내기')
    expect(dialog().querySelector('output')?.textContent).toBe(
      '시험 메시지를 보냈습니다받은 곳에서 event가 test인 요청을 확인해 주세요.',
    )
    expect(wrong()).toEqual([])
  })

  it('shows neither secret again, and keeps both when left (07-10-7)', async () => {
    const container = await edit()
    expect(container.querySelector('tbody')?.innerHTML).toContain(
      'paper-plane-tilt',
    )
    expect(container.textContent).toContain('실패 · 14:03 · 주소가 옮겨짐')
    expect(field('webhookUrl').value).toBe('')
    expect(field('webhookUrl').placeholder).toBe(hook.destination)
    expect(saidOf('webhookUrl')).toEqual([
      '비워 두면 저장된 주소를 그대로 씁니다',
    ])
    expect(field('requestHeaders').value).toBe(
      'Authorization: Bearer ••••••••\nX-Site-Id: ••••••••',
    )
    expect(saidOf('requestHeaders')).toEqual([
      '점으로 보이는 값은 저장되어 있습니다. 바꿀 때만 새로 넣어 주세요.',
    ])
    put.mockResolvedValueOnce({ data: { id: 6 } })
    await press('저장')
    expect(put.mock.calls[0][1]).toEqual({
      body: {
        customerId: 2,
        emailTo: [],
        isDefault: false,
        kind: 'webhook',
        name: '사내 알림 서버',
        requestHeaders: hook.requestHeaders,
      },
      params: { id: 6 },
    })
  })

  it.each([
    [
      false,
      '저장한 주소를 읽지 못했습니다. 다시 넣어 주세요.',
      '저장한 값을 읽지 못했습니다. 다시 넣어 주세요.',
    ],
    [
      true,
      '가져온 설정에 값이 없습니다. 다시 넣어 주세요.',
      '가져온 설정에 값이 없습니다. 다시 넣어 주세요.',
    ],
  ])(
    'asks for both when they are lost, empty %p (07-10-8)',
    async (secretEmpty, address, value) => {
      await edit({
        ...hook,
        destination: '',
        requestHeaders: { Authorization: '' },
        secretEmpty,
        secretLost: true,
      })
      expect(wrong()).toEqual([
        ['webhookUrl', address],
        ['requestHeaders', value],
      ])
      expect(field('requestHeaders').value).toBe('Authorization: ')
      expect(document.activeElement).toBe(field('webhookUrl'))
      // Nothing is saved that an empty box could keep.
      await press('저장')
      expect(put).not.toHaveBeenCalled()
      expect(wrong()).toEqual([
        ['webhookUrl', '받을 주소를 넣어 주세요'],
        ['requestHeaders', '‘Authorization’ 값을 다시 넣어 주세요'],
      ])
    },
  )

  it('asks only for the address when it had no headers', async () => {
    await edit({
      ...hook,
      destination: '',
      requestHeaders: {},
      secretLost: true,
    })
    expect(wrong()).toEqual([
      ['webhookUrl', '저장한 주소를 읽지 못했습니다. 다시 넣어 주세요.'],
    ])
  })

  it('puts what the API refuses at its field', async () => {
    await edit()
    for (const [message, name] of [
      ['‘X-Site-Id’ 값을 다시 넣어 주세요', 'requestHeaders'],
      ['받을 주소를 넣어 주세요', 'webhookUrl'],
    ]) {
      put.mockResolvedValueOnce({ error: { message } })
      await press('저장')
      expect(wrong()).toEqual([[name, message]])
    }
  })
})

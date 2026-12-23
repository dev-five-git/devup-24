import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import type { CheckedPlan, Counts, Totals } from '@/lib/config-file'

const get = mock()
const refresh = mock()
mock.module('@/lib/api', () => ({ serverApi: async () => ({ get }) }))
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: () => undefined,
  usePathname: () => '/settings/config',
  useRouter: () => ({ push: () => undefined, refresh }),
}))

const { default: ConfigFilePage } =
  await import('@/app/(admin)/settings/config/page')
const { overwriteQuestion, planRows, refusedFile } =
  await import('@/lib/config-file')

const CUSTOMERS = [
  {
    downCount: 0,
    id: 2,
    monitorCount: 1,
    name: '데브파이브',
    statusPageCount: 1,
  },
  { downCount: 0, id: 3, monitorCount: 0, name: '가나다', statusPageCount: 0 },
]
const none: Counts = { added: 0, changed: 0, secrets: 0, skipped: 0 }
const SKIP: Totals = {
  channels: { ...none, added: 2, secrets: 2, skipped: 1 },
  maintenances: none,
  monitors: { ...none, added: 4, secrets: 1, skipped: 6 },
  paused: 2,
  replacesSecrets: false,
  statusPages: { ...none, added: 1, secrets: 1 },
  tags: { ...none, added: 2 },
}
const PLAN: CheckedPlan = {
  fingerprint: 'f1',
  leftOut: [],
  overwrite: {
    ...SKIP,
    channels: { ...none, added: 2, changed: 1, secrets: 2 },
    monitors: { added: 4, changed: 3, secrets: 1, skipped: 3 },
  },
  renamed: [{ from: 'devfive', to: 'devfive-2' }],
  skip: SKIP,
  unclear: [{ count: 1, name: '예약 API', of: 'monitor' }],
}
const DONE = {
  createdCustomer: false,
  customerId: 2,
  customerName: '데브파이브',
  heartbeats: [1, 2, 3, 4, 5].map((id) => ({ id, name: `야간 백업 ${id}` })),
  logos: [{ id: 7, name: '서비스 상태' }],
  totals: PLAN.overwrite,
}

let secrets: object | null = null
function serve(customers: object[] = CUSTOMERS) {
  const data: Record<string, unknown> = {
    '/api/auth/me': { username: 'admin' },
    '/api/customers': customers,
    '/api/status-pages': [
      { customerId: 2, isPrivate: true },
      { customerId: 3, isPrivate: false },
    ],
    '/api/system/warnings': { secrets },
  }
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}

/** What the API answers next, and what it was asked. */
let answers: { status?: number; body: unknown }[] = []
const asked = mock()
const realFetch = globalThis.fetch
globalThis.fetch = (async (url: string, init: { body: string }) => {
  asked(url, JSON.parse(init.body))
  const next = answers.shift()
  if (!next) throw new Error('offline')
  return new Response(JSON.stringify(next.body), { status: next.status ?? 200 })
}) as unknown as typeof fetch
afterAll(() => {
  globalThis.fetch = realFetch
})

let spies: { mockRestore: () => void }[] = []
beforeEach(() => {
  for (const m of [get, refresh, asked]) m.mockReset()
  answers = []
  secrets = null
  sessionStorage.clear()
  serve()
  spies = [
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
  ]
})
afterEach(() => {
  for (const spy of spies) spy.mockRestore()
})

const page = async () => render(await ConfigFilePage()).container
const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll('button')].find(
    (b) =>
      b.textContent?.trim() === text || b.getAttribute('aria-label') === text,
  ) as HTMLButtonElement
const select = (root: ParentNode, name: string) =>
  root.querySelector(`select[name=${name}]`) as HTMLSelectElement
const cards = (root: ParentNode) => [
  ...root.querySelectorAll<HTMLFormElement>('main form'),
]
const pick = (box: HTMLSelectElement, value: string) =>
  act(async () => {
    fireEvent.change(box, { target: { value } })
  })
const press = (root: ParentNode, text: string) =>
  act(async () => {
    fireEvent.click(button(root, text))
  })
const submit = (form: Element) =>
  act(async () => {
    fireEvent.submit(form)
  })
const FILE = new File(['format: 1'], 'monitor-devfive.yaml')
const put = (root: ParentNode, file = FILE) =>
  act(async () => {
    fireEvent.change(
      root.querySelector('input[type=file]') as HTMLInputElement,
      { target: { files: [file] } },
    )
  })
const said = (root: ParentNode) =>
  root.querySelector('[role=alert], [role=status]')?.textContent

describe('내보내기 (SCR-13-5)', () => {
  it('asks whose it is, and hands the file over', async () => {
    const container = await page()
    const [form] = cards(container)
    expect(container.querySelector('[aria-current=page]')?.textContent).toBe(
      '설정 파일',
    )
    await submit(form)
    expect(form.textContent).toContain('고객을 골라 주세요.')
    expect(document.activeElement).toBe(select(form, 'customer'))
    expect(asked).not.toHaveBeenCalled()
    await pick(select(form, 'customer'), '2')
    await pick(select(form, 'format'), 'json')
    expect(form.querySelector('[aria-invalid=true]')).toBeNull()
    let saved = ''
    const click = spyOn(
      HTMLAnchorElement.prototype,
      'click',
    ).mockImplementation(function (this: HTMLAnchorElement) {
      saved = this.download
    })
    answers = [{ body: { content: '{}', name: 'devup24-데브파이브.json' } }]
    await submit(form)
    click.mockRestore()
    expect(saved).toBe('devup24-데브파이브.json')
    expect(asked.mock.calls).toEqual([
      [
        '/api/config-file/export',
        { customerId: 2, format: 'json', secrets: false },
      ],
    ])
    // Nobody answers.
    await submit(form)
    expect(document.body.textContent).toContain(
      '내보내지 못했습니다잠시 뒤 다시 시도해 주세요.',
    )
    const toast = () =>
      [...document.querySelectorAll('output')].find((o) =>
        o.textContent?.includes('내보내지 못했습니다'),
      )
    await act(async () => {
      fireEvent.click(toast()?.querySelector('button') as HTMLElement)
      await new Promise((done) => setTimeout(done, 300))
    })
    expect(toast()).toBeUndefined()
  })

  it('warns of the secrets and asks for the password (13-5-4)', async () => {
    const container = await page()
    const [form] = cards(container)
    await pick(select(form, 'customer'), '3')
    const box = form.querySelector('input[type=checkbox]') as HTMLInputElement
    fireEvent.click(box)
    expect(said(form)).toBe(
      '파일에 비밀 값이 그대로 들어갑니다이 파일을 가진 사람은 토큰, 비밀번호, 웹훅 주소를 볼 수 있습니다.',
    )
    // Only a customer with a 비공개 page is told of its password.
    await pick(select(form, 'customer'), '2')
    expect(said(form)).toEndWith(
      ' 비공개 상태 페이지는 가져온 곳에서도 같은 비밀번호로 열립니다.',
    )
    await submit(form)
    expect(asked).not.toHaveBeenCalled()
    const dialog = document.querySelector('dialog[open]') as HTMLElement
    expect(dialog.querySelector('h2')?.textContent).toBe(
      '비밀 값도 내보낼까요?',
    )
    const field = dialog.querySelector('[name=password]') as HTMLInputElement
    const window = dialog.querySelector('form') as HTMLFormElement
    fireEvent.input(field, { target: { value: 'nope' } })
    answers = [
      { body: { attemptsLeft: 4, code: 'wrong_credentials' }, status: 401 },
      { body: { content: 'x', name: 'a-secrets.yaml' } },
    ]
    await submit(window)
    expect(dialog.textContent).toContain(
      '비밀번호가 맞지 않습니다남은 시도 4번',
    )
    const click = spyOn(
      HTMLAnchorElement.prototype,
      'click',
    ).mockImplementation(() => undefined)
    fireEvent.input(field, { target: { value: 'right' } })
    await submit(window)
    expect(click).toHaveBeenCalledTimes(1)
    click.mockRestore()
    expect(asked.mock.calls[1][1]).toEqual({
      customerId: 2,
      format: 'yaml',
      password: 'right',
      secrets: true,
    })
    expect(document.querySelector('dialog[open]')).toBeNull()
    expect(box.checked).toBe(false)

    fireEvent.click(box)
    await submit(form)
    await press(document.querySelector('dialog[open]') as HTMLElement, '취소')
    expect(document.querySelector('dialog[open]')).toBeNull()
    await submit(form)
    await press(document.querySelector('dialog[open]') as HTMLElement, '닫기')
    expect(document.querySelector('dialog[open]')).toBeNull()
  })
})

describe('가져오기 (SCR-13-5-2)', () => {
  const importCard = async () => cards(await page())[1]

  it('refuses another file before it is read', async () => {
    const card = await importCard()
    const drop = () => card.querySelector('#config-file') as HTMLElement
    const chooser = card.querySelector('input[type=file]') as HTMLInputElement
    const opened = spyOn(chooser, 'click').mockImplementation(() => undefined)
    fireEvent.click(drop())
    expect(opened).toHaveBeenCalledTimes(1)
    fireEvent.change(chooser, { target: { files: [] } })
    await put(card, new File(['x'], 'photo.png'))
    const why = () =>
      document.getElementById(drop().getAttribute('aria-describedby') ?? '')
        ?.textContent
    expect(why()).toBe('.yaml, .yml, .json 파일만 올릴 수 있습니다')
    fireEvent.dragOver(drop())
    expect(drop().textContent).toContain('여기에 놓으세요')
    fireEvent.dragLeave(drop())
    fireEvent.drop(drop(), { dataTransfer: { files: [] } })
    expect(why()).toBe('.yaml, .yml, .json 파일만 올릴 수 있습니다')
    answers = [{ body: { customerName: '데브파이브', plan: null } }]
    await act(async () => {
      fireEvent.drop(drop(), { dataTransfer: { files: [FILE] } })
    })
    expect(card.textContent).toContain('monitor-devfive.yaml1KB')
    expect(
      refusedFile({ name: 'A.YML', size: Math.round(6.2 * 1024 * 1024) }),
    ).toBe(
      '5MB가 넘는 파일은 올릴 수 없습니다 (6.2MB). Devup24에서 내보낸 설정 파일인지 확인해 주세요.',
    )
    expect(refusedFile({ name: 'a.json', size: 1 })).toBeNull()
  })

  it('shows what would change, asks, and says what is left to do', async () => {
    const card = await importCard()
    answers = [
      { body: { customerName: '데브파이브' } },
      { body: { customerName: '데브파이브', plan: PLAN } },
    ]
    await put(card)
    // 13-5-2-2: nobody is chosen yet.
    expect(card.textContent).toContain('고객을 골라 주세요.')
    expect(button(card, '반영하기')).toBeUndefined()
    await pick(select(card, 'target'), '2')
    expect(asked.mock.calls[1]).toEqual([
      '/api/config-file/check',
      { content: 'format: 1', customerId: 2, newCustomer: false },
    ])
    const rows = () =>
      [...card.querySelectorAll('dl > div')].map((row) => row.textContent)
    expect(rows()).toEqual([
      '감시 대상추가 4 · 건너뜀 6 · 비밀 값 다시 넣기 12개는 일시 정지한 채로 추가됩니다',
      '알림 채널추가 2 · 건너뜀 1 · 비밀 값 다시 넣기 2',
      '상태 페이지추가 1 · 비밀 값 다시 넣기 1devfive → devfive-2 (다른 고객이 쓰는 주소라 바꿉니다)',
      '점검 일정변경 없음',
      '태그추가 2',
    ])
    expect(card.textContent).not.toContain('바뀌지 않습니다.감시의')
    fireEvent.click(card.querySelectorAll('input[type=radio]')[1])
    expect(rows()[0]).toBe(
      '감시 대상추가 4 · 변경 3 · 건너뜀 3 · 비밀 값 다시 넣기 12개는 일시 정지한 채로 추가됩니다‘예약 API’ 1개는 같은 이름이 여러 개라 건너뜁니다',
    )
    expect(card.textContent).toContain(
      '감시의 일시 정지 여부와 상태 페이지의 게시·비공개 여부는 바뀌지 않습니다.',
    )

    await submit(card)
    const question = () =>
      document.querySelector('dialog[role=alertdialog]') as HTMLElement
    expect(question().textContent).toStartWith('4개를 덮어쓸까요?')
    await press(question(), '취소')
    expect(asked).toHaveBeenCalledTimes(2)

    // 13-5-7-2, and then changed by somebody else in between.
    const yes = async () => {
      await submit(card)
      await press(question(), '덮어쓰기')
    }
    await yes()
    expect(said(card)).toBe(
      '반영하지 못했습니다아무것도 바뀌지 않았습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    answers = [
      { body: { code: 'settings_changed' }, status: 409 },
      {
        body: {
          customerName: '데브파이브',
          plan: { ...PLAN, fingerprint: 'f2' },
        },
      },
    ]
    await yes()
    expect(said(card)).toBe(
      '그 사이 설정이 바뀌었습니다바뀐 내용으로 다시 확인했습니다. 보고 다시 눌러 주세요.',
    )
    answers = [{ body: DONE }]
    await yes()
    expect(asked.mock.calls.at(-1)).toEqual([
      '/api/config-file/import',
      {
        content: 'format: 1',
        customerId: 2,
        fingerprint: 'f2',
        newCustomerName: null,
        sameName: 'overwrite',
      },
    ])
    expect(refresh).toHaveBeenCalled()
    const all = document.body
    expect(all.querySelector('output[tabindex]')?.textContent).toBe(
      '설정을 반영했습니다추가 9 · 변경 4 · 건너뜀 3',
    )
    expect(document.activeElement).toBe(all.querySelector('output[tabindex]'))
    expect(all.textContent).toContain('새 신호 주소를 넣을 배치 작업 5개')
    const links = () =>
      [...all.querySelectorAll('a[href^="/monitors/"]')].map(
        (a) => a.textContent,
      )
    expect(links()).toHaveLength(3)
    fireEvent.click(button(all, '새 신호 주소를 넣을 배치 작업 외 2개 보기'))
    expect(links()).toHaveLength(5)
    expect(all.querySelector('a[href="/status-pages/7"]')?.textContent).toBe(
      '서비스 상태',
    )
    // The file box is as at the beginning, and another file puts the result away.
    expect(card.querySelector('#config-file')).not.toBeNull()
    answers = [{ body: { customerName: '데브파이브', plan: PLAN } }]
    await put(card)
    expect(all.querySelector('output[tabindex]')).toBeNull()
    await press(card, '올린 파일 지우기')
    expect(card.querySelector('#config-file')).not.toBeNull()
  })

  it('makes a new customer of the name in the file (13-5-2-3)', async () => {
    const card = await importCard()
    await pick(select(card, 'target'), 'new')
    const name = () =>
      card.querySelector('[name=newCustomer]') as HTMLInputElement
    expect(name()).toBeNull()
    answers = [{ body: { customerName: '데브파이브', plan: PLAN } }]
    await put(card)
    expect(asked.mock.calls[0][1]).toMatchObject({
      customerId: null,
      newCustomer: true,
    })
    expect(name().value).toBe('데브파이브')
    expect(card.textContent).toContain('같은 이름의 고객이 이미 있습니다')
    expect(button(card, '반영하기').disabled).toBe(true)
    expect(card.querySelector('input[type=radio]')).toBeNull()
    fireEvent.change(name(), { target: { value: ' ' } })
    expect(card.textContent).toContain('고객 이름을 넣어 주세요')
    fireEvent.change(name(), { target: { value: '새 고객' } })
    expect(card.textContent).toContain(
      '파일에 적힌 이름입니다. 시간대는 파일을 따릅니다.',
    )
    answers = [
      { body: { code: 'duplicate_name' }, status: 409 },
      {
        body: {
          ...DONE,
          createdCustomer: true,
          customerId: 3,
          customerName: '새 고객',
          heartbeats: [],
          logos: [],
        },
      },
    ]
    await submit(card)
    expect(said(card)).toBe(
      '반영하지 못했습니다같은 이름의 고객이 이미 있습니다.',
    )
    await submit(card)
    expect(asked.mock.calls.at(-1)?.[1]).toMatchObject({
      customerId: null,
      newCustomerName: '새 고객',
      sameName: 'skip',
    })
    expect(document.querySelector('output[tabindex]')?.textContent).toStartWith(
      '‘새 고객’ 고객을 만들고 설정을 반영했습니다',
    )
  })

  it.each([
    [
      {
        code: 'unreadable_file',
        message: '12번째 줄 ‘intervalSeconds’ 값이 숫자가 아닙니다',
      },
      '파일을 읽지 못했습니다12번째 줄 ‘intervalSeconds’ 값이 숫자가 아닙니다. 아무것도 반영하지 않았습니다.',
    ],
    [
      { code: 'newer_file', message: '' },
      '더 새 버전의 Devup24에서 만든 파일입니다이 서버를 먼저 업데이트해 주세요. 아무것도 반영하지 않았습니다.',
    ],
    [
      {},
      '파일을 읽지 못했습니다잠시 뒤 다시 올려 주세요. 아무것도 반영하지 않았습니다.',
    ],
  ])('says why a file was not read: %j', async (body, says) => {
    const card = await importCard()
    answers = [{ body, status: 422 }]
    await put(card)
    expect(said(card)).toBe(says)
  })

  it('keeps the result, and what it waits for follows what is empty now (13-5-8)', async () => {
    sessionStorage.setItem(
      'devup24.config-import',
      JSON.stringify({ ...DONE, heartbeats: [], logos: [] }),
    )
    const place = (id: number, more = {}) => ({
      customerName: '데브파이브',
      empty: true,
      id,
      name: `곳 ${id}`,
      paused: false,
      ...more,
    })
    secrets = {
      channels: [
        place(1),
        place(2, { channelKind: 'naverWorks' }),
        place(9, { customerName: '가나다' }),
      ],
      mail: false,
      monitors: [
        place(3, {
          lost: { auth: 'bearer', empty: true, headers: [] },
          paused: true,
        }),
      ],
      pages: [place(4)],
      twoFactor: false,
    }
    serve()
    // The server knows nothing of what this tab keeps.
    const { renderToString } = await import('react-dom/server')
    expect(renderToString(await ConfigFilePage())).not.toContain(
      '설정을 반영했습니다',
    )
    const container = await page()
    expect(container.textContent).toContain('설정을 반영했습니다')
    expect(document.activeElement).toBe(document.body)
    expect(container.textContent).toContain(
      '비밀 값을 다시 넣을 곳이 4곳 있습니다넣을 때까지 감시 1개는 확인하지 않고, 알림 채널 2개로는 알림을 보내지 않습니다. 비공개 상태 페이지 1개는 방문자에게 보이지 않습니다.',
    )
    await press(container, '다시 넣을 곳 보기')
    const window = document.querySelector('dialog[open]') as HTMLElement
    expect(window.textContent).toContain(
      '설정 파일에 비밀 값이 들어 있지 않아 비어 있습니다.',
    )
    expect(
      [...window.querySelectorAll('li')].map((li) => [
        li.querySelector('a')?.getAttribute('href'),
        li.firstElementChild?.textContent,
      ]),
    ).toEqual([
      [
        '/monitors/3/edit?focus=secret',
        '곳 3감시 대상 · 데브파이브 · 토큰일시 정지 중이라 [다시 켜기]를 눌러야 확인을 시작합니다다시 넣기',
      ],
      ['/channels?edit=1', '곳 1알림 채널 · 데브파이브 · 웹훅 주소다시 넣기'],
      [
        '/channels?edit=2',
        '곳 2알림 채널 · 데브파이브 · Client Secret, Private Key다시 넣기',
      ],
      [
        '/status-pages/4/visibility?focus=password',
        '곳 4상태 페이지 · 데브파이브 · 비공개 비밀번호넣을 때까지 방문자에게 보이지 않습니다다시 넣기',
      ],
    ])
  })
})

describe('the words of a plan', () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      count: 1,
      name: `감시 ${i}`,
      of: 'monitor' as const,
    }))
  it('tells what is left out, and why', () => {
    const plan: CheckedPlan = {
      ...PLAN,
      leftOut: [
        { title: '서버 이전', why: 'over' },
        { title: '정기 점검', why: 'goingOn' },
        { title: '빈 점검', why: 'noTargets' },
        { title: '서버 이전', why: 'over' },
        { title: '서버 이전', why: 'noTargets' },
      ],
      unclear: [
        { count: 2, name: 'Slack', of: 'channel' },
        { count: 3, name: '정기', of: 'maintenance' },
      ],
    }
    expect(
      planRows({ ...plan, skip: { ...plan.skip, paused: 0 } }, 'skip')[0].notes,
    ).toEqual([])
    const notes = (how: 'skip' | 'overwrite') =>
      planRows(plan, how).flatMap((row) =>
        row.key === 'statusPages' || row.key === 'monitors' ? [] : row.notes,
      )
    expect(notes('skip')).toEqual([
      '‘서버 이전’ 2개는 이미 끝난 점검이라 건너뜁니다',
      '‘빈 점검’ 1개는 점검할 대상이 없어 건너뜁니다',
      '‘서버 이전’ 1개는 점검할 대상이 없어 건너뜁니다',
    ])
    expect(notes('overwrite')).toEqual([
      '‘Slack’ 2개는 같은 이름이 여러 개라 건너뜁니다',
      '‘서버 이전’ 2개는 이미 끝난 점검이라 건너뜁니다',
      '‘정기 점검’ 1개는 지금 진행 중이라 건너뜁니다',
      '‘빈 점검’ 1개는 점검할 대상이 없어 건너뜁니다',
      '‘서버 이전’ 1개는 점검할 대상이 없어 건너뜁니다',
      '‘정기’ 3개는 같은 이름이 여러 개라 건너뜁니다',
    ])
  })

  it('folds more than three notes', async () => {
    const card = cards(await page())[1]
    answers = [
      { body: { customerName: 'a', plan: { ...PLAN, unclear: many(5) } } },
    ]
    await pick(select(card, 'target'), '3')
    await put(card)
    fireEvent.click(card.querySelectorAll('input[type=radio]')[1])
    const lines = () =>
      card.querySelector('dl > div')?.textContent?.split('건너뜁니다').length
    expect(lines()).toBe(3)
    fireEvent.click(button(card, '감시 대상 외 3개 보기'))
    expect(lines()).toBe(6)
    // Nothing to do: nothing to press.
    fireEvent.click(card.querySelectorAll('input[type=radio]')[0])
    expect(button(card, '반영하기').disabled).toBe(false)
  })

  it.each([
    [
      { ...PLAN.overwrite },
      '이름이 같은 감시 대상 3개와 알림 채널 1개의 설정이 파일대로',
    ],
    [
      {
        ...PLAN.overwrite,
        replacesSecrets: true,
        statusPages: { ...none, changed: 1 },
      },
      '이름이 같은 감시 대상 3개, 알림 채널 1개와 상태 페이지 1개의 설정이 저장된 비밀 값까지 파일대로',
    ],
  ])('asks before overwriting', (totals, says) => {
    expect(overwriteQuestion(totals).body).toStartWith(says)
  })
})

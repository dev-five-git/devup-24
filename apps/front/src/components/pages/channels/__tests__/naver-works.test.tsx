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
import { act, createEvent, fireEvent, render } from 'bun-test-env-dom'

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
const { ChannelForm } = await import('../ChannelForm')
const { NOT_A_KEY, readKey } = await import('@/lib/naver-works')

const KEY = '-----BEGIN PRIVATE KEY-----\nMIIEabc\n-----END PRIVATE KEY-----\n'
const TYPED = {
  botId: '2000123',
  channelId: 'a1b2c3d4-0000-1111-2222-333344445555',
  clientId: 'Kx3a9QwP7mZ2',
  serviceAccount: 'abcd1.serviceaccount@devfive.kr',
}
const works = {
  customerId: 2,
  destination: TYPED.channelId,
  id: 5,
  isDefault: false,
  kind: 'naverWorks',
  lastSentAt: null,
  monitorCount: 1,
  name: '네이버웍스 운영방',
  naverWorks: TYPED,
  secretLost: false,
}

function serve(channel: object = works) {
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
const messageOf = (box: Element) =>
  document.getElementById(box.getAttribute('aria-describedby') ?? '')
    ?.textContent
const zone = () =>
  dialog().querySelector('fieldset > button') as HTMLButtonElement
const group = () => dialog().querySelector('fieldset') as HTMLElement
/** The test DOM drops relatedTarget of a drag event; browsers say where it went. */
function dragLeave(to: Element) {
  const event = createEvent.dragLeave(group())
  Object.defineProperty(event, 'relatedTarget', { value: to })
  fireEvent(group(), event)
}
const press = (text: string) =>
  act(async () => {
    fireEvent.click(button(dialog(), text))
  })
const fill = (values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values))
    fireEvent.input(field(name), { target: { value } })
}
const upload = (file: File) =>
  act(async () => {
    fireEvent.change(
      dialog().querySelector('input[type=file]') as HTMLInputElement,
      { target: { files: [file] } },
    )
  })

/** Its window for a new one, which 채널 종류 고르기 does not lead to until it is offered. */
async function add() {
  const nothing = () => undefined
  render(
    <ChannelForm
      customerId={2}
      kind="naverWorks"
      onClose={nothing}
      onSaved={nothing}
      onSetUpSmtp={nothing}
      preview={{ when: '2026-11-06 14:14', zone: 'GMT+9' }}
      smtp={null}
      whose={null}
    />,
  )
}
async function edit(channel: object = works) {
  serve(channel)
  const { container } = render(await ChannelsPage())
  fireEvent.click(button(container, '네이버웍스 운영방 수정'))
  return container
}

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

describe('네이버웍스 알림 채널 (SCR-07-4)', () => {
  it('says what to make first, and has no 미리보기', async () => {
    await add()
    expect(dialog().querySelector('h2')?.textContent).toBe(
      '네이버웍스 알림 채널',
    )
    expect(
      [...dialog().querySelectorAll('ol li')].map((li) => li.textContent),
    ).toEqual([
      '1. Developer Console에서 앱을 만들고 Client ID·Secret을 받습니다',
      '2. 서비스 계정과 Private Key를 받고, bot 권한을 켭니다',
      '3. 봇을 만들고 알림 받을 채널에 초대합니다',
    ])
    expect(
      dialog().querySelector('a[target=_blank]')?.getAttribute('href'),
    ).toBe('https://developers.worksmobile.com/kr/docs/developer-console')
    expect(dialog().textContent).not.toContain('미리보기')
    expect(field('clientSecret').type).toBe('password')
  })

  it.each(['저장', '시험 보내기'])(
    '[%s] with nothing filled in says it of every box at once (07-4-4)',
    async (pressed) => {
      await add()
      await press(pressed)
      expect(
        [...dialog().querySelectorAll('[aria-invalid=true]')].map((box) => [
          box.getAttribute('name'),
          messageOf(box),
        ]),
      ).toEqual([
        ['name', '채널 이름을 넣어 주세요'],
        ['clientId', 'Client ID를 넣어 주세요'],
        ['clientSecret', 'Client Secret을 넣어 주세요'],
        ['serviceAccount', '서비스 계정을 넣어 주세요'],
        ['botId', '봇 ID를 넣어 주세요'],
        ['channelId', '받을 채널 ID를 넣어 주세요'],
      ])
      expect(messageOf(zone())).toBe('Private Key 파일을 올려 주세요')
      expect(document.activeElement).toBe(field('name'))
      expect(post).not.toHaveBeenCalled()
      expect(dialog().querySelector('output')).toBeNull()
      // Only the one put right goes away.
      fill({ clientId: 'Kx3a9QwP7mZ2' })
      expect(field('clientId').getAttribute('aria-invalid')).toBeNull()
      expect(field('botId').getAttribute('aria-invalid')).toBe('true')
      await upload(new File([KEY], 'a.key'))
      expect(dialog().textContent).not.toContain(
        'Private Key 파일을 올려 주세요',
      )
    },
  )

  it('takes only digits for 봇 ID, and goes to it', async () => {
    await add()
    fill({ ...TYPED, botId: '알림봇', clientSecret: 's3cret', name: '운영방' })
    await upload(new File([KEY], 'a.key'))
    await press('저장')
    expect(messageOf(field('botId'))).toBe(
      '봇 ID는 숫자입니다. Developer Console의 봇 정보에 있는 번호를 넣어 주세요',
    )
    expect(document.activeElement).toBe(field('botId'))
    expect(post).not.toHaveBeenCalled()
  })

  it('takes the .key file by a press or a drop, and says when it is another', async () => {
    await add()
    expect(zone().textContent).toContain(
      '.key 파일을 끌어다 놓거나 눌러서 고르기',
    )
    const chooser = dialog().querySelector(
      'input[type=file]',
    ) as HTMLInputElement
    const asked = spyOn(chooser, 'click').mockImplementation(() => undefined)
    fireEvent.click(zone())
    expect(asked).toHaveBeenCalledTimes(1)
    // Closed without choosing: nothing changes.
    fireEvent.change(chooser, { target: { files: [] } })

    await upload(new File(['hello'], 'photo.key'))
    expect(messageOf(zone())).toBe(NOT_A_KEY)

    fireEvent.dragOver(group())
    expect(zone().textContent).toBe('여기에 놓으세요')
    // Over what is inside it is still over it.
    dragLeave(zone())
    expect(zone().textContent).toBe('여기에 놓으세요')
    dragLeave(document.body)
    expect(zone().textContent).toContain('눌러서')
    // Words dragged in, not a file.
    fireEvent.drop(group(), { dataTransfer: { files: [] } })
    expect(messageOf(zone())).toBe(NOT_A_KEY)

    await act(async () => {
      fireEvent.drop(group(), {
        dataTransfer: { files: [new File([KEY], 'private_20261221.key')] },
      })
    })
    expect(group().textContent).toContain('private_20261221.key · 올림')
    expect(field('privateKey').value).toBe(KEY)
    const change = button(dialog(), 'Private Key 바꾸기')
    expect(document.activeElement).toBe(change)

    // Another file instead: the one before stays.
    await upload(new File(['hello'], 'photo.key'))
    expect(messageOf(change)).toBe(NOT_A_KEY)
    expect(field('privateKey').value).toBe(KEY)
    // It asks before closing, as with something typed.
    await press('취소')
    expect(document.querySelector('[role=alertdialog]')).not.toBeNull()
  })

  it.each([
    [
      'token',
      '토큰 받기에서 멈췄습니다.',
      ['토큰 받기실패', '채널 찾기하지 않음', '메시지 보내기하지 않음'],
    ],
    [
      'channel',
      '채널 찾기에서 멈췄습니다.',
      ['토큰 받기성공', '채널 찾기실패', '메시지 보내기하지 않음'],
    ],
    [
      'message',
      '메시지 보내기에서 멈췄습니다.',
      ['토큰 받기성공', '채널 찾기성공', '메시지 보내기실패'],
    ],
  ])(
    'a test that stops at %s shows how far it came',
    async (stoppedAt, hint, steps) => {
      await add()
      fill({ ...TYPED, clientSecret: 's3cret', name: '운영방' })
      await upload(new File([KEY], 'a.key'))
      let answer = (_: object) => {}
      post.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve
        }),
      )
      await press('시험 보내기')
      expect(button(dialog(), '보내는 중…').disabled).toBe(true)
      await act(async () =>
        answer({
          data: {
            hint,
            message: '시험 메시지를 보내지 못했습니다',
            ok: false,
            retryAfterSeconds: 0,
            stoppedAt,
          },
        }),
      )
      expect(post.mock.calls[0]).toEqual([
        '/api/channels/try',
        {
          body: {
            channel: {
              customerId: 2,
              emailTo: [],
              isDefault: false,
              kind: 'naverWorks',
              name: '운영방',
              naverWorks: {
                ...TYPED,
                clientSecret: 's3cret',
                privateKey: KEY.trim(),
              },
            },
          },
        },
      ])
      expect(dialog().querySelector('output')?.textContent).toBe(
        `시험 메시지를 보내지 못했습니다${hint}`,
      )
      const shown = () =>
        [...dialog().querySelectorAll('[aria-label="시험 단계"] li')].map(
          (li) => li.textContent,
        )
      expect(shown()).toEqual(steps)

      // Gone while the next one is sent, and back when it was too soon (07-4-5).
      post.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve
        }),
      )
      await press('시험 보내기')
      expect(dialog().querySelector('output')).toBeNull()
      expect(shown()).toEqual([])
      await act(async () =>
        answer({ error: { message: '6초 뒤에', retryAfterSeconds: 6 } }),
      )
      expect(shown()).toEqual(steps)
      // Another value: that answer was not of it.
      fill({ clientSecret: 'other' })
      expect(dialog().querySelector('output')).toBeNull()
      expect(shown()).toEqual([])
    },
  )

  it('shows a test that was sent like the other channels, without steps (07-4-8)', async () => {
    await edit()
    post.mockResolvedValueOnce({
      data: {
        hint: '받은 곳에서 [시험]이 붙은 메시지를 확인해 주세요.',
        message: '시험 메시지를 보냈습니다',
        ok: true,
        retryAfterSeconds: 0,
        stoppedAt: null,
      },
    })
    await press('시험 보내기')
    // What was left empty is tried as it is saved.
    expect(post.mock.calls[0][1].body).toMatchObject({
      channel: { naverWorks: TYPED },
      id: 5,
    })
    expect(dialog().querySelector('output')?.textContent).toBe(
      '시험 메시지를 보냈습니다받은 곳에서 [시험]이 붙은 메시지를 확인해 주세요.',
    )
    expect(dialog().querySelector('[aria-label="시험 단계"]')).toBeNull()
  })

  it('never shows the saved secrets, and keeps them when left empty (07-4-3)', async () => {
    await edit()
    for (const [name, value] of Object.entries(TYPED))
      expect(field(name).value).toBe(value)
    expect(field('clientSecret').value).toBe('')
    expect(field('clientSecret').placeholder).toBe('저장됨 · 바꿀 때만 입력')
    expect(group().textContent).toBe(
      'Private Key저장됨바꾸기바꿀 때만 새 파일을 올립니다.',
    )
    put.mockResolvedValueOnce({ data: { id: 5 } })
    await press('저장')
    expect(put.mock.calls[0]).toEqual([
      '/api/channels/{id}',
      {
        body: {
          customerId: 2,
          emailTo: [],
          isDefault: false,
          kind: 'naverWorks',
          name: '네이버웍스 운영방',
          naverWorks: TYPED,
        },
        params: { id: 5 },
      },
    ])
    expect(dialog()).toBeNull()
  })

  it('asks for both again when they cannot be read (07-9-3, 07-9-4)', async () => {
    const container = await edit({ ...works, secretLost: true })
    expect(container.querySelector('tbody')?.textContent).toContain(
      '보낼 수 없음 · 인증 값을 읽지 못함',
    )
    expect(messageOf(field('clientSecret'))).toBe(
      '저장한 Client Secret을 읽지 못했습니다. 다시 넣어 주세요.',
    )
    expect(messageOf(zone())).toBe(
      '저장한 Private Key를 읽지 못했습니다. 파일을 다시 올려 주세요.',
    )
    expect(document.activeElement).toBe(field('clientSecret'))
    // One at a time: the other still has to be put right.
    fill({ clientSecret: 's3cret' })
    expect(messageOf(field('clientSecret'))).toBeUndefined()
    expect(messageOf(zone())).toContain('저장한 Private Key를')
    await press('저장')
    expect(put).not.toHaveBeenCalled()
    expect(messageOf(zone())).toBe('Private Key 파일을 올려 주세요')
    expect(document.activeElement).toBe(zone())
  })

  it.each([
    ['받을 채널 ID를 확인해 주세요', () => field('channelId')],
    [NOT_A_KEY, () => button(dialog(), 'Private Key 바꾸기')],
  ])('puts what the server says by its box: %s', async (message, box) => {
    await edit()
    put.mockResolvedValueOnce({ error: { message } })
    await press('저장')
    expect(messageOf(box())).toBe(message)
    expect(document.activeElement).toBe(box())
  })

  it.each([
    [{ stoppedAt: 'channel' }, '시험 실패: 채널 찾기에서 멈췄습니다'],
    [{ stoppedAt: null }, '시험 실패: 네이버웍스에 연결하지 못했습니다'],
  ])('시험 of a row says where it stopped: %j', async (answer, text) => {
    serve()
    const { container } = render(await ChannelsPage())
    post.mockResolvedValueOnce({
      data: {
        message: '네이버웍스에 연결하지 못했습니다',
        ok: false,
        retryAfterSeconds: 0,
        ...answer,
      },
    })
    await act(async () => {
      fireEvent.click(button(container, '네이버웍스 운영방 시험 보내기'))
    })
    expect(document.body.textContent).toContain(text)
  })
})

describe('readKey', () => {
  it.each([
    ['a key', new File([KEY], 'a.txt'), KEY],
    ['a certificate', new File(['-----BEGIN CERTIFICATE-----'], 'a.key'), null],
    ['something big', new File([KEY, 'x'.repeat(16 * 1024)], 'a.key'), null],
    [
      'what cannot be read',
      { size: 1, text: () => Promise.reject(new Error('gone')) } as File,
      null,
    ],
  ])('%s', async (_, file, expected) => {
    expect(await readKey(file)).toBe(expected)
  })
})

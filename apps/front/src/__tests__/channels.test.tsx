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
import { revalidatePath } from 'next/cache'

const get = mock()
const post = mock()
const put = mock()
const del = mock()
const refresh = mock()

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: del, get, post, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: () => undefined,
  usePathname: () => '/channels',
  useRouter: () => ({ push: () => undefined, refresh }),
}))

const { default: ChannelsPage } = await import('@/app/(admin)/channels/page')
const { NewChannelLink } =
  await import('@/components/monitor-form/NewChannelLink')
const actions = await import('@/actions/channels')
const { lastSent } = await import('@/lib/channels')

// 2026-11-06 14:14 KST.
const NOW = new Date('2026-11-06T05:14:00Z')

const slack = {
  destination: 'https://hooks.slack.com/services/T03K…',
  id: 1,
  isDefault: true,
  kind: 'slack',
  lastSentAt: '2026-11-06T05:03:00Z',
  lastSuccess: true,
  monitorCount: 7,
  name: 'Slack #장애알림',
}
const failing = {
  destination: 'https://hooks.slack.com/services/T09Z…',
  id: 4,
  isDefault: false,
  kind: 'slack',
  lastReason: '채널을 찾을 수 없음',
  lastSentAt: '2026-11-04T02:00:00Z',
  lastSuccess: false,
  monitorCount: 2,
  name: '개발팀 Slack #dev-alert',
}
const mail = {
  destination: 'ops@devfive.kr, cto@devfive.kr',
  id: 3,
  isDefault: false,
  kind: 'email',
  lastSentAt: null,
  monitorCount: 0,
  name: '운영팀 메일',
}
const api = {
  '/api/auth/me': { username: 'admin' },
  '/api/channels': [slack, failing, mail],
  '/api/customers': [{ id: 2 }],
  '/api/settings': { smtp: null, timezone: 'Asia/Seoul' },
}

function serve(data: Record<string, unknown>) {
  get.mockImplementation(async (path: string) => ({ data: data[path] }))
}
const page = async () => render(await ChannelsPage()).container
const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll('button')].find(
    (b) =>
      b.textContent?.trim() === text || b.getAttribute('aria-label') === text,
  ) as HTMLButtonElement
const dialog = () => document.querySelector('dialog[open]') as HTMLDialogElement
const ask = () =>
  document.querySelector('dialog[role=alertdialog]') as HTMLElement
const confirm = spyOn(window, 'confirm')

let opened: { mockRestore: () => void }
let closed: { mockRestore: () => void }
beforeAll(() => setSystemTime(NOW))
afterAll(() => setSystemTime())
beforeEach(() => {
  for (const m of [get, post, put, del, refresh]) m.mockReset()
  confirm.mockReset()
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

describe('/channels (SCR-07)', () => {
  it('lists the channels with kind, 기본, monitors and the last send', async () => {
    serve(api)
    const container = await page()
    expect(container.querySelector('h1')?.textContent).toBe('알림 채널')
    expect(container.textContent).toContain('장애가 나면 알림을 받을 곳입니다.')
    const rows = [...container.querySelectorAll('tbody tr')].map((r) =>
      [...r.querySelectorAll('td')].slice(0, 5).map((td) => td.textContent),
    )
    expect(rows).toEqual([
      ['Slack #장애알림', 'Slack', '기본', '7개', '성공 · 14:03'],
      [
        '개발팀 Slack #dev-alert',
        'Slack',
        '-',
        '2개',
        '실패 · 11/04 · 채널을 찾을 수 없음',
      ],
      ['운영팀 메일', '이메일', '-', '0개', '아직 보낸 적 없음'],
    ])
  })

  it('has an empty state with 알림 채널 추가, and a failure block', async () => {
    serve({ ...api, '/api/channels': [] })
    const empty = await page()
    expect(empty.textContent).toContain('아직 알림 채널이 없습니다')
    fireEvent.click(
      button(empty.querySelector('tbody') as HTMLElement, '알림 채널 추가'),
    )
    expect(dialog()?.textContent).toContain('어디로 알림을 받을까요?')
    serve({})
    const failed = await page()
    expect(failed.querySelector('[role=alert]')?.textContent).toContain(
      '알림 채널을 불러오지 못했습니다',
    )
  })

  it('adds a 잔디 channel: try with what is typed, wait 10 seconds, save', async () => {
    serve(api)
    const container = await page()
    fireEvent.click(button(container, '알림 채널 추가'))
    expect(
      [...dialog().querySelectorAll('ul')].map((u) =>
        u.getAttribute('aria-label'),
      ),
    ).toEqual(['국내 협업 도구', '그 밖의 채널'])
    // 네이버웍스 is not offered yet (유진 12/23).
    expect(dialog().textContent).not.toContain('네이버웍스')
    fireEvent.click(
      [...dialog().querySelectorAll('button')].find((b) =>
        b.textContent?.includes('잔디'),
      ) as HTMLElement,
    )
    expect(dialog().querySelector('h2')?.textContent).toBe('잔디 알림 채널')
    expect(dialog().textContent).toContain('미리보기')
    expect(dialog().textContent).toContain('2026-11-06 14:14 (GMT+9)')
    expect(
      dialog().querySelector('a[target=_blank]')?.getAttribute('href'),
    ).toContain('support.jandi.com')
    const field = (name: string) =>
      dialog().querySelector(`[name=${name}]`) as HTMLInputElement
    fireEvent.change(field('name'), { target: { value: '잔디 운영팀' } })
    fireEvent.change(field('webhookUrl'), {
      target: { value: 'https://wh.jandi.com/connect-api/webhook/1/abc' },
    })
    post.mockResolvedValueOnce({
      data: {
        hint: 'Slack에서 채널이 지워졌거나 웹훅이 꺼졌을 수 있습니다. 주소를 확인해 주세요.',
        message: '채널을 찾을 수 없습니다 (404 channel_not_found)',
        ok: false,
        retryAfterSeconds: 10,
      },
    })
    await act(async () => {
      fireEvent.click(button(dialog(), '시험 보내기'))
    })
    expect(post.mock.calls[0]).toEqual([
      '/api/channels/try',
      {
        body: {
          channel: {
            customerId: 2,
            emailTo: [],
            isDefault: false,
            kind: 'jandi',
            name: '잔디 운영팀',
            webhookUrl: 'https://wh.jandi.com/connect-api/webhook/1/abc',
          },
        },
      },
    ])
    expect(dialog().querySelector('output')?.textContent).toBe(
      '시험 실패: 채널을 찾을 수 없습니다 (404 channel_not_found)Slack에서 채널이 지워졌거나 웹훅이 꺼졌을 수 있습니다. 주소를 확인해 주세요.',
    )
    expect(dialog().textContent).toContain('이 주소로 보내지 못했습니다')
    expect(dialog().textContent).toContain('10초 뒤에 다시 시험할 수 있습니다')
    expect(button(dialog(), '시험 보내기').disabled).toBe(true)
    // Typing a new address takes the old result away.
    fireEvent.input(field('webhookUrl'), {
      target: { value: 'https://wh.jandi.com/x' },
    })
    expect(dialog().querySelector('output')).toBeNull()
    post.mockResolvedValueOnce({ data: { id: 9 } })
    await act(async () => {
      fireEvent.click(button(dialog(), '저장'))
    })
    expect(post.mock.calls[1][0]).toBe('/api/channels')
    expect(revalidatePath).toHaveBeenCalledWith('/channels')
    expect(dialog()).toBeNull()
    expect(document.body.textContent).toContain('저장했습니다')
  })

  it('counts the wait down, and a too-soon try only shows the wait', async () => {
    serve(api)
    const container = await page()
    fireEvent.click(button(container, 'Slack #장애알림 수정'))
    post.mockResolvedValueOnce({
      data: {
        hint: '받은 곳에서 [시험]이 붙은 메시지를 확인해 주세요.',
        message: '시험 메시지를 보냈습니다',
        ok: true,
        retryAfterSeconds: 1,
      },
    })
    await act(async () => {
      fireEvent.click(button(dialog(), '시험 보내기'))
    })
    expect(post.mock.calls[0][1].body.id).toBe(1)
    expect(dialog().querySelector('output')?.textContent).toContain(
      '시험 메시지를 보냈습니다',
    )
    await act(async () => {
      // One tick of the 1-second countdown, with room for the render after it.
      await new Promise((r) => setTimeout(r, 1500))
    })
    expect(dialog().textContent).not.toContain(
      '초 뒤에 다시 시험할 수 있습니다',
    )
    post.mockResolvedValueOnce({
      error: {
        message: '6초 뒤에 다시 시험할 수 있습니다',
        retryAfterSeconds: 6,
      },
    })
    await act(async () => {
      fireEvent.click(button(dialog(), '시험 보내기'))
    })
    expect(dialog().querySelector('output')?.textContent).toContain(
      '시험 메시지를 보냈습니다',
    )
    expect(dialog().textContent).toContain('6초 뒤에 다시 시험할 수 있습니다')
  })

  it('says so when the test has no connection, and keeps what was typed', async () => {
    serve(api)
    const container = await page()
    fireEvent.click(button(container, 'Slack #장애알림 수정'))
    const name = dialog().querySelector('[name=name]') as HTMLInputElement
    name.value = '새 이름'
    fireEvent.input(name)
    post.mockRejectedValueOnce(new Error('no connection'))
    await act(async () => {
      fireEvent.click(button(dialog(), '시험 보내기'))
    })
    expect(dialog().querySelector('output')?.textContent).toContain(
      '시험을 보내지 못했습니다잠시 뒤 다시 시도해 주세요.',
    )
    expect(name.value).toBe('새 이름')
    expect(button(dialog(), '시험 보내기').disabled).toBe(false)
  })

  it('edits without showing the saved webhook, and keeps it when left empty', async () => {
    serve(api)
    const container = await page()
    fireEvent.click(button(container, 'Slack #장애알림 수정'))
    const url = dialog().querySelector('[name=webhookUrl]') as HTMLInputElement
    expect(url.value).toBe('')
    expect(url.placeholder).toBe('https://hooks.slack.com/services/T03K…')
    expect(dialog().textContent).toContain(
      '비워 두면 저장된 주소를 그대로 씁니다',
    )
    expect(
      (dialog().querySelector('[name=isDefault]') as HTMLInputElement).checked,
    ).toBe(true)
    put.mockResolvedValueOnce({ data: { id: 1 } })
    await act(async () => {
      fireEvent.click(button(dialog(), '저장'))
    })
    expect(put.mock.calls[0][1]).toEqual({
      body: {
        customerId: 2,
        emailTo: [],
        isDefault: true,
        kind: 'slack',
        name: 'Slack #장애알림',
      },
      params: { id: 1 },
    })
  })

  it('asks before closing what was typed', async () => {
    serve(api)
    const container = await page()
    fireEvent.click(button(container, '알림 채널 추가'))
    fireEvent.click(
      [...dialog().querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Slack'),
      ) as HTMLElement,
    )
    fireEvent.input(dialog().querySelector('[name=name]') as HTMLElement, {
      target: { value: 'x' },
    })
    // The 04-6 frame asks (검수 19:48), not the browser's confirm.
    fireEvent.click(button(dialog(), '닫기'))
    expect(ask()?.textContent).toBe(
      '저장하지 않고 닫을까요?닫으면 지금까지 입력한 값은 저장되지 않습니다.계속 입력닫기',
    )
    await act(async () => {
      fireEvent.click(button(ask(), '계속 입력'))
    })
    expect(ask()).toBeNull()
    expect(dialog()).not.toBeNull()
    // Esc on the question is 계속 입력 too.
    fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    await act(async () => {
      fireEvent(ask(), new Event('cancel', { cancelable: true }))
    })
    expect(dialog()).not.toBeNull()
    fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    await act(async () => {
      fireEvent.click(button(ask(), '닫기'))
    })
    expect(dialog()).toBeNull()
    // Nothing typed: 취소 and a press outside close at once.
    fireEvent.click(button(container, '알림 채널 추가'))
    fireEvent.click(
      [...dialog().querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Slack'),
      ) as HTMLElement,
    )
    fireEvent.click(button(dialog(), '취소'))
    expect(dialog()).toBeNull()
    fireEvent.click(button(container, '알림 채널 추가'))
    fireEvent.click(dialog())
    expect(dialog()).toBeNull()
    expect(confirm).not.toHaveBeenCalled()
  })

  it('needs a mail server for e-mail, sets one up and comes back', async () => {
    serve(api)
    const container = await page()
    fireEvent.click(button(container, '알림 채널 추가'))
    fireEvent.click(
      [...dialog().querySelectorAll('button')].find((b) =>
        b.textContent?.includes('이메일'),
      ) as HTMLElement,
    )
    expect(dialog().textContent).toContain('메일 서버가 아직 없습니다')
    expect(button(dialog(), '시험 보내기').disabled).toBe(true)
    fireEvent.click(button(dialog(), '메일 서버 정하기'))
    const smtp = [...document.querySelectorAll('dialog[open]')].at(
      -1,
    ) as HTMLElement
    expect(smtp.querySelector('h2')?.textContent).toBe('메일 서버 정하기')
    const field = (name: string) =>
      smtp.querySelector(`[name=${name}]`) as HTMLInputElement
    await act(async () => {
      fireEvent.click(button(smtp, '저장'))
    })
    expect(smtp.textContent).toContain('서버 주소를 넣어 주세요')
    expect(smtp.textContent).toContain('보내는 사람 메일 주소를 넣어 주세요')
    fireEvent.change(field('host'), { target: { value: 'smtp.devfive.kr' } })
    fireEvent.change(field('from'), {
      target: { value: 'Devup24 <alerts@devfive.kr>' },
    })
    fireEvent.change(field('password'), { target: { value: 'pw' } })
    put.mockResolvedValueOnce({ data: {} })
    await act(async () => {
      fireEvent.click(button(smtp, '저장'))
    })
    expect(put.mock.calls[0]).toEqual([
      '/api/settings/smtp',
      {
        body: {
          from: 'Devup24 <alerts@devfive.kr>',
          host: 'smtp.devfive.kr',
          password: 'pw',
          port: 587,
          security: 'starttls',
          username: null,
        },
      },
    ])
    expect(refresh).toHaveBeenCalled()
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1)
  })

  it('says when the mail server or the channel was not saved, and cancels', async () => {
    serve(api)
    const container = await page()
    fireEvent.click(button(container, '운영팀 메일 수정'))
    put.mockResolvedValueOnce({ error: { message: '고객을 찾을 수 없습니다' } })
    await act(async () => {
      fireEvent.click(button(dialog(), '저장'))
    })
    expect(dialog().querySelector('[role=alert]')?.textContent).toBe(
      '고객을 찾을 수 없습니다',
    )
    fireEvent.click(button(dialog(), '메일 서버 정하기'))
    const smtp = [...document.querySelectorAll('dialog[open]')].at(
      -1,
    ) as HTMLElement
    const field = (name: string) =>
      smtp.querySelector(`[name=${name}]`) as HTMLInputElement
    fireEvent.change(field('host'), { target: { value: 'smtp.devfive.kr' } })
    fireEvent.change(field('from'), { target: { value: 'alerts@devfive.kr' } })
    put.mockResolvedValueOnce({ error: {} })
    await act(async () => {
      fireEvent.click(button(smtp, '저장'))
    })
    expect(smtp.querySelector('[role=alert]')?.textContent).toBe(
      '메일 서버를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    fireEvent.input(field('host'), { target: { value: 'smtp2' } })
    fireEvent.click(button(smtp, '취소'))
    await act(async () => {
      fireEvent.click(button(ask(), '닫기'))
    })
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1)
  })

  it('shows the mail server it will use', async () => {
    serve({
      ...api,
      '/api/settings': {
        smtp: { host: 'smtp.devfive.kr', port: 587 },
        timezone: 'Asia/Seoul',
      },
    })
    const container = await page()
    fireEvent.click(button(container, '운영팀 메일 수정'))
    expect(dialog().textContent).toContain(
      '보내는 메일 서버: smtp.devfive.kr:587',
    )
    expect(dialog().querySelector('a[href="/settings"]')?.textContent).toBe(
      '설정에서 바꾸기',
    )
    expect(
      (dialog().querySelector('[name=emailTo]') as HTMLInputElement).value,
    ).toBe('ops@devfive.kr, cto@devfive.kr')
    expect(button(dialog(), '시험 보내기').disabled).toBe(false)
    // A mail-server failure: a sentence and its fix in the box; the only link to /settings
    // stays the '보내는 메일 서버' line above (명세 32:8907).
    post.mockResolvedValueOnce({
      data: {
        hint: '설정의 아이디와 비밀번호를 확인해 주세요.',
        message: '메일 서버가 로그인을 받아 주지 않았습니다',
        ok: false,
        reason: '메일 서버 로그인 실패',
        retryAfterSeconds: 10,
      },
    })
    await act(async () => {
      fireEvent.click(button(dialog(), '시험 보내기'))
    })
    const box = dialog().querySelector('output') as HTMLElement
    expect(box.textContent).toBe(
      '시험 실패: 메일 서버가 로그인을 받아 주지 않았습니다설정의 아이디와 비밀번호를 확인해 주세요.',
    )
    expect(box.querySelector('a')).toBeNull()
    expect(dialog().querySelectorAll('a[href="/settings"]')).toHaveLength(1)
  })

  it('says 시험 보내는 중… in 최근 발송 of each channel until its own answer', async () => {
    serve(api)
    const container = await page()
    const row = (name: string) =>
      [...container.querySelectorAll('tr')].find((tr) =>
        tr.textContent?.includes(name),
      ) as HTMLElement
    const card = (name: string) =>
      [...container.querySelectorAll('li')].find((li) =>
        li.textContent?.includes(name),
      ) as HTMLElement
    const first = Promise.withResolvers<object>()
    const second = Promise.withResolvers<object>()
    post.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const names = ['개발팀 Slack #dev-alert', 'Slack #장애알림']
    for (const name of names)
      await act(async () => {
        fireEvent.click(button(container, `${name} 시험 보내기`))
      })
    for (const name of names) {
      expect(row(name).textContent).toContain('시험 보내는 중…')
      expect(card(name).textContent).toContain('최근 발송시험 보내는 중…')
      const pressed = button(container, `${name} 시험 보내기`)
      expect(pressed.getAttribute('aria-busy')).toBe('true')
      expect(pressed.disabled).toBe(true)
    }
    expect(row(names[0]).textContent).not.toContain('실패 · ')
    await act(async () =>
      first.resolve({
        data: { message: '시험 메시지를 보냈습니다', ok: true },
      }),
    )
    expect(row(names[0]).textContent).not.toContain('시험 보내는 중…')
    expect(row(names[0]).textContent).toContain('실패 · ')
    expect(row(names[1]).textContent).toContain('시험 보내는 중…')
    expect(document.body.textContent).toContain(
      `${names[0]}: 시험 메시지를 보냈습니다`,
    )
    // No connection: a failure like any other, and the button is free again.
    await act(async () => second.reject(new Error('no connection')))
    expect(container.textContent).not.toContain('시험 보내는 중…')
    expect(button(container, `${names[1]} 시험 보내기`).disabled).toBe(false)
    expect(document.body.textContent).toContain(
      `${names[1]}: 시험을 보내지 못했습니다잠시 뒤 다시 시도해 주세요.`,
    )
  })

  it('tests a row and says how it went', async () => {
    serve(api)
    const container = await page()
    post.mockResolvedValueOnce({
      data: {
        message: '채널을 찾을 수 없습니다 (404 channel_not_found)',
        ok: false,
        retryAfterSeconds: 10,
      },
    })
    await act(async () => {
      fireEvent.click(button(container, '개발팀 Slack #dev-alert 시험 보내기'))
    })
    expect(post).toHaveBeenCalledWith('/api/channels/{id}/test', {
      params: { id: 4 },
    })
    expect(document.body.textContent).toContain(
      '개발팀 Slack #dev-alert: 시험 실패채널을 찾을 수 없습니다 (404 channel_not_found)',
    )
    // A failure toast stays until its ✕.
    const toast = [...document.querySelectorAll('output')].find((o) =>
      o.textContent?.includes('시험 실패'),
    ) as HTMLElement
    fireEvent.click(toast.querySelector('button') as HTMLElement)
    expect(document.body.textContent).not.toContain('시험 실패')
    post.mockResolvedValueOnce({
      error: {
        message: '4초 뒤에 다시 시험할 수 있습니다',
        retryAfterSeconds: 4,
      },
    })
    await act(async () => {
      fireEvent.click(button(container, '개발팀 Slack #dev-alert 시험 보내기'))
    })
    expect(document.body.textContent).toContain(
      '개발팀 Slack #dev-alert: 4초 뒤에 다시 시험할 수 있습니다',
    )
    // Refused without a word why: the same as no connection.
    post.mockResolvedValueOnce({})
    await act(async () => {
      fireEvent.click(button(container, '개발팀 Slack #dev-alert 시험 보내기'))
    })
    expect(document.body.textContent).toContain(
      '개발팀 Slack #dev-alert: 시험을 보내지 못했습니다잠시 뒤 다시 시도해 주세요.',
    )
    expect(document.body.textContent).not.toContain('시험 실패')
    post.mockResolvedValueOnce({
      data: {
        message: '시험 메시지를 보냈습니다',
        ok: true,
        retryAfterSeconds: 10,
      },
    })
    await act(async () => {
      fireEvent.click(button(container, 'Slack #장애알림 시험 보내기'))
    })
    expect(document.body.textContent).toContain('시험 메시지를 보냈습니다')
  })

  it('folds 시험 · 수정 · 삭제 into ⋯ under 1280 (검수 02:51)', async () => {
    serve({ ...api, '/api/channels/{id}/monitors': [] })
    const container = await page()
    const pick = async (label: string) => {
      fireEvent.click(button(container, '‘Slack #장애알림’ 더 보기'))
      const item = [
        ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
      ].find((m) => m.textContent === label) as HTMLElement
      await act(async () => {
        fireEvent.click(item)
      })
    }
    post.mockResolvedValueOnce({
      data: {
        message: '시험 메시지를 보냈습니다',
        ok: true,
        retryAfterSeconds: 10,
      },
    })
    await pick('시험')
    expect(post).toHaveBeenCalledWith('/api/channels/{id}/test', {
      params: { id: 1 },
    })
    await pick('수정')
    expect(dialog().querySelector('h2')?.textContent).toContain('Slack')
    fireEvent.click(button(dialog(), '닫기'))
    await pick('삭제')
    expect(dialog().querySelector('h2')?.textContent).toBe(
      '‘Slack #장애알림’ 채널을 삭제할까요?',
    )
  })

  it('shows a card a channel under 768, its actions in a sheet (명세 32:26393)', async () => {
    serve({ ...api, '/api/channels/{id}/monitors': [] })
    const container = await page()
    // What the card shows: without its ⋯ and the sheet behind it.
    const cards = [
      ...container.querySelectorAll('ul[aria-label="알림 채널"] > li'),
    ].map((li) => {
      const card = li.cloneNode(true) as HTMLElement
      for (const hidden of card.querySelectorAll('button, dialog'))
        hidden.remove()
      return card.textContent
    })
    expect(cards).toEqual([
      'Slack #장애알림기본Slack연결된 감시7개최근 발송성공 · 14:03',
      '개발팀 Slack #dev-alertSlack연결된 감시2개최근 발송실패 · 11/04 · 채널을 찾을 수 없음',
      '운영팀 메일이메일연결된 감시0개최근 발송아직 보낸 적 없음',
    ])
    const pick = async (label: string) => {
      const list = container.querySelector('ul[aria-label="알림 채널"]')
      fireEvent.click(button(list as HTMLElement, '‘운영팀 메일’ 더 보기'))
      expect(dialog().getAttribute('aria-label')).toBe('‘운영팀 메일’ 메뉴')
      await act(async () => {
        fireEvent.click(button(dialog(), label))
      })
    }
    post.mockResolvedValueOnce({
      data: {
        message: '시험 메시지를 보냈습니다',
        ok: true,
        retryAfterSeconds: 10,
      },
    })
    await pick('시험')
    expect(post).toHaveBeenCalledWith('/api/channels/{id}/test', {
      params: { id: 3 },
    })
    await pick('수정')
    expect(dialog().querySelector('h2')?.textContent).toContain('메일')
    fireEvent.click(button(dialog(), '닫기'))
    await pick('삭제')
    expect(dialog().querySelector('h2')?.textContent).toBe(
      '‘운영팀 메일’ 채널을 삭제할까요?',
    )
  })

  it('lists the monitors of a channel', async () => {
    serve({
      ...api,
      '/api/channels/{id}/monitors': [
        { id: 5, name: '예약 신청 페이지', onlyChannel: true },
      ],
    })
    const container = await page()
    await act(async () => {
      fireEvent.click(
        button(
          container,
          '개발팀 Slack #dev-alert 채널로 알림을 받는 감시 대상 2개 보기',
        ),
      )
    })
    expect(dialog().querySelector('h2')?.textContent).toBe(
      '‘개발팀 Slack #dev-alert’ 채널로 알림을 받는 감시 대상',
    )
    expect(dialog().querySelector('a[href="/monitors/5"]')?.textContent).toBe(
      '예약 신청 페이지',
    )
  })

  it('warns which monitors lose their only channel before deleting (07-6)', async () => {
    serve({
      ...api,
      '/api/channels/{id}/monitors': [
        { id: 5, name: '예약 신청 페이지', onlyChannel: true },
        { id: 6, name: '사내 위키', onlyChannel: false },
      ],
    })
    const container = await page()
    await act(async () => {
      fireEvent.click(button(container, '개발팀 Slack #dev-alert 삭제'))
    })
    expect(dialog().querySelector('h2')?.textContent).toBe(
      '‘개발팀 Slack #dev-alert’ 채널을 삭제할까요?',
    )
    expect(dialog().textContent).toContain(
      '감시 대상 2개가 이 채널로 알림을 받고 있습니다.',
    )
    expect(dialog().textContent).toContain(
      '그중 1개는 알림을 받을 곳이 없어집니다',
    )
    expect(dialog().textContent).toContain(
      '예약 신청 페이지 · 삭제 뒤 다른 채널을 연결해 주세요.',
    )
    del.mockResolvedValueOnce({ data: { id: 4 } })
    await act(async () => {
      fireEvent.click(button(dialog(), '삭제'))
    })
    expect(del).toHaveBeenCalledWith('/api/channels/{id}', {
      params: { id: 4 },
    })
    expect(document.body.textContent).toContain('삭제했습니다')
  })

  it('says when deleting or listing failed', async () => {
    serve(api)
    const container = await page()
    await act(async () => {
      fireEvent.click(
        button(container, '운영팀 메일 채널로 알림을 받는 감시 대상 0개 보기'),
      )
    })
    expect(dialog().textContent).toContain('감시 대상을 불러오지 못했습니다')
    fireEvent.click(button(dialog(), '닫기'))
    await act(async () => {
      fireEvent.click(button(container, '운영팀 메일 삭제'))
    })
    expect(dialog().textContent).toContain('감시 대상을 확인하지 못했습니다')
    del.mockResolvedValueOnce({ error: {} })
    await act(async () => {
      fireEvent.click(button(dialog(), '삭제'))
    })
    expect(document.body.textContent).toContain('삭제하지 못했습니다')
  })
})

describe('channel actions', () => {
  const form = (fields: Record<string, string>) => {
    const data = new FormData()
    for (const [k, v] of Object.entries(fields)) data.set(k, v)
    return data
  }
  const start = { errors: {}, message: null, saved: 0 }

  it('checks the fields before asking the API', async () => {
    expect(
      (await actions.saveChannel(start, form({ kind: 'slack', name: '' })))
        .errors,
    ).toEqual({
      name: '채널 이름을 넣어 주세요',
      webhookUrl: '웹훅 주소를 넣어 주세요',
    })
    expect(
      (
        await actions.saveChannel(
          start,
          form({
            kind: 'slack',
            name: '가'.repeat(101),
            webhookUrl: 'http://x',
          }),
        )
      ).errors,
    ).toEqual({
      name: '채널 이름은 100자까지 쓸 수 있습니다',
      webhookUrl: '웹훅 주소는 https://로 시작합니다',
    })
    expect(
      (
        await actions.saveChannel(
          start,
          form({ emailTo: '', kind: 'email', name: 'm' }),
        )
      ).errors,
    ).toEqual({
      emailTo: '받는 주소를 넣어 주세요',
    })
    expect(
      (
        await actions.saveChannel(
          start,
          form({ emailTo: 'ops@devfive', kind: 'email', name: 'm' }),
        )
      ).errors,
    ).toEqual({ emailTo: '메일 주소를 확인해 주세요' })
    expect(post).not.toHaveBeenCalled()
    expect(await actions.tryChannel(form({ kind: 'slack', name: '' }))).toEqual(
      {
        message: '채널 이름을 넣어 주세요',
        ok: false,
        wait: 0,
      },
    )
  })

  it('puts the API refusal under its field or above the form', async () => {
    const ok = form({
      customerId: '1',
      kind: 'slack',
      name: 'a',
      webhookUrl: 'https://h.kr/x',
    })
    post.mockResolvedValueOnce({
      error: { message: '웹훅 주소를 입력해 주세요' },
    })
    expect((await actions.saveChannel(start, ok)).errors).toEqual({
      webhookUrl: '웹훅 주소를 입력해 주세요',
    })
    post.mockResolvedValueOnce({
      error: { message: '받는 메일 주소를 확인해 주세요' },
    })
    expect((await actions.saveChannel(start, ok)).errors).toEqual({
      emailTo: '받는 메일 주소를 확인해 주세요',
    })
    post.mockResolvedValueOnce({
      error: { message: '고객을 찾을 수 없습니다' },
    })
    expect((await actions.saveChannel(start, ok)).message).toBe(
      '고객을 찾을 수 없습니다',
    )
    post.mockResolvedValueOnce({ error: { message: 'length is lower than 1' } })
    expect((await actions.saveChannel(start, ok)).message).toBe(
      '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    post.mockResolvedValueOnce({})
    expect((await actions.tryChannel(ok)).message).toBe(
      '시험을 보내지 못했습니다',
    )
    post.mockResolvedValueOnce({})
    expect((await actions.testChannel(3)).message).toBe(
      '시험을 보내지 못했습니다',
    )
  })

  it('saves a mail server, keeping the saved password when none is typed', async () => {
    const smtpStart = { errors: {}, message: null, saved: 0 }
    expect(
      (
        await actions.saveSmtp(
          smtpStart,
          form({ from: 'a@b.kr', host: 'h', port: '70000' }),
        )
      ).errors,
    ).toEqual({ port: '포트는 1~65535 사이의 숫자로 넣어 주세요' })
    put.mockResolvedValueOnce({ data: {} })
    await actions.saveSmtp(
      smtpStart,
      form({
        from: 'a@b.kr',
        host: 'h',
        port: '465',
        security: 'tls',
        username: 'u',
      }),
    )
    expect(put.mock.calls[0][1].body).toEqual({
      from: 'a@b.kr',
      host: 'h',
      port: 465,
      security: 'tls',
      username: 'u',
    })
    put.mockResolvedValueOnce({ error: {} })
    expect(
      (
        await actions.saveSmtp(
          smtpStart,
          form({ from: 'a@b.kr', host: 'h', port: '25' }),
        )
      ).message,
    ).toBe('메일 서버를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
  })

  it.each([
    ['slack', '보낼 수 없음 · 웹훅 주소를 읽지 못함'],
    ['email', '보낼 수 없음 · 메일 비밀번호를 읽지 못함'],
    ['webhook', '보낼 수 없음 · 받을 주소를 읽지 못함'],
  ])('says a %s channel cannot send (07-9)', async (kind, said) => {
    const c = { ...slack, destination: '', kind, secretLost: true }
    serve({ ...api, '/api/channels': [c] })
    // In the table and on the card.
    expect((await page()).textContent?.split(said)).toHaveLength(3)
  })

  it.each([
    ['slack', '웹훅 주소가', 'webhookUrl'],
    ['naverWorks', '인증 값이', 'clientSecret'],
    ['webhook', '받을 주소가', 'webhookUrl'],
  ])(
    'a %s channel that a 설정 파일 left empty says so',
    async (kind, what, box) => {
      const c = {
        ...slack,
        destination: '',
        id: 7,
        kind,
        secretEmpty: true,
        secretLost: true,
      }
      serve({ ...api, '/api/channels': [c] })
      const { container } = render(
        await ChannelsPage({ searchParams: Promise.resolve({ edit: '7' }) }),
      )
      expect(container.textContent).toContain(
        `보낼 수 없음 · ${what} 비어 있음`,
      )
      expect(dialog().textContent).toContain(
        '가져온 설정에 값이 없습니다. 다시 넣어 주세요.',
      )
      expect(document.activeElement?.getAttribute('name')).toBe(box)
    },
  )

  it('opens the window of /channels?edit=, another customer’s too, asking for the webhook (07-9-2)', async () => {
    const lost = {
      ...slack,
      customerId: 9,
      destination: '',
      id: 7,
      name: '잔디 운영팀',
      secretLost: true,
    }
    get.mockImplementation(async (path: string, o?: { query?: object }) => ({
      data:
        path === '/api/channels'
          ? Object.keys(o?.query ?? {}).length
            ? [slack]
            : [slack, lost]
          : api[path as keyof typeof api],
    }))
    render(await ChannelsPage({ searchParams: Promise.resolve({ edit: '7' }) }))
    const box = dialog().querySelector('[name=webhookUrl]') as HTMLInputElement
    expect(dialog().textContent).toContain('잔디 운영팀')
    expect(dialog().textContent).toContain(
      '저장한 웹훅 주소를 읽지 못했습니다. 다시 넣어 주세요.',
    )
    expect(document.activeElement).toBe(box)
    await act(async () => {
      fireEvent.input(box, { target: { value: 'https://hooks.slack.com/x' } })
    })
    expect(dialog().textContent).not.toContain('읽지 못했습니다')
  })

  it('writes the last send', () => {
    expect(
      lastSent(
        {
          ...mail,
          kind: 'email',
          lastSentAt: '2026-11-06T01:00:00Z',
          lastSuccess: false,
        } as never,
        'Asia/Seoul',
        NOW,
      ),
    ).toBe('실패 · 10:00 · 보내지 못함')
  })
})

describe('전체 보기 (07-2-3, 07-2-4-M)', () => {
  const two = [
    { id: 2, monitorCount: 7, name: '기본' },
    { id: 5, monitorCount: 0, name: '가나다 복지관' },
  ]
  const every = {
    ...api,
    '/api/channels': [
      { ...slack, customerId: 2 },
      { ...mail, customerId: 5 },
    ],
    '/api/customers': two,
  }
  const address = spyOn(window.history, 'replaceState')
  const open = async (query: { new?: string; customer?: string } = {}) => {
    serve(every)
    return render(await ChannelsPage({ searchParams: Promise.resolve(query) }))
      .container
  }
  const press = (el: HTMLElement) =>
    act(async () => {
      fireEvent.click(el)
    })

  it('asks whose the new channel is, then names it on every window', async () => {
    const container = await open()
    expect(
      [...container.querySelectorAll('li')].map((li) =>
        li.textContent?.includes('Slack · 기본'),
      ),
    ).toEqual([true, false])
    await press(button(container, '알림 채널 추가'))
    expect(dialog().textContent).toContain('어느 고객에 추가할까요?')
    await press(
      dialog().querySelector('input[type=radio][value="5"]') as HTMLElement,
    )
    await press(button(dialog(), '다음'))
    expect(address.mock.lastCall?.[2]).toBe('/channels?new=1&customer=5')
    const named = '가나다 복지관이 고객의 알림 채널로 추가합니다.'
    expect(dialog().textContent).toContain('어디로 알림을 받을까요?')
    expect(dialog().textContent).toContain(named)
    await press(
      [...dialog().querySelectorAll('button')].find((b) =>
        b.textContent?.includes('잔디'),
      ) as HTMLElement,
    )
    expect(dialog().textContent).toContain(named)
    expect(
      dialog().querySelector<HTMLInputElement>('[name=customerId]')?.value,
    ).toBe('5')
    await press(button(dialog(), '취소'))
    expect(address.mock.lastCall?.[2]).toBe('/channels')
    // The next one asks again.
    await press(button(container, '알림 채널 추가'))
    expect(dialog().textContent).toContain('어느 고객에 추가할까요?')
  })

  it.each([
    ['a customer', '5', '어디로 알림을 받을까요?'],
    ['none', undefined, '어느 고객에 추가할까요?'],
    ['one that is gone', '9', '어느 고객에 추가할까요?'],
  ])('/channels?new=1 with %s', async (_, customer, title) => {
    await open({ customer, new: '1' })
    expect(dialog().querySelector('h2')?.textContent).toBe(title)
  })

  it('keeps a saved channel with its customer', async () => {
    const container = await open()
    await press(button(container, '운영팀 메일 수정'))
    expect(
      dialog().querySelector<HTMLInputElement>('[name=customerId]')?.value,
    ).toBe('5')
    expect(dialog().textContent).not.toContain('이 고객의 알림 채널로')
  })
})

describe('[알림 채널 새로 만들기 ↗] from 05', () => {
  it('opens 종류 고르기 at once on /channels?new=1', async () => {
    serve(api)
    render(await ChannelsPage({ searchParams: Promise.resolve({ new: '1' }) }))
    expect(dialog()?.textContent).toContain('어디로 알림을 받을까요?')
  })

  it('opens a new tab with ↗ and loads the list again on coming back', () => {
    const { container, unmount } = render(<NewChannelLink customerId={2} />)
    const link = container.querySelector('a') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/channels?new=1&customer=2')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.querySelector('[style*="arrow-up-right"]')).not.toBeNull()
    // Coming back without having gone does nothing.
    window.dispatchEvent(new Event('focus'))
    expect(refresh).not.toHaveBeenCalled()
    link.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(link)
    const state = (v: string) =>
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => v,
      })
    state('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(refresh).not.toHaveBeenCalled()
    state('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(refresh).toHaveBeenCalledTimes(1)
    // Once only per trip.
    window.dispatchEvent(new Event('focus'))
    expect(refresh).toHaveBeenCalledTimes(1)
    delete (document as { visibilityState?: string }).visibilityState
    unmount()
  })
})

describe('where the windows open (명세 32:26390)', () => {
  const press = (el: HTMLElement) =>
    act(async () => {
      fireEvent.click(el)
    })
  const last = () =>
    [...document.querySelectorAll('dialog[open]')].at(-1) as HTMLDialogElement
  const row = (name: string) =>
    [...last().querySelectorAll('button')].find((b) =>
      b.textContent?.startsWith(name),
    ) as HTMLButtonElement
  const lost = { ...slack, destination: '', secretLost: true }

  it.each<[string, string[], string]>([
    ['종류 고르기', ['알림 채널 추가'], '어디로 알림을 받을까요?'],
    ['a new channel', ['알림 채널 추가', '잔디'], '잔디 알림 채널'],
    ['a new 웹훅', ['알림 채널 추가', '웹훅'], '웹훅 알림 채널'],
    ['[수정] of the list', ['운영팀 메일 수정'], '운영팀 메일'],
    ['메일 서버', ['운영팀 메일 수정', '메일 서버 정하기'], '메일 서버 정하기'],
  ])('%s: on its title, not on ✕', async (_, path, title) => {
    serve(api)
    const container = await page()
    for (const step of path) {
      const root = document.querySelector('dialog[open]') ? last() : container
      await press(button(root, step) ?? row(step))
    }
    expect(document.activeElement?.tagName).toBe('H2')
    expect(document.activeElement?.textContent).toBe(title)
    expect(last().contains(document.activeElement)).toBe(true)
  })

  it.each(['slack', 'jandi', 'webhook'])(
    '%s whose address is lost: on the field to fill again',
    async (kind) => {
      serve({ ...api, '/api/channels': [{ ...lost, kind }] })
      const container = await page()
      await press(button(container, 'Slack #장애알림 수정'))
      expect(document.activeElement?.getAttribute('name')).toBe('webhookUrl')
    },
  )
})

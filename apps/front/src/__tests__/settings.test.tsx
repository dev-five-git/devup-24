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
import { revalidatePath } from 'next/cache'

const get = mock()
const put = mock()

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ get, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/settings',
  useRouter: () => ({ push: mock(), refresh: mock() }),
}))

const { default: SettingsPage } = await import('@/app/(admin)/settings/page')
const { retentionError } = await import('@/lib/retention')

const SMTP = {
  from: 'Devup24 <alerts@devfive.kr>',
  hasPassword: true,
  host: 'smtp.devfive.kr',
  port: 587,
  security: 'starttls',
  username: 'alerts',
}
function serve(settings: unknown, me: unknown = { username: 'admin' }) {
  get.mockImplementation(async (path: string) => ({
    data: {
      '/api/auth/me': me,
      '/api/settings': settings,
      '/api/system/update': settings && {
        available: false,
        checkedAt: null,
        enabled: true,
        error: null,
        latest: null,
      },
    }[path],
  }))
}
const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim()
const button = (label: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].find(
    (b) => b.textContent === label && !b.closest('dialog:not([open])'),
  ) as HTMLButtonElement
const ask = () =>
  document.querySelector('dialog[role=alertdialog][open]') as HTMLElement
const field = (name: string) =>
  document.querySelector(`[name=${name}], #${name}`) as HTMLInputElement
// FormCard: the card holds a title block (h3 + line) and the fields.
const card = (title: string) =>
  [...document.querySelectorAll('main h3')].find((h) => h.textContent === title)
    ?.parentElement?.parentElement as HTMLElement
const toasts = () =>
  [...document.querySelectorAll('output')].map((o) => o.textContent).join('|')

let opened: ReturnType<typeof spyOn>
let closed: ReturnType<typeof spyOn>
beforeEach(() => {
  for (const m of [get, put]) m.mockReset()
  ;(revalidatePath as ReturnType<typeof mock>).mockClear()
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

describe('/settings 설정', () => {
  it('shows the saved mail server without its password, and the retention', async () => {
    serve({ retentionDays: 90, smtp: SMTP, timezone: 'Asia/Seoul' })
    render(await SettingsPage())
    expect(text(document.querySelector('h1'))).toBe('설정')
    expect(
      [...document.querySelectorAll('main h3')].map((h) => h.textContent),
    ).toEqual([
      '외부 접속 주소',
      '메일 서버 (SMTP)',
      '기록 보관 기간',
      '새 버전 확인',
    ])
    const main = text(document.querySelector('main'))
    expect(main).toContain(
      '메일 알림을 보낼 때 씁니다. 모든 메일 채널이 이 서버 하나를 함께 씁니다.',
    )
    expect(main).toContain(
      '보내기 시험은 이메일 알림 채널의 [시험 보내기]로 합니다.',
    )
    expect(main).toContain(
      '기간이 지난 확인 기록은 한 시간마다 지웁니다. 이벤트는 1년, 알림 발송 기록은 2년 동안 남깁니다.',
    )
    expect(field('host').value).toBe('smtp.devfive.kr')
    expect(field('port').value).toBe('587')
    expect(field('username').value).toBe('alerts')
    expect(field('from').value).toBe('Devup24 <alerts@devfive.kr>')
    expect(field('password').value).toBe('')
    expect(field('password').placeholder).toBe('저장됨 · 바꿀 때만 입력')
    // Same line saved or not (07-3-4); the placeholder tells an empty field keeps it.
    expect(main).toContain('저장한 비밀번호는 다시 보이지 않습니다')
    expect(field('retention-days').value).toBe('90')
    const days = document.querySelector('label[for="retention-days"]')
    expect(text(days?.parentElement)).toBe(
      '확인 기록 보관 기간일7 ~ 730일 · 기본 90일',
    )
  })

  it('asks for a password it cannot read any more, until one is typed (13-9)', async () => {
    serve({
      retentionDays: 90,
      smtp: { ...SMTP, hasPassword: false, passwordLost: true },
    })
    const { container } = render(
      await SettingsPage({
        searchParams: Promise.resolve({ focus: 'password' }),
      }),
    )
    const said = '저장한 비밀번호를 읽지 못했습니다. 다시 넣어 주세요.'
    const box = container.querySelector('[name=password]') as HTMLInputElement
    expect(container.textContent).toContain(said)
    expect(document.activeElement).toBe(box)
    await act(async () => {
      fireEvent.input(box, { target: { value: 'new' } })
    })
    expect(container.textContent).not.toContain(said)
  })

  it('starts empty when nothing is saved yet', async () => {
    serve(undefined, undefined)
    render(await SettingsPage())
    expect(field('host').value).toBe('')
    expect(field('host').placeholder).toBe('예: smtp.gmail.com')
    expect(field('port').value).toBe('587')
    expect(field('username').value).toBe('')
    expect(field('password').placeholder).toBe('')
    expect(text(document.querySelector('main'))).toContain(
      '저장한 비밀번호는 다시 보이지 않습니다',
    )
    expect(field('retention-days').value).toBe('90')
  })
})

describe('메일 서버 card', () => {
  async function submit() {
    await act(async () => {
      fireEvent.click(button('저장', card('메일 서버 (SMTP)')))
    })
  }

  it('keeps what was typed after an error, then saves the same values', async () => {
    serve({ retentionDays: 90, smtp: SMTP })
    render(await SettingsPage())
    fireEvent.change(field('port'), { target: { value: '99999' } })
    await submit()
    expect(put).not.toHaveBeenCalled()
    expect(text(document.querySelector('main'))).toContain(
      '포트는 1~65535 사이의 숫자로 넣어 주세요',
    )
    expect(field('port').value).toBe('99999')
    expect(field('host').value).toBe('smtp.devfive.kr')

    put.mockResolvedValueOnce({ error: {} })
    fireEvent.change(field('port'), { target: { value: '2525' } })
    await submit()
    expect(text(document.querySelector('main [role=alert]'))).toBe(
      '메일 서버를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    expect(field('port').value).toBe('2525')
    expect(toasts()).not.toContain('저장했습니다')

    put.mockResolvedValueOnce({ data: {} })
    await submit()
    // An empty password field keeps the saved one: it is not sent.
    expect(put).toHaveBeenLastCalledWith('/api/settings/smtp', {
      body: {
        from: 'Devup24 <alerts@devfive.kr>',
        host: 'smtp.devfive.kr',
        port: 2525,
        security: 'starttls',
        username: 'alerts',
      },
    })
    expect(toasts()).toContain('저장했습니다')
    expect(field('port').value).toBe('2525')
  })
})

describe('확인 기록 보관 기간 card', () => {
  async function save() {
    await act(async () => {
      fireEvent.click(button('저장', card('기록 보관 기간')))
    })
  }
  function type(value: string) {
    fireEvent.change(field('retention-days'), { target: { value } })
  }

  it('refuses days out of 7~730 under the field and focuses it', async () => {
    serve({ retentionDays: 90, smtp: null })
    render(await SettingsPage())
    type('3')
    await save()
    expect(put).not.toHaveBeenCalled()
    expect(text(document.querySelector('main'))).toContain(
      '7~730 사이의 숫자로 넣어 주세요',
    )
    expect(field('retention-days').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(field('retention-days'))
    // Typing again clears it.
    type('31')
    expect(field('retention-days').getAttribute('aria-invalid')).not.toBe(
      'true',
    )
  })

  it('asks before making it shorter, saves longer without asking', async () => {
    serve({ retentionDays: 90, smtp: null })
    render(await SettingsPage())
    type('30')
    await save()
    expect(text(ask())).toBe(
      '보관 기간을 90일에서 30일로 줄일까요?30일보다 오래된 확인 기록은 한 시간 안에 지워지고 되돌릴 수 없습니다.취소줄이기',
    )
    await act(async () => {
      fireEvent.click(button('취소', ask()))
    })
    expect(put).not.toHaveBeenCalled()

    put.mockResolvedValueOnce({ error: {} })
    await save()
    await act(async () => {
      fireEvent.click(button('줄이기', ask()))
    })
    expect(put).toHaveBeenLastCalledWith('/api/settings/retention', {
      body: { checkDays: 30 },
    })
    expect(text(card('기록 보관 기간').querySelector('[role=alert]'))).toBe(
      '보관 기간을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )

    put.mockResolvedValueOnce({ data: {} })
    await save()
    await act(async () => {
      fireEvent.click(button('줄이기', ask()))
    })
    expect(revalidatePath).toHaveBeenCalledWith('/settings')
    expect(card('기록 보관 기간').querySelector('[role=alert]')).toBeNull()
    expect(toasts()).toContain('저장했습니다')

    // 30 is now the saved value: going up to 365 does not ask.
    put.mockResolvedValueOnce({ data: {} })
    type('365')
    await save()
    expect(ask()).toBeNull()
    expect(put).toHaveBeenLastCalledWith('/api/settings/retention', {
      body: { checkDays: 365 },
    })
  })
})

describe('retentionError', () => {
  it('takes whole days from 7 to 730', () => {
    for (const ok of ['7', '90', ' 730 ']) expect(retentionError(ok)).toBeNull()
    for (const bad of ['6', '731', '', '30.5', '-7', '삼십'])
      expect(retentionError(bad)).toBe('7~730 사이의 숫자로 넣어 주세요')
  })
})

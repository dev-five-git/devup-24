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
const post = mock()
const put = mock()

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ get, post, put }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/settings/security',
  useRouter: () => ({ push: mock(), refresh: mock() }),
}))

const { default: SecurityPage } =
  await import('@/app/(admin)/settings/security/page')
const { twoFactorError } = await import('@/actions/two-factor-state')
const { TwoFactorCard } =
  await import('@/components/pages/settings/security/TwoFactorCard')

const CODES = ['2x3h-4qs7', 'x9m2-7tr4']
const status = (over: object = {}) => ({
  enabled: true,
  enabledAt: '2026-11-06T03:00:00Z',
  recoveryCodesLeft: 7,
  secretLost: false,
  ...over,
})
const OFF = status({ enabled: false, enabledAt: null, recoveryCodesLeft: 0 })
const event = (id: number, kind: string, more: object = {}) => ({
  id: String(id),
  kind,
  occurredAt: '2026-11-06T04:02:00Z',
  ...more,
})

const button = (label: string) =>
  [...document.querySelectorAll('button')].findLast(
    (b) => b.textContent === label && !b.closest('dialog:not([open])'),
  ) as HTMLButtonElement
const press = (label: string) =>
  act(async () => {
    fireEvent.click(button(label))
  })
const open = () =>
  [...document.querySelectorAll('dialog[open]')].at(-1) as
    HTMLDialogElement | undefined
const field = (name: string) =>
  open()?.querySelector(`[name=${name}]`) as HTMLInputElement
const type = (name: string, value: string) =>
  act(async () => {
    fireEvent.input(field(name), { target: { value } })
  })
const card = (over: object = {}) =>
  render(
    <TwoFactorCard
      status={{ ...status(), ...over }}
      timezone="Asia/Seoul"
      username="admin"
    />,
  )

let shown: ReturnType<typeof spyOn>
let closed: ReturnType<typeof spyOn>
beforeEach(() => {
  for (const m of [get, post, put]) m.mockReset()
  ;(revalidatePath as ReturnType<typeof mock>).mockClear()
  shown = spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(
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
  shown.mockRestore()
  closed.mockRestore()
})

describe('/settings/security 보안', () => {
  const serve = (events: unknown, twoFactor: unknown = status()) =>
    get.mockImplementation(async (path: string) => ({
      data: {
        '/api/auth/events': events,
        '/api/auth/me': { username: 'admin' },
        '/api/settings': { timezone: 'Asia/Seoul' },
        '/api/two-factor': twoFactor,
      }[path],
    }))
  const page = async (more?: string) =>
    render(
      await SecurityPage(
        more ? { searchParams: Promise.resolve({ more }) } : {},
      ),
    ).container

  it('shows the password, 2단계 인증 and what happened to the account', async () => {
    serve([
      event(1, 'success', { address: '211.45.xx.xx', note: '2단계 인증 통과' }),
      event(2, 'failed', { note: '비밀번호 틀림 (1/5)' }),
      event(3, 'locked'),
      event(4, 'addressBlocked'),
      event(5, 'passwordChanged'),
      event(6, 'twoFactorOn'),
      event(7, 'twoFactorOff'),
      event(8, 'recoveryCodesRenewed'),
      event(9, 'apiKeyIssued', { note: '배포 자동화 · 데브파이브(사내)' }),
      event(10, 'apiKeyOff'),
      event(11, 'apiKeyOn'),
      event(12, 'apiKeyDeleted'),
      event(13, 'apiKeyRefused'),
    ])
    const container = await page()
    expect(get).toHaveBeenCalledWith('/api/auth/events', {
      query: { limit: 51 },
    })
    expect(
      [...container.querySelectorAll('nav[aria-label=설정] a')].map((a) => [
        a.textContent,
        a.getAttribute('href'),
        a.getAttribute('aria-current'),
      ]),
    ).toEqual([
      ['일반', '/settings', null],
      ['보안', '/settings/security', 'page'],
      ['데이터', '/settings/data', null],
      ['설정 파일', '/settings/config', null],
    ])
    const rows = [...container.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((td) => td.textContent),
    )
    expect(rows).toEqual([
      ['11/06 13:02', '로그인', '211.45.xx.xx', '2단계 인증 통과'],
      ['11/06 13:02', '로그인 실패', '-', '비밀번호 틀림 (1/5)'],
      ['11/06 13:02', '로그인 잠김', '-', '-'],
      ['11/06 13:02', '접속 막힘', '-', '-'],
      ['11/06 13:02', '비밀번호 바꿈', '-', '-'],
      ['11/06 13:02', '2단계 인증 켬', '-', '-'],
      ['11/06 13:02', '2단계 인증 끔', '-', '-'],
      ['11/06 13:02', '복구 코드 받음', '-', '-'],
      ['11/06 13:02', 'API 키 발급', '-', '배포 자동화 · 데브파이브(사내)'],
      ['11/06 13:02', 'API 키 끔', '-', '-'],
      ['11/06 13:02', 'API 키 켬', '-', '-'],
      ['11/06 13:02', 'API 키 삭제', '-', '-'],
      ['11/06 13:02', 'API 키 권한 없음', '-', '-'],
    ])
    expect(
      container.querySelectorAll('ul[aria-labelledby=login-events-title] li'),
    ).toHaveLength(13)
    expect(container.textContent).not.toContain('더 보기')
  })

  it('shows 50 more at a time', async () => {
    serve(Array.from({ length: 101 }, (_, i) => event(i, 'success')))
    const container = await page('2')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(100)
    expect(
      container.querySelector('a[href*="more="]')?.getAttribute('href'),
    ).toBe('/settings/security?more=3')
  })

  it.each([
    ['nothing yet', [], '아직 기록이 없습니다. 다음 로그인부터 남습니다.'],
    ['nothing loaded', undefined, '보안 기록을 불러오지 못했습니다'],
  ])('says when there is %s', async (_, events, says) => {
    serve(events, null)
    const container = await page()
    expect(container.textContent).toContain(says)
    expect(container.textContent).not.toContain('복구 코드')
  })

  it('changes the password in the window of the account menu', async () => {
    get.mockResolvedValue({})
    await page()
    await press('비밀번호 바꾸기')
    expect(document.activeElement).toBe(field('currentPassword'))
    put.mockResolvedValue({ data: {} })
    await type('currentPassword', 'devup24-pass!')
    await type('newPassword', 'devup24-pass!!')
    await type('confirmPassword', 'devup24-pass!!')
    await act(async () => {
      fireEvent.submit(open()?.querySelector('form') as HTMLFormElement)
    })
    expect(put).toHaveBeenCalledTimes(1)
    fireEvent(
      document
        .querySelector('#security-password-title')
        ?.closest('dialog') as HTMLElement,
      new Event('close'),
    )
    expect(field('currentPassword')).toBeUndefined()
    expect(
      [...document.querySelectorAll('output')].map((o) => o.textContent).join(),
    ).toContain('비밀번호를 바꿨습니다')
  })
})

describe('turning 2단계 인증 on (13-3)', () => {
  const SETUP = { qr: ['10', '01'], secret: 'JBSWY3DPEHPK3PXP' }

  it('says when there was no QR code', async () => {
    card(OFF)
    post.mockResolvedValue({})
    await press('켜기')
    expect(document.querySelector('[role=alert]')?.textContent).toBe(
      'QR 코드를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  })

  it('takes the number, then shows the codes until they are kept', async () => {
    const { rerender } = card(OFF)
    post.mockResolvedValue({ data: SETUP })
    await press('켜기')
    expect(open()?.querySelector('path')?.getAttribute('d')).toBe(
      'M0 0h1v1h-1zM1 1h1v1h-1z',
    )
    expect(open()?.querySelector('code')?.textContent).toBe(
      'JBSW Y3DP EHPK 3PXP',
    )
    expect(document.activeElement).toBe(field('code'))
    await press('다음')
    expect(open()?.textContent).toContain('인증 번호를 넣어 주세요')

    post.mockResolvedValue({ error: { code: 'wrong_number' } })
    await type('code', '000000')
    expect(open()?.textContent).not.toContain('인증 번호를 넣어 주세요')
    await press('다음')
    expect(open()?.textContent).toContain('번호를 다시 확인해 주세요.')
    // It counts towards no lock.
    expect(open()?.textContent).not.toContain('남은 시도')

    post.mockResolvedValue({ error: { code: 'two_factor_on' } })
    await press('다음')
    expect(open()?.textContent).toContain(
      '처리하지 못했습니다창을 닫고 새로 고친 뒤 다시 해 주세요.',
    )

    post.mockResolvedValue({ data: { codes: CODES } })
    await press('다음')
    expect(post).toHaveBeenLastCalledWith('/api/two-factor/enable', {
      body: { code: '000000' },
    })
    expect(revalidatePath).toHaveBeenCalledWith('/settings/security')
    // The page is drawn again, now on: the codes stay.
    rerender(
      <TwoFactorCard
        status={status()}
        timezone="Asia/Seoul"
        username="admin"
      />,
    )
    expect(
      [...(open()?.querySelectorAll('li') ?? [])].map((li) => li.textContent),
    ).toEqual(CODES)
    expect(button('다 했습니다').disabled).toBe(true)
    // Not on ✕: Enter pressed once more would ask to close it.
    expect(document.activeElement?.textContent).toBe(
      '복구 코드를 보관해 주세요',
    )

    await act(async () => {
      fireEvent.click(open()?.querySelector('[aria-label=닫기]') as HTMLElement)
    })
    expect(open()?.textContent).toContain('복구 코드를 보관하지 않고 닫을까요?')
    await press('계속 보기')
    fireEvent.click(open()?.querySelector('[type=checkbox]') as HTMLElement)
    ;(document.activeElement as HTMLElement).blur()
    await press('다 했습니다')
    expect(open()).toBeUndefined()
    // [켜기] is gone: the focus goes to what took its place.
    expect(document.activeElement).toBe(button('복구 코드 새로 받기'))
  })

  it('asks first with a number typed, in each of the four ways', async () => {
    post.mockResolvedValue({ data: { qr: ['1'], secret: 'JBSWY3DPEHPK3PXP' } })
    card(OFF)
    const window = () =>
      document.querySelector(
        '[aria-labelledby=two-factor-on-title]',
      ) as HTMLDialogElement
    const esc = () =>
      fireEvent(window(), new Event('cancel', { cancelable: true }))
    const ways: (() => unknown)[] = [
      esc,
      () => fireEvent.click(button('취소')),
      () =>
        fireEvent.click(window().querySelector('[aria-label=닫기]') as Element),
      () => {
        fireEvent.pointerDown(window(), { clientX: -9, clientY: -9 })
        fireEvent.click(window(), { clientX: -9, clientY: -9 })
      },
    ]
    for (const way of ways) {
      await press('켜기')
      await type('code', '123 456')
      await act(async () => void way())
      expect(open()?.textContent).toBe(
        '2단계 인증을 켜지 않고 닫을까요?지금 찍은 QR 코드는 다시 쓸 수 없습니다. 앱에 넣은 항목은 지우고, 다음에 켤 때 새로 찍어 주세요.계속 입력닫기',
      )
      await press('계속 입력')
      expect(open()).toBe(window())
      expect(field('code').value).toBe('123 456')
      await act(async () => void way())
      await press('닫기')
      expect(open()).toBeUndefined()
      // Typed and taken out again: nothing is lost.
      await press('켜기')
      await type('code', '1')
      await type('code', ' ')
      await act(async () => void way())
      expect(open()).toBeUndefined()
    }
  })

  it('goes away without a number', async () => {
    card(OFF)
    post.mockResolvedValue({ data: SETUP })
    await press('켜기')
    await press('취소')
    expect(open()).toBeUndefined()
  })
})

describe('new codes (13-3-2)', () => {
  async function renewed() {
    card()
    await press('복구 코드 새로 받기')
    post.mockResolvedValue({ data: { codes: CODES } })
    await type('password', 'devup24-pass!')
    await press('새로 받기')
  }

  it('ask for the password first', async () => {
    card({ recoveryCodesLeft: 3 })
    expect(document.body.textContent).toContain(
      '복구 코드 3개 남음 · 새로 받아 두세요',
    )
    await press('복구 코드 새로 받기')
    await press('새로 받기')
    expect(open()?.textContent).toContain('비밀번호를 넣어 주세요')
    expect(post).not.toHaveBeenCalled()
    post.mockResolvedValue({
      error: { attemptsLeft: 4, code: 'wrong_credentials' },
    })
    await type('password', 'x')
    await press('새로 받기')
    expect(open()?.querySelector('[role=alert]')?.textContent).toBe(
      '비밀번호가 맞지 않습니다남은 시도 4번. 5번 틀리면 15분 동안 잠깁니다.',
    )
    expect(document.activeElement).toBe(field('password'))
  })

  it('are copied, or selected for the shortcut', async () => {
    await renewed()
    const writeText = mock(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    await press('복사')
    expect(writeText).toHaveBeenCalledWith(CODES.join('\n'))
    expect(button('복사됨')).toBeDefined()
    writeText.mockRejectedValue(new Error('http'))
    await press('복사됨')
    expect(open()?.querySelector('output')?.textContent).toContain(
      '복사하지 못했습니다.',
    )
    expect(getSelection()?.toString()).toContain(CODES[0])
  })

  it('are saved as a file', async () => {
    await renewed()
    let file: Blob | undefined
    const make = spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      file = blob as Blob
      return 'blob:codes'
    })
    const forget = spyOn(URL, 'revokeObjectURL').mockImplementation(
      () => undefined,
    )
    const click = spyOn(
      HTMLAnchorElement.prototype,
      'click',
    ).mockImplementation(() => undefined)
    await press('내려받기')
    expect(await file?.text()).toBe(
      `Devup24 복구 코드\n아이디: admin\n코드 하나로 한 번만 로그인할 수 있습니다.\n\n${CODES.join('\n')}\n`,
    )
    expect(click).toHaveBeenCalledTimes(1)
    expect(forget).toHaveBeenCalledWith('blob:codes')
    for (const m of [make, forget, click]) m.mockRestore()
  })
})

describe('turning it off (13-3-3, 13-3-4)', () => {
  it.each([
    [false, '인증 번호를', '인증 번호가', 'wrong_number'],
    [true, '복구 코드를', '복구 코드가', 'wrong_recovery_code'],
  ])('asks for both, key changed %p', async (secretLost, asks, wrong, code) => {
    card({ secretLost })
    expect(
      document.body.textContent?.includes(
        '인증 번호를 확인할 수 없습니다열쇠 파일(secret.key)이 바뀌었습니다.',
      ),
    ).toBe(secretLost)
    await press('끄기')
    expect(
      open()?.textContent?.includes(
        '복구 코드가 없으면 창을 닫고 [복구 코드 새로 받기]를 먼저 눌러 주세요.',
      ),
    ).toBe(secretLost)
    await type('password', 'devup24-pass!')
    await press('끄기')
    expect(open()?.textContent).toContain(`${asks} 넣어 주세요`)
    expect(post).not.toHaveBeenCalled()

    post.mockResolvedValue({ error: { attemptsLeft: 1, code } })
    await type('code', ' 111111 ')
    await press('끄기')
    expect(open()?.querySelector('[role=alert]')?.textContent).toContain(
      `${wrong} 맞지 않습니다남은 시도 1번.`,
    )

    post.mockResolvedValue({ data: { ok: true } })
    await press('끄기')
    expect(post).toHaveBeenLastCalledWith('/api/two-factor/disable', {
      body: { code: '111111', password: 'devup24-pass!' },
    })
    expect(open()).toBeUndefined()
    expect(document.body.textContent).toContain('2단계 인증을 껐습니다')
  })
})

describe('twoFactorError', () => {
  it.each([
    [{ code: 'login_locked', retryAfterSeconds: 890 }, '15분 뒤에'],
    [{ code: 'address_blocked' }, '1분 뒤에'],
  ])('%o says how long to wait', (error, wait) => {
    expect(twoFactorError(error)).toEqual({
      detail: `${wait} 다시 넣어 주세요. 그동안은 새로 로그인할 수도 없습니다.`,
      title: '여러 번 틀려 잠겼습니다',
    })
  })

  it('passes on any other reason', () => {
    expect(twoFactorError({ code: 'x', message: '꺼져 있습니다' }).title).toBe(
      '꺼져 있습니다',
    )
    expect(twoFactorError(undefined).title).toBe('처리하지 못했습니다')
  })
})

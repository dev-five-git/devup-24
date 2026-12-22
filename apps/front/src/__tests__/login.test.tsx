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

import { cookieJar, leftFor, withCookies } from '../../test-preload'

const post = mock()
const get = mock()
const remove = mock()
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: remove, get, post }),
}))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect,
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => undefined }),
}))

const { abandonLogin, finishLogin, loginAction } =
  await import('@/actions/login')
const { initialLoginState, initialSecondStep } =
  await import('@/actions/login-state')
const { LoginForm } = await import('@/components/pages/login/LoginForm')
const { SecondStepForm } =
  await import('@/components/pages/login/2fa/SecondStepForm')
const { default: LoginPage } = await import('@/app/login/page')
const { default: SecondStepPage } = await import('@/app/login/2fa/page')

function form(values: Record<string, string>): FormData {
  const data = new FormData()
  for (const [k, v] of Object.entries(values)) data.set(k, v)
  return data
}
const refuse = (error?: object) =>
  post.mockResolvedValue({ error, isError: true })
const cookiesSet = () =>
  cookieJar.set.mock.calls.map(([name, value]) => `${name}=${value}`)
const button = (root: ParentNode, label: string) =>
  [...root.querySelectorAll('button')].find(
    (b) => b.textContent === label,
  ) as HTMLButtonElement
const until = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString()

let shown: ReturnType<typeof spyOn>
let closed: ReturnType<typeof spyOn>
beforeEach(() => {
  for (const m of [post, get, remove, cookieJar.set, cookieJar.delete])
    m.mockReset()
  redirect.mockClear()
  shown = spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(
    () => undefined,
  )
  closed = spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(
    () => undefined,
  )
})
afterEach(() => {
  shown.mockRestore()
  closed.mockRestore()
})

describe('loginAction', () => {
  const login = (values: Record<string, string> = {}) =>
    loginAction(
      initialLoginState,
      form({ password: 'x', username: 'admin', ...values }),
    )

  it('asks for both fields', async () => {
    expect((await login({ password: '' })).error).toEqual({
      kind: 'form',
      message: '아이디와 비밀번호를 입력해 주세요',
    })
    expect(post).not.toHaveBeenCalled()
  })

  it('sends remember and shows tries left', async () => {
    refuse({ attemptsLeft: 3, code: 'wrong_credentials' })
    const state = await login({ remember: 'on', username: ' admin ' })
    expect(post).toHaveBeenCalledWith('/api/auth/login', {
      body: { password: 'x', remember: true, username: 'admin' },
    })
    expect(state).toEqual({
      error: { attemptsLeft: 3, kind: 'wrong' },
      values: { remember: true, username: 'admin' },
    })
  })

  it.each([
    ['02-3 of the account', 'login_locked', 'lockedUntil', 721],
    ['02-3-2 of the address', 'address_blocked', 'blockedUntil', undefined],
  ])('opens the lock screen %s', async (_, code, name, retryAfterSeconds) => {
    refuse({ code, retryAfterSeconds })
    const before = Date.now()
    const error = (await login().catch((e: Error) => e)) as Error
    const url = new URL(error.message.replace('redirect:', ''), 'http://x')
    expect([url.pathname, url.searchParams.get('username')]).toEqual([
      '/login',
      'admin',
    ])
    const wait = Date.parse(url.searchParams.get(name) ?? '') - before
    const asked = (retryAfterSeconds ?? 60) * 1000
    expect(wait).toBeGreaterThanOrEqual(asked)
    expect(wait).toBeLessThan(asked + 10_000)
  })

  it.each([
    [{ message: '잠시 뒤 다시' }, '잠시 뒤 다시'],
    [undefined, '로그인하지 못했습니다'],
  ])('says what else went wrong', async (error, message) => {
    refuse(error)
    expect((await login()).error).toEqual({ kind: 'form', message })
  })

  it.each([
    ['the dashboard', {}, '/', 'devup24_session=t'],
    ['the second step', { twoFactor: true }, '/login/2fa', 'devup24_2fa=t'],
  ])('goes on to %s', async (_, data, to, cookie) => {
    post.mockResolvedValue({ data, response: withCookies(cookie) })
    await expect(login()).rejects.toThrow(`redirect:${to}`)
    expect(cookiesSet()).toEqual([cookie])
  })
})

describe('finishLogin', () => {
  const finish = (values: Record<string, string>) =>
    finishLogin(initialSecondStep, form({ username: 'admin', ...values }))

  it.each([
    ['', '인증 번호를 넣어 주세요'],
    ['1', '복구 코드를 넣어 주세요'],
  ])('asks for the code (recovery %p)', async (recovery, message) => {
    expect(await finish({ code: ' ', recovery })).toEqual({
      code: '',
      error: { kind: 'form', message },
      tries: 1,
    })
    expect(post).not.toHaveBeenCalled()
  })

  it('keeps what was typed when it is wrong', async () => {
    refuse({ attemptsLeft: 4, code: 'wrong_number' })
    expect(await finish({ code: '000000', recovery: '' })).toEqual({
      code: '000000',
      error: { attemptsLeft: 4, kind: 'wrong' },
      tries: 1,
    })
    expect(post).toHaveBeenCalledWith('/api/auth/login/two-factor', {
      body: { code: '000000', recovery: false },
    })
  })

  it.each([
    ['login_over', '/login?over=1&username=admin'],
    ['two_factor_secret_lost', '/login/2fa'],
  ])('leaves on %s', async (code, to) => {
    refuse({ code })
    await expect(finish({ code: '1' })).rejects.toThrow(`redirect:${to}`)
  })

  it('says something without a reason too', async () => {
    refuse()
    expect((await finish({ code: '1' })).error).toEqual({
      kind: 'form',
      message: '로그인하지 못했습니다',
    })
  })

  it('signs in and drops the waiting login', async () => {
    post.mockResolvedValue({ response: withCookies('devup24_session=t') })
    await expect(finish({ code: 'k3f8-2pq7', recovery: '1' })).rejects.toThrow(
      'redirect:/',
    )
    expect(post.mock.lastCall?.[1].body.recovery).toBe(true)
    expect(cookiesSet()).toEqual(['devup24_session=t'])
    expect(cookieJar.delete).toHaveBeenCalledWith('devup24_2fa')
  })

  it('[다른 계정으로 로그인] throws the login away', async () => {
    await expect(abandonLogin()).rejects.toThrow('redirect:/login')
    expect(remove).toHaveBeenCalledWith('/api/auth/login/two-factor')
    expect(cookieJar.delete).toHaveBeenCalledWith('devup24_2fa')
  })
})

describe('LoginForm', () => {
  it('shows tries left (SCR-02-2) and form errors', () => {
    const wrong = render(
      <LoginForm
        initialState={{
          error: { attemptsLeft: 3, kind: 'wrong' },
          values: { remember: false, username: 'admin' },
        }}
      />,
    ).container
    expect(wrong.querySelector('[role=alert]')?.textContent).toBe(
      '아이디 또는 비밀번호가 맞지 않습니다남은 시도 3번. 5번 틀리면 15분 동안 잠깁니다.',
    )
    expect(wrong.querySelector<HTMLInputElement>('#username')?.value).toBe(
      'admin',
    )
    const formError = render(
      <LoginForm
        initialState={{
          error: { kind: 'form', message: '아이디와 비밀번호를 입력해 주세요' },
          values: { remember: true, username: '' },
        }}
      />,
    ).container
    expect(formError.querySelector('[role=alert]')?.textContent).toBe(
      '아이디와 비밀번호를 입력해 주세요',
    )
  })
})

describe('SecondStepForm (02-12, 02-13)', () => {
  const field = (root: ParentNode) =>
    root.querySelector('input[name=code]') as HTMLInputElement
  const type = (input: HTMLInputElement, value: string) =>
    act(async () => {
      fireEvent.input(input, { target: { value } })
    })

  it.each([
    [false, '인증 번호가 맞지 않습니다', '번호를 다시 확인해 주세요.'],
    [true, '복구 코드가 맞지 않습니다', '복구 코드를 다시 확인해 주세요.'],
  ])('says it was wrong, recovery %p', async (recovery, title, under) => {
    refuse({ attemptsLeft: 4 })
    const { container } = render(
      <SecondStepForm leftMs={60_000} recovery={recovery} username="admin" />,
    )
    expect(document.activeElement).toBe(field(container))
    // happy-dom's own does not reach React's action.
    const typedIn = field(container).form as HTMLFormElement
    typedIn.requestSubmit = () => fireEvent.submit(typedIn)
    await type(field(container), recovery ? 'aaaa-aaaa' : '12345')
    expect(post).not.toHaveBeenCalled()
    await act(async () => {
      if (recovery) fireEvent.click(button(container, '로그인'))
      else fireEvent.input(field(container), { target: { value: '123 456' } })
    })
    expect(post).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      `${title}남은 시도 4번. 5번 틀리면 15분 동안 잠깁니다.`,
    )
    expect(container.textContent).toContain(under)
    expect(field(container).value).toBe(recovery ? 'aaaa-aaaa' : '123 456')
  })

  it.each([false, true])(
    'does not send one number twice: each counts as a try (recovery: %p)',
    async (recovery) => {
      const { container } = render(
        <SecondStepForm leftMs={60_000} recovery={recovery} username="admin" />,
      )
      const wrong = {
        error: { attemptsLeft: 4, code: 'wrong_number' },
        isError: true,
      }
      const { promise, resolve } = Promise.withResolvers<unknown>()
      post.mockReturnValueOnce(promise).mockResolvedValue(wrong)
      const enter = (value: string) =>
        act(async () => {
          field(container).value = value
          fireEvent.submit(field(container).form as HTMLFormElement)
        })
      const [first, again, other] = recovery
        ? ['aaaa-aaaa', 'AAAA aaaa', 'bbbb-bbbb']
        : ['123456', '123 456', '654321']
      // Enter while the answer is on its way, then with the same number once refused.
      await enter(first)
      await enter(first)
      await act(async () => resolve(wrong))
      await enter(again)
      expect(post).toHaveBeenCalledTimes(1)
      expect(document.activeElement).toBe(field(container))
      expect(container.textContent).toContain('남은 시도 4번')
      await enter(other)
      expect(post).toHaveBeenCalledTimes(2)
    },
  )

  it('sends the same one again when it was not refused as wrong', async () => {
    const { container } = render(
      <SecondStepForm leftMs={60_000} recovery={false} username="admin" />,
    )
    post.mockResolvedValue({ error: { code: 'internal' }, isError: true })
    for (let i = 0; i < 2; i += 1)
      await act(async () => {
        field(container).value = '123456'
        fireEvent.submit(field(container).form as HTMLFormElement)
      })
    expect(post).toHaveBeenCalledTimes(2)
  })

  it('asks for the number before it is sent', async () => {
    const { container } = render(
      <SecondStepForm leftMs={60_000} recovery={false} username="admin" />,
    )
    await act(async () => {
      fireEvent.click(button(container, '확인'))
    })
    expect(container.textContent).toContain('인증 번호를 넣어 주세요')
  })

  it('starts again once five minutes are over (02-12-3)', async () => {
    render(<SecondStepForm leftMs={5} recovery={false} username="admin" />)
    await act(async () => {
      await new Promise((wait) => setTimeout(wait, 30))
    })
    expect(leftFor()).toBe('/login?over=1&username=admin')
  })
})

describe('/login', () => {
  const answer = (setup: unknown, me?: unknown) =>
    get.mockImplementation(async (path: string) => ({
      data: path === '/api/setup' ? setup : me,
    }))
  const page = async (query?: Record<string, string>) =>
    render(
      await LoginPage(query ? { searchParams: Promise.resolve(query) } : {}),
    ).container

  it.each([
    ['a fresh install', '/setup', { needsSetup: true }, undefined],
    ['a signed-in admin', '/', { needsSetup: false }, { id: 1 }],
  ])('sends %s to %s', async (_, to, setup, me) => {
    answer(setup, me)
    await expect(LoginPage({})).rejects.toThrow(`redirect:${to}`)
  })

  it('renders SCR-02 with keep-signed-in checked', async () => {
    answer(undefined)
    const container = await page()
    expect(container.querySelector('main h1')?.textContent).toBe('로그인')
    expect(
      container.querySelector<HTMLInputElement>('input[name=remember]')
        ?.checked,
    ).toBe(true)
    expect(container.querySelector('[role=alert]')).toBeNull()
    expect(container).toMatchSnapshot()
  })

  it('opens the reset guide with the typed username, where to type it (검수 00:16)', async () => {
    answer({
      adminShell: '관리자 권한 명령 프롬프트',
      needsSetup: false,
      resetPasswordCommand: 'devup24 reset-password',
    })
    const container = await page()
    const input = container.querySelector('#username') as HTMLInputElement
    input.value = 'ops1'
    await act(async () => {
      fireEvent.click(button(container, '비밀번호를 잊었나요?'))
    })
    expect(shown).toHaveBeenCalled()
    const dialog = container.querySelector('dialog') as HTMLElement
    expect(dialog.querySelector('code')?.textContent).toBe(
      'devup24 reset-password ops1',
    )
    expect(dialog.textContent).toContain(
      '관리자 권한 명령 프롬프트에서 아래 명령을 실행하면 새 임시 비밀번호가 나옵니다.',
    )
    fireEvent.click(
      dialog.querySelector('button[aria-label=닫기]') as HTMLElement,
    )
    expect(closed).toHaveBeenCalled()
  })

  it('shows 02-3 while the account is locked, with the way out', async () => {
    answer({
      needsSetup: false,
      resetPasswordCommand: 'docker exec -it devup24 devup24 reset-password',
    })
    const container = await page({ lockedUntil: until(13), username: 'ops1' })
    expect(container.querySelector('h1')?.textContent).toBe(
      '로그인이 잠겼습니다',
    )
    expect(container.textContent).toContain('13분')
    await act(async () => {
      fireEvent.click(button(container, '방법 보기'))
    })
    expect(container.querySelector('dialog code')?.textContent).toBe(
      'docker exec -it devup24 devup24 reset-password ops1',
    )
    expect(container).toMatchSnapshot()
  })

  it('shows 02-3-2 while the address is blocked: no command helps', async () => {
    answer({ needsSetup: false })
    const container = await page({ blockedUntil: until(8) })
    expect(container.querySelector('h1')?.textContent).toBe(
      '잠시 로그인할 수 없습니다',
    )
    expect(container.textContent).toContain('8분')
    expect(container.textContent).toContain('같은 인터넷을 쓰는 다른 사람')
    expect(container.querySelector('dialog')).toBeNull()
  })

  it('counts the time down and asks for the page again once it is over', async () => {
    answer({ needsSetup: false })
    let now = Date.now()
    let tick: () => void = () => undefined
    const spies = [
      spyOn(Date, 'now').mockImplementation(() => now),
      spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => void) => {
        tick = fn
        return 9
      }) as never),
      spyOn(globalThis, 'clearInterval').mockImplementation(() => undefined),
      spyOn(window.location, 'reload').mockImplementation(() => undefined),
    ]
    const wait = (seconds: number) =>
      act(async () => {
        now += seconds * 1000
        tick()
      })
    const container = await page({
      blockedUntil: new Date(now + 8 * 60_000).toISOString(),
    })
    expect(container.textContent).toContain('8분')
    await wait(61)
    expect(container.textContent).toContain('7분')
    // A tab in the background ticks late.
    await wait(6 * 60 + 58)
    expect(container.textContent).toContain('1분')
    expect(window.location.reload).not.toHaveBeenCalled()
    await wait(2)
    expect(window.location.reload).toHaveBeenCalledTimes(1)
    expect(clearInterval).toHaveBeenCalledWith(9)
    for (const spy of spies) spy.mockRestore()
  })

  it('goes back to the form after a lock, and says when five minutes were over', async () => {
    answer({ needsSetup: false })
    const open = await page({ lockedUntil: until(-1) })
    expect(open.querySelector('h1')?.textContent).toBe('로그인')
    const over = await page({ over: '1', username: 'ops1' })
    expect(over.textContent).toContain(
      '시간이 지나 처음부터 다시 로그인해 주세요',
    )
    expect(over.querySelector<HTMLInputElement>('#username')?.value).toBe(
      'ops1',
    )
  })
})

describe('/login/2fa', () => {
  const waiting = (secretLost: boolean, setup?: object) =>
    get.mockImplementation(async (path: string) => ({
      data:
        path === '/api/setup'
          ? setup
          : { expiresAt: until(5), secretLost, username: 'ops1' },
    }))
  const page = async (recovery?: string) =>
    render(
      await SecondStepPage(
        recovery ? { searchParams: Promise.resolve({ recovery }) } : {},
      ),
    ).container
  const links = (root: ParentNode) =>
    [...root.querySelectorAll('main a, main button')]
      .filter((e) => !e.closest('dialog'))
      .map((e) => `${e.textContent}${e.getAttribute('href') ?? ''}`)

  it('starts again without a login that waits', async () => {
    get.mockResolvedValue({})
    await expect(SecondStepPage({})).rejects.toThrow('redirect:/login?over=1')
  })

  it('asks for the number (02-12)', async () => {
    waiting(false)
    const container = await page()
    expect(container.querySelector('h1')?.textContent).toBe('2단계 인증')
    expect(links(container)).toEqual([
      '확인',
      '복구 코드로 로그인/login/2fa?recovery=1',
      '다른 계정으로 로그인',
    ])
  })

  it('takes a recovery code, and helps without one (02-13, 02-14)', async () => {
    waiting(false)
    const container = await page('1')
    expect(links(container)).toEqual([
      '로그인',
      '인증 번호로 돌아가기/login/2fa',
      '복구 코드도 없나요?',
    ])
    expect(container.querySelector('dialog code')?.textContent).toBe(
      'devup24 disable-2fa ops1',
    )
  })

  it('takes only a recovery code once the key file was changed (02-13-2)', async () => {
    waiting(true, {
      adminShell: '터미널',
      disableTwoFactorCommand: 'docker exec -it devup24 devup24 disable-2fa',
    })
    const container = await page()
    expect(container.querySelector('h1')?.textContent).toBe(
      '복구 코드로 로그인',
    )
    expect(container.querySelector('[role=status]')?.textContent).toContain(
      '지금은 인증 번호를 확인할 수 없습니다',
    )
    expect(links(container)).toEqual([
      '로그인',
      '복구 코드도 없나요?',
      '다른 계정으로 로그인',
    ])
    expect(container.querySelector('dialog')?.textContent).toContain(
      '터미널에서 아래 명령을 실행하면 이 계정의 2단계 인증이 꺼집니다.',
    )
  })
})

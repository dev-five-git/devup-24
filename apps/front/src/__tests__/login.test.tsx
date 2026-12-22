import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { render } from 'bun-test-env-dom'
import { act } from 'react'

const post = mock()
const get = mock()
const forwardSessionCookie = mock(async () => true)
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({ serverApi: async () => ({ get, post }) }))

// Dialog methods are stubbed per test and put back afterwards: a stub left on the prototype
// would break every later test file that opens a dialog (AdminDrawer).
const dialogStubs: { mockRestore: () => void }[] = []
function stubDialog(method: 'showModal' | 'close') {
  const stub = spyOn(HTMLDialogElement.prototype, method).mockImplementation(
    () => undefined,
  )
  dialogStubs.push(stub)
  return stub
}
afterEach(() => {
  for (const stub of dialogStubs.splice(0)) stub.mockRestore()
})
mock.module('@/lib/session', () => ({ forwardSessionCookie }))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect,
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => undefined }),
}))

const { loginAction } = await import('@/actions/login')
const { initialLoginState } = await import('@/actions/login-state')
const { LoginForm } = await import('@/components/pages/login/LoginForm')
const { default: LoginPage } = await import('@/app/login/page')
const { LoginLocked } = await import('@/components/pages/login/LoginLocked')

function form(values: Record<string, string>): FormData {
  const data = new FormData()
  for (const [k, v] of Object.entries(values)) data.set(k, v)
  return data
}

beforeEach(() => {
  post.mockReset()
  get.mockReset()
  redirect.mockClear()
  forwardSessionCookie.mockClear()
})

describe('loginAction', () => {
  it('asks for both fields', async () => {
    const state = await loginAction(
      initialLoginState,
      form({ username: 'admin' }),
    )
    expect(state.error).toEqual({
      kind: 'form',
      message: '아이디와 비밀번호를 입력해 주세요',
    })
    expect(post).not.toHaveBeenCalled()
  })

  it('sends remember and shows tries left', async () => {
    post.mockResolvedValue({
      error: { attemptsLeft: 3, code: 'wrong_credentials' },
      isError: true,
    })
    const state = await loginAction(
      initialLoginState,
      form({ password: 'x', remember: 'on', username: ' admin ' }),
    )
    expect(post).toHaveBeenCalledWith('/api/auth/login', {
      body: { password: 'x', remember: true, username: 'admin' },
    })
    expect(state).toEqual({
      error: { attemptsLeft: 3, kind: 'wrong' },
      values: { remember: true, username: 'admin' },
    })
  })

  it('sends a lock to the SCR-02-3 screen with the lock end', async () => {
    post.mockResolvedValue({
      error: { code: 'login_locked', retryAfterSeconds: 721 },
      isError: true,
    })
    const before = Date.now()
    const error = await loginAction(
      initialLoginState,
      form({ password: 'x', username: 'admin' }),
    ).catch((e: Error) => e)
    const url = new URL(
      String((error as Error).message).replace('redirect:', ''),
      'http://x',
    )
    expect(url.pathname).toBe('/login')
    expect(url.searchParams.get('username')).toBe('admin')
    const until = Date.parse(url.searchParams.get('lockedUntil') ?? '')
    expect(until - before).toBeGreaterThanOrEqual(721_000)
    expect(until - before).toBeLessThan(731_000)
  })

  it('falls back for missing details', async () => {
    post.mockResolvedValueOnce({
      error: { code: 'wrong_credentials' },
      isError: true,
    })
    expect(
      (
        await loginAction(
          initialLoginState,
          form({ password: 'x', username: 'a' }),
        )
      ).error,
    ).toEqual({ attemptsLeft: 0, kind: 'wrong' })
    post.mockResolvedValueOnce({
      error: { code: 'login_locked' },
      isError: true,
    })
    await expect(
      loginAction(initialLoginState, form({ password: 'x', username: 'a' })),
    ).rejects.toThrow(/^redirect:\/login\?lockedUntil=/)
    post.mockResolvedValueOnce({ error: undefined, isError: true })
    expect(
      (
        await loginAction(
          initialLoginState,
          form({ password: 'x', username: 'a' }),
        )
      ).error,
    ).toEqual({ kind: 'form', message: '로그인하지 못했습니다' })
  })

  it('signs in and goes to the dashboard', async () => {
    const response = new Response(null)
    post.mockResolvedValue({ isError: false, response })
    await expect(
      loginAction(
        initialLoginState,
        form({ password: 'x', username: 'admin' }),
      ),
    ).rejects.toThrow('redirect:/')
    expect(forwardSessionCookie).toHaveBeenCalledWith(response)
  })
})

describe('LoginForm', () => {
  it('renders SCR-02 with keep-signed-in checked', () => {
    const { container } = render(
      <LoginForm resetCommand="devup24 reset-password" />,
    )
    expect(container.querySelector('h1')?.textContent).toBe('로그인')
    expect(
      container.querySelector<HTMLInputElement>('input[name=remember]')
        ?.checked,
    ).toBe(true)
    expect(container.querySelector('[role=alert]')).toBeNull()
    expect(container).toMatchSnapshot()
  })

  it('shows tries left (SCR-02-2) and form errors', () => {
    const wrong = render(
      <LoginForm
        initialState={{
          error: { attemptsLeft: 3, kind: 'wrong' },
          values: { remember: false, username: 'admin' },
        }}
        resetCommand="devup24 reset-password"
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
        resetCommand="devup24 reset-password"
      />,
    ).container
    expect(formError.querySelector('[role=alert]')?.textContent).toBe(
      '아이디와 비밀번호를 입력해 주세요',
    )
  })

  it('opens the reset guide with the typed username', async () => {
    const showModal = stubDialog('showModal')
    const close = stubDialog('close')
    const { container } = render(
      <LoginForm resetCommand="devup24 reset-password" />,
    )
    const input = container.querySelector<HTMLInputElement>('#username')
    if (input) input.value = 'ops1'
    const buttons = [...container.querySelectorAll('button')]
    await act(async () => {
      buttons.find((b) => b.textContent === '비밀번호를 잊었나요?')?.click()
    })
    expect(showModal).toHaveBeenCalled()
    expect(container.querySelector('dialog code')?.textContent).toBe(
      'devup24 reset-password ops1',
    )
    expect(container.querySelector('dialog')?.textContent).toContain(
      '서버에서 아래 명령을 실행하면',
    )
    container
      .querySelector<HTMLButtonElement>('button[aria-label=닫기]')
      ?.click()
    expect(close).toHaveBeenCalled()
  })

  it('says where to type the reset on a Windows install (검수 00:16)', () => {
    const { container } = render(
      <LoginForm
        resetCommand="devup24 reset-password"
        shell="관리자 권한 명령 프롬프트"
      />,
    )
    expect(container.querySelector('dialog')?.textContent).toContain(
      '관리자 권한 명령 프롬프트에서 아래 명령을 실행하면 새 임시 비밀번호가 나옵니다.',
    )
  })
})

describe('LoginLocked', () => {
  it('shows SCR-02-3 with the reset guide for the user', async () => {
    const showModal = stubDialog('showModal')
    const { container } = render(
      <LoginLocked
        minutes={13}
        resetCommand="docker exec -it devup24 devup24 reset-password"
        username="ops1"
      />,
    )
    expect(container.querySelector('h1')?.textContent).toBe(
      '로그인이 잠겼습니다',
    )
    expect(container.textContent).toContain('13분')
    const how = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === '방법 보기',
    )
    await act(async () => {
      how?.click()
    })
    expect(showModal).toHaveBeenCalled()
    expect(container.querySelector('dialog code')?.textContent).toBe(
      'docker exec -it devup24 devup24 reset-password ops1',
    )
    expect(container).toMatchSnapshot()
  })
})

describe('LoginPage', () => {
  it('sends fresh installs to setup', async () => {
    get.mockImplementation(async (path: string) =>
      path === '/api/setup'
        ? { data: { needsSetup: true } }
        : { data: undefined },
    )
    await expect(LoginPage({})).rejects.toThrow('redirect:/setup')
  })

  it('sends signed-in admins to the dashboard', async () => {
    get.mockImplementation(async (path: string) =>
      path === '/api/setup'
        ? { data: { needsSetup: false } }
        : { data: { id: 1, username: 'admin' } },
    )
    await expect(LoginPage({})).rejects.toThrow('redirect:/')
  })

  it('shows the lock screen while lockedUntil is ahead', async () => {
    get.mockImplementation(async (path: string) =>
      path === '/api/setup'
        ? { data: { needsSetup: false } }
        : { data: undefined },
    )
    const ahead = new Date(Date.now() + 5 * 60_000).toISOString()
    const locked = render(
      await LoginPage({
        searchParams: Promise.resolve({
          lockedUntil: ahead,
          username: 'admin',
        }),
      }),
    ).container
    expect(locked.querySelector('h1')?.textContent).toBe('로그인이 잠겼습니다')
    const past = new Date(Date.now() - 60_000).toISOString()
    const open = render(
      await LoginPage({ searchParams: Promise.resolve({ lockedUntil: past }) }),
    ).container
    expect(open.querySelector('h1')?.textContent).toBe('로그인')
  })

  it('renders the login card', async () => {
    get.mockImplementation(async (path: string) =>
      path === '/api/setup'
        ? {
            data: {
              needsSetup: false,
              resetPasswordCommand: 'devup24 reset-password',
            },
          }
        : { data: undefined },
    )
    const { container } = render(await LoginPage({}))
    expect(container.querySelector('main h1')?.textContent).toBe('로그인')
    get.mockImplementation(async () => ({ data: undefined }))
    expect(
      render(await LoginPage({})).container.querySelector('h1'),
    ).not.toBeNull()
  })
})

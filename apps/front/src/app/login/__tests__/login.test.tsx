import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { render } from 'bun-test-env-dom'
import { act } from 'react'

const post = mock()
const get = mock()
const forwardSessionCookie = mock(async () => true)
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({ serverApi: async () => ({ get, post }) }))
mock.module('@/lib/session', () => ({ forwardSessionCookie }))
mock.module('next/navigation', () => ({ redirect }))

const { loginAction } = await import('../actions')
const { initialLoginState } = await import('../state')
const { LoginForm } = await import('../LoginForm')
const { default: LoginPage } = await import('../page')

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

  it('turns a lock into whole minutes', async () => {
    post.mockResolvedValue({
      error: { code: 'login_locked', retryAfterSeconds: 721 },
      isError: true,
    })
    const state = await loginAction(
      initialLoginState,
      form({ password: 'x', username: 'admin' }),
    )
    expect(state.error).toEqual({ kind: 'locked', minutes: 13 })
    expect(state.values.remember).toBe(false)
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
    expect(
      (
        await loginAction(
          initialLoginState,
          form({ password: 'x', username: 'a' }),
        )
      ).error,
    ).toEqual({ kind: 'locked', minutes: 1 })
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
    const showModal = mock()
    const close = mock()
    HTMLDialogElement.prototype.showModal = showModal
    HTMLDialogElement.prototype.close = close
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
    container
      .querySelector<HTMLButtonElement>('button[aria-label=닫기]')
      ?.click()
    expect(close).toHaveBeenCalled()
  })

  it('shows the lock screen (SCR-02-3)', async () => {
    const { container } = render(
      <LoginForm
        initialState={{
          error: { kind: 'locked', minutes: 13 },
          values: { remember: true, username: '' },
        }}
        resetCommand="docker exec -it devup24 devup24 reset-password"
      />,
    )
    expect(container.querySelector('h1')?.textContent).toBe(
      '로그인이 잠겼습니다',
    )
    expect(container.textContent).toContain('13분')
    expect(container.querySelector('form')).toBeNull()
    const how = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === '방법 보기',
    )
    await act(async () => {
      how?.click()
    })
    expect(container.querySelector('dialog code')?.textContent).toBe(
      'docker exec -it devup24 devup24 reset-password admin',
    )
  })
})

describe('LoginPage', () => {
  it('sends fresh installs to setup', async () => {
    get.mockImplementation(async (path: string) =>
      path === '/api/setup'
        ? { data: { needsSetup: true } }
        : { data: undefined },
    )
    await expect(LoginPage()).rejects.toThrow('redirect:/setup')
  })

  it('sends signed-in admins to the dashboard', async () => {
    get.mockImplementation(async (path: string) =>
      path === '/api/setup'
        ? { data: { needsSetup: false } }
        : { data: { id: 1, username: 'admin' } },
    )
    await expect(LoginPage()).rejects.toThrow('redirect:/')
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
    const { container } = render(await LoginPage())
    expect(container.querySelector('main h1')?.textContent).toBe('로그인')
    get.mockImplementation(async () => ({ data: undefined }))
    expect(
      render(await LoginPage()).container.querySelector('h1'),
    ).not.toBeNull()
  })
})

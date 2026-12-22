import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { cookieJar, leftFor } from '../../test-preload'

const put = mock()
const post = mock()
mock.module('@/lib/api', () => ({ serverApi: async () => ({ post, put }) }))
// Same exports as every other next/navigation mock (Bun patches a mocked module in place).
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => undefined }),
}))

const { changePassword } = await import('@/actions/account')
const { AccountMenu } = await import('@/components/layout/AccountMenu')
const { CONFIRM_MISMATCH, initialPasswordState, passwordError } =
  await import('@/actions/account-state')

function form(current: string, next: string, confirm = next): FormData {
  const data = new FormData()
  data.set('currentPassword', current)
  data.set('newPassword', next)
  data.set('confirmPassword', confirm)
  return data
}

beforeEach(() => {
  put.mockReset()
  post.mockReset()
  cookieJar.delete.mockClear()
})

describe('changePassword', () => {
  it('sends the change and reports success', async () => {
    put.mockResolvedValue({ data: { ok: true }, isError: false })
    const state = await changePassword(
      initialPasswordState,
      form('devup24-pass!', 'devup24-new-pass'),
    )
    expect(put).toHaveBeenCalledWith('/api/auth/password', {
      body: {
        currentPassword: 'devup24-pass!',
        newPassword: 'devup24-new-pass',
      },
    })
    expect(state).toEqual({ done: true, id: 1 })
  })

  it('stops a confirmation that differs before sending', async () => {
    const state = await changePassword(
      { done: false, id: 4 },
      form('a', 'devup24-new-pass', 'devup24-new-pasz'),
    )
    expect(put).not.toHaveBeenCalled()
    expect(state).toEqual({
      done: false,
      error: { field: 'confirm', message: CONFIRM_MISMATCH },
      id: 5,
    })
  })

  it('puts the API answer under its field', async () => {
    put.mockResolvedValue({
      error: {
        code: 'wrong_password',
        message: '지금 비밀번호가 맞지 않습니다',
      },
      isError: true,
      response: { status: 401 },
    })
    expect(
      (
        await changePassword(
          initialPasswordState,
          form('x', 'devup24-new-pass'),
        )
      ).error,
    ).toEqual({ field: 'current', message: '지금 비밀번호가 맞지 않습니다' })
  })
})

describe('passwordError', () => {
  it('maps 401, 422 and anything else', () => {
    expect(passwordError(401, { code: 'wrong_password' })).toEqual({
      field: 'current',
      message: '지금 비밀번호가 맞지 않습니다',
    })
    expect(
      passwordError(422, {
        code: 'invalid_input',
        message: '새 비밀번호는 지금 비밀번호와 달라야 합니다',
      }),
    ).toEqual({
      field: 'next',
      message: '새 비밀번호는 지금 비밀번호와 달라야 합니다',
    })
    expect(passwordError(500, undefined)).toEqual({
      field: 'current',
      message: '비밀번호를 바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    })
    expect(passwordError(undefined, {})).toEqual(passwordError(500, undefined))
  })
})

describe('logout', () => {
  it('ends the session, drops the cookie and goes to the login screen', async () => {
    post.mockResolvedValue({ data: { ok: true }, isError: false })
    const { container } = render(
      <AccountMenu username="admin" variant="chip" />,
    )
    await act(async () => {
      fireEvent.submit(
        [...container.querySelectorAll('form')].find((f) =>
          f.textContent?.includes('로그아웃'),
        ) as HTMLElement,
      )
    })
    expect(leftFor()).toBe('/login')
    expect(post).toHaveBeenCalledWith('/api/auth/logout')
    expect(cookieJar.delete).toHaveBeenCalledWith('devup24_session')
  })
})

describe('비밀번호 바꾸기 window', () => {
  async function opened() {
    const { AccountMenu } = await import('@/components/layout/AccountMenu')
    const view = render(<AccountMenu username="admin" variant="chip" />)
    const button = view.container.querySelector('button') as HTMLButtonElement
    fireEvent.click(button)
    fireEvent.click(
      view.container.querySelector('[role="menuitem"]') as HTMLElement,
    )
    const dialog = view.container.querySelector('dialog') as HTMLDialogElement
    const field = (name: string) =>
      dialog.querySelector(`input[name="${name}"]`) as HTMLInputElement
    async function submit(current: string, next: string, confirm = next) {
      field('currentPassword').value = current
      field('newPassword').value = next
      field('confirmPassword').value = confirm
      await act(async () => {
        fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
      })
    }
    return { button, dialog, field, submit, view }
  }

  it('stops a different confirmation on the screen', async () => {
    const { dialog, submit } = await opened()
    await submit('devup24-pass!', 'devup24-new-pass', 'devup24-new-pasz')
    expect(put).not.toHaveBeenCalled()
    expect(dialog.textContent).toContain('위 새 비밀번호와 다릅니다')
    expect(document.activeElement?.getAttribute('name')).toBe('confirmPassword')
  })

  it('clears a wrong current password and puts focus back in it (02-9)', async () => {
    put.mockResolvedValue({
      error: {
        code: 'wrong_password',
        message: '지금 비밀번호가 맞지 않습니다',
      },
      isError: true,
      response: { status: 401 },
    })
    const { dialog, field, submit } = await opened()
    await submit('wrong-pass!', 'devup24-new-pass')
    expect(dialog.textContent).toContain('지금 비밀번호가 맞지 않습니다')
    expect(field('currentPassword').value).toBe('')
    // The new password fields keep what was typed (02-9).
    expect(field('newPassword').value).toBe('devup24-new-pass')
    expect(field('confirmPassword').value).toBe('devup24-new-pass')
    expect(document.activeElement?.getAttribute('name')).toBe('currentPassword')
    expect(field('currentPassword').getAttribute('aria-invalid')).toBe('true')
    // Typing clears the error (D2 Text Field); the same answer again shows it again.
    field('currentPassword').value = 'w'
    fireEvent.input(field('currentPassword'))
    expect(dialog.textContent).not.toContain('지금 비밀번호가 맞지 않습니다')
    expect(field('currentPassword').hasAttribute('aria-invalid')).toBe(false)
    fireEvent.input(field('newPassword'))
    await submit('wrong-again!', 'devup24-new-pass')
    expect(dialog.textContent).toContain('지금 비밀번호가 맞지 않습니다')
  })

  it('shows a refused new password under it (02-10)', async () => {
    put.mockResolvedValue({
      error: {
        code: 'invalid_input',
        message: '새 비밀번호는 지금 비밀번호와 달라야 합니다',
      },
      isError: true,
      response: { status: 422 },
    })
    const { dialog, submit } = await opened()
    await submit('devup24-pass!', 'devup24-pass!')
    expect(dialog.textContent).toContain(
      '새 비밀번호는 지금 비밀번호와 달라야 합니다',
    )
    expect(document.activeElement?.getAttribute('name')).toBe('newPassword')
  })

  it('closes and shows the 02-11 toast when changed', async () => {
    put.mockResolvedValue({ data: { ok: true }, isError: false })
    const { dialog, submit, view } = await opened()
    await submit('devup24-pass!', 'devup24-new-pass')
    expect(dialog.open).toBe(false)
    expect(view.container.querySelector('output')?.textContent).toBe(
      '비밀번호를 바꿨습니다. 다른 기기에서는 다시 로그인해야 합니다.',
    )
  })
})

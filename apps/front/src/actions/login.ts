'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { serverApi } from '@/lib/api'
import { forwardCookie, LOGIN_COOKIE, SESSION_COOKIE } from '@/lib/session'

import type { LoginError, LoginState, SecondStepState } from './login-state'

interface LoginApiError {
  code?: string
  message?: string
  attemptsLeft?: number
  retryAfterSeconds?: number
}

const LEFT_OPEN = '로그인하지 못했습니다'

/**
 * SCR-02-3 and 02-3-2 are screens of /login, so a lock of the account or of the address stays on
 * reload. What is wrong with the code or the password goes back to its form.
 */
function refused(error: LoginApiError, username: string): LoginError {
  const screen = {
    address_blocked: 'blockedUntil',
    login_locked: 'lockedUntil',
  }[error.code ?? '']
  if (screen) {
    const until = Date.now() + (error.retryAfterSeconds ?? 60) * 1000
    redirect(
      `/login?${new URLSearchParams({ [screen]: new Date(until).toISOString(), username })}`,
    )
  }
  return error.attemptsLeft === undefined
    ? { kind: 'form', message: error.message ?? LEFT_OPEN }
    : { attemptsLeft: error.attemptsLeft, kind: 'wrong' }
}

export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const username = String(formData.get('username') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const remember = formData.get('remember') === 'on'
  const values = { remember, username }
  if (!username || !password)
    return {
      error: { kind: 'form', message: '아이디와 비밀번호를 입력해 주세요' },
      values,
    }

  const api = await serverApi()
  const result = await api.post('/api/auth/login', {
    body: { password, remember, username },
  })
  if (result.isError)
    return {
      error: refused((result.error ?? {}) as LoginApiError, username),
      values,
    }
  if (result.data?.twoFactor) {
    await forwardCookie(result.response, LOGIN_COOKIE)
    redirect('/login/2fa')
  }
  await forwardCookie(result.response, SESSION_COOKIE)
  redirect('/')
}

/** SCR-02-12 [확인] and 02-13 [로그인]. */
export async function finishLogin(
  previous: SecondStepState,
  formData: FormData,
): Promise<SecondStepState> {
  const code = String(formData.get('code') ?? '').trim()
  const recovery = formData.get('recovery') === '1'
  const username = String(formData.get('username') ?? '')
  const again = (error: LoginError) => ({
    code,
    error,
    tries: previous.tries + 1,
  })
  if (!code)
    return again({
      kind: 'form',
      message: recovery ? '복구 코드를 넣어 주세요' : '인증 번호를 넣어 주세요',
    })
  const api = await serverApi()
  const result = await api.post('/api/auth/login/two-factor', {
    body: { code, recovery },
  })
  if (result.isError) {
    const error = (result.error ?? {}) as LoginApiError
    if (error.code === 'login_over')
      redirect(`/login?${new URLSearchParams({ over: '1', username })}`)
    // The key file was changed meanwhile: the page goes on with a recovery code (02-13-2).
    if (error.code === 'two_factor_secret_lost') redirect('/login/2fa')
    return again(refused(error, username))
  }
  await forwardCookie(result.response, SESSION_COOKIE)
  const jar = await cookies()
  jar.delete(LOGIN_COOKIE)
  redirect('/')
}

/** [다른 계정으로 로그인]: this login is thrown away. */
export async function abandonLogin(): Promise<void> {
  const api = await serverApi()
  await api.delete('/api/auth/login/two-factor')
  const jar = await cookies()
  jar.delete(LOGIN_COOKIE)
  redirect('/login')
}

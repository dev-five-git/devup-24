'use server'

import { redirect } from 'next/navigation'

import { serverApi } from '@/lib/api'
import { forwardSessionCookie } from '@/lib/session'

import type { LoginState } from './state'

interface LoginApiError {
  code?: string
  message?: string
  attemptsLeft?: number
  retryAfterSeconds?: number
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
  if (result.isError) {
    const error = (result.error ?? {}) as LoginApiError
    if (error.code === 'wrong_credentials')
      return {
        error: { attemptsLeft: error.attemptsLeft ?? 0, kind: 'wrong' },
        values,
      }
    if (error.code === 'login_locked')
      return {
        error: {
          kind: 'locked',
          minutes: Math.max(1, Math.ceil((error.retryAfterSeconds ?? 60) / 60)),
        },
        values,
      }
    return {
      error: {
        kind: 'form',
        message: error.message ?? '로그인하지 못했습니다',
      },
      values,
    }
  }
  await forwardSessionCookie(result.response)
  redirect('/')
}

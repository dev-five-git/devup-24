'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { serverApi } from '@/lib/api'
import { SESSION_COOKIE } from '@/lib/session'

import {
  CONFIRM_MISMATCH,
  passwordError,
  type PasswordState,
} from './account-state'

/** 비밀번호 바꾸기 (SCR-02-8): other devices are signed out, this one stays. */
export async function changePassword(
  previous: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const id = previous.id + 1
  const currentPassword = String(formData.get('currentPassword') ?? '')
  const newPassword = String(formData.get('newPassword') ?? '')
  const confirm = String(formData.get('confirmPassword') ?? '')
  if (newPassword !== confirm)
    return {
      done: false,
      error: { field: 'confirm', message: CONFIRM_MISMATCH },
      id,
    }
  const api = await serverApi()
  const result = await api.put('/api/auth/password', {
    body: { currentPassword, newPassword },
  })
  if (result.isError)
    return {
      done: false,
      error: passwordError(
        result.response?.status,
        result.error as { code?: string; message?: string } | undefined,
      ),
      id,
    }
  return { done: true, id }
}

/** [로그아웃]: straight to the login screen, no confirmation (02-7 명세). */
export async function logout(): Promise<void> {
  const api = await serverApi()
  await api.post('/api/auth/logout')
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  redirect('/login')
}

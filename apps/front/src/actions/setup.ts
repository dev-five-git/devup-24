'use server'

import { redirect } from 'next/navigation'

import { serverApi } from '@/lib/api'
import { forwardCookie, SESSION_COOKIE } from '@/lib/session'

import type { SetupState } from './setup-state'

const USERNAME = /^[A-Za-z0-9]{4,20}$/

/** Field that shows an API error, by error code. */
const FIELD_BY_CODE: Record<string, keyof SetupState['errors']> = {
  setup_code_reissued: 'setupCode',
  wrong_setup_code: 'setupCode',
}

export async function setupAction(
  _previous: SetupState,
  formData: FormData,
): Promise<SetupState> {
  const setupCode = String(formData.get('setupCode') ?? '').trim()
  const username = String(formData.get('username') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const passwordConfirm = String(formData.get('passwordConfirm') ?? '')
  const timezone = String(formData.get('timezone') ?? 'Asia/Seoul')
  const values = { setupCode, timezone, username }

  const errors: SetupState['errors'] = {}
  // Copy follows SCR-01 helpers and SCR-01-2; a malformed code is not sent, so no attempt is used.
  if (!/^\d{8}$/.test(setupCode)) errors.setupCode = '코드가 맞지 않습니다'
  if (!USERNAME.test(username))
    errors.username = '영문·숫자 4~20자로 입력해 주세요'
  if (
    password.length < 10 ||
    password.length > 128 ||
    password.toLowerCase() === username.toLowerCase()
  )
    errors.password = '아이디와 다르게 10자 이상 입력해 주세요'
  if (passwordConfirm !== password)
    errors.passwordConfirm = '위 비밀번호와 다릅니다'
  if (Object.keys(errors).length > 0) return { errors, values }

  const api = await serverApi()
  const result = await api.post('/api/setup', {
    body: { language: 'ko', password, setupCode, timezone, username },
  })
  if (result.isError) {
    const error = result.error as
      { code?: string; message?: string } | undefined
    // The page shows the SCR-01-3 lock screen with the remaining time.
    if (error?.code === 'setup_locked') redirect('/setup')
    const field = FIELD_BY_CODE[error?.code ?? ''] ?? 'form'
    return {
      errors: { [field]: error?.message ?? '설정을 마치지 못했습니다' },
      values,
    }
  }
  await forwardCookie(result.response, SESSION_COOKIE)
  redirect('/')
}

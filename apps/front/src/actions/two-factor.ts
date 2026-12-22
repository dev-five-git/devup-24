'use server'

import { revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'

import {
  type CodesAnswer,
  type TwoFactorError,
  twoFactorError,
  type TwoFactorSetup,
} from './two-factor-state'

const PAGE = '/settings/security'

/** [켜기]: a new key for the authenticator app; nothing is on yet. null when there was none. */
export async function beginTwoFactor(): Promise<TwoFactorSetup | null> {
  const api = await serverApi()
  const result = await api.post('/api/two-factor/setup')
  return result.data ?? null
}

/** 켜기 1단계 [다음]: on with the app's number, answered with the recovery codes. */
export async function turnOnTwoFactor(code: string): Promise<CodesAnswer> {
  const api = await serverApi()
  const result = await api.post('/api/two-factor/enable', { body: { code } })
  if (!result.data) return { error: twoFactorError(result.error) }
  revalidatePath(PAGE)
  return { codes: result.data.codes }
}

/** [복구 코드 새로 받기]: the old ones stop working at once. */
export async function renewCodes(password: string): Promise<CodesAnswer> {
  const api = await serverApi()
  const result = await api.post('/api/two-factor/recovery-codes', {
    body: { password },
  })
  if (!result.data) return { error: twoFactorError(result.error) }
  revalidatePath(PAGE)
  return { codes: result.data.codes }
}

/** [끄기]; null once it is off. */
export async function turnOffTwoFactor(
  password: string,
  code: string,
): Promise<TwoFactorError | null> {
  const api = await serverApi()
  const result = await api.post('/api/two-factor/disable', {
    body: { code, password },
  })
  if (!result.data) return twoFactorError(result.error)
  revalidatePath(PAGE)
  return null
}

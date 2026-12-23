'use server'

import { refresh, revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'
import type { Periods } from '@/lib/retention'

import type { AddressCheck } from './settings-state'

/** Both 보관 기간 at once [저장]; the sentence when they were not saved. */
export async function saveRetention(periods: Periods): Promise<string | null> {
  const api = await serverApi()
  const result = await api.put('/api/settings/retention', {
    body: periods,
  })
  if (!result.data)
    return '보관 기간을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'
  revalidatePath('/settings/data')
  return null
}

/** 새 버전 확인 on or off (SCR-13-7). false when it was not saved. */
export async function saveUpdateCheck(enabled: boolean): Promise<boolean> {
  const api = await serverApi()
  const result = await api.put('/api/system/update', { body: { enabled } })
  if (!result.data) return false
  // The banner and the sidebar's version line follow it on every screen.
  revalidatePath('/', 'layout')
  return true
}

/** Checks now, once the switch is turned on, instead of at the next day's turn. */
export async function checkForUpdate(): Promise<void> {
  const api = await serverApi()
  await api.post('/api/system/update/check')
  revalidatePath('/', 'layout')
}

/** ✕ on '외부 접속 주소가 비어 있습니다' (SCR-03-D2). */
export async function dismissAddressNotice(): Promise<void> {
  const api = await serverApi()
  await api.post('/api/settings/external-url/dismiss')
  refresh()
}

/** 외부 접속 주소 [연결 확인] (13-7); null when this server could not ask at all. */
export async function checkAddress(url: string): Promise<AddressCheck | null> {
  const api = await serverApi()
  const result = await api.post('/api/settings/external-url/check', {
    body: { url },
  })
  return result.data ?? null
}

/** 외부 접속 주소 [저장]; empty takes it away. false when it was not saved. */
export async function saveAddress(url: string): Promise<boolean> {
  const api = await serverApi()
  const result = await api.put('/api/settings/external-url', {
    body: { url: url || null },
  })
  if (!result.data) return false
  // The 신호 주소 of every batch job is made from it.
  revalidatePath('/', 'layout')
  return true
}

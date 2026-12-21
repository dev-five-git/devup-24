'use server'

import { refresh } from 'next/cache'

import { serverApi } from '@/lib/api'

/** ✕ on 새 버전 안내 (SCR-03-10): 이 버전 다시 안 보기. */
export async function dismissUpdate(formData: FormData): Promise<void> {
  const version = String(formData.get('version') ?? '')
  if (!version) return
  const api = await serverApi()
  await api.post('/api/system/update/dismiss', { body: { version } })
  refresh()
}

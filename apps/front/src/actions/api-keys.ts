'use server'

import { refresh } from 'next/cache'

import { serverApi } from '@/lib/api'
import type { KeyRole } from '@/lib/api-keys'

export interface NewKey {
  name: string
  customerId: number
  role: KeyRole
  /** '2027-12-22'; null: 만료 없음. */
  expiresOn: string | null
}

/** 발급 (12-2): the key, told this once; null when none was made. */
export async function issueKey(input: NewKey): Promise<string | null> {
  const api = await serverApi()
  const result = await api.post('/api/keys', { body: input })
  if (!result.data) return null
  refresh()
  return result.data.key
}

/** [끄기] and [켜기]. false: it is as it was. */
export async function switchKey(id: number, on: boolean): Promise<boolean> {
  const api = await serverApi()
  const result = await api.put('/api/keys/{id}', {
    body: { on },
    params: { id },
  })
  // Also when it was not done: it may have expired, or be gone, since the list was drawn.
  refresh()
  return Boolean(result.data)
}

export async function deleteKey(id: number): Promise<boolean> {
  const api = await serverApi()
  const result = await api.delete('/api/keys/{id}', { params: { id } })
  refresh()
  return Boolean(result.data)
}

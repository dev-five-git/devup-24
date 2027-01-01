'use server'

import { refresh, revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'

import type { BulkKind } from './bulk-state'
import type { PauseState } from './pause-state'

function idOf(formData: FormData): number | null {
  const id = Number(formData.get('id'))
  return Number.isInteger(id) && id > 0 ? id : null
}

/** [일시 정지] / [다시 켜기] on 감시 상세. */
export async function togglePause(
  previous: PauseState,
  formData: FormData,
): Promise<PauseState> {
  const id = idOf(formData)
  if (id === null) return previous
  const api = await serverApi()
  const kind: BulkKind = formData.get('paused') === 'true' ? 'resume' : 'pause'
  const { data } = await api.post(`/api/monitors/{id}/${kind}`, {
    params: { id },
  })
  const state = { id: previous.id + 1, kind }
  if (!data) return { ...state, failed: true }
  // The outage a pause closes is in the sidebar's 장애 이력 count too.
  revalidatePath('/', 'layout')
  return 'closedIncidents' in data
    ? { ...state, closed: data.closedIncidents }
    : state
}

/** 04-3 [다시 만들기]: a new push address; the old one stops at once. Whether it was made. */
export async function rotateToken(formData: FormData): Promise<boolean> {
  const id = idOf(formData)
  if (id === null) return false
  const api = await serverApi()
  const { isError } = await api.post('/api/monitors/{id}/heartbeat-token', {
    params: { id },
  })
  if (isError) return false
  refresh()
  return true
}

/** 04-6 [삭제]. Answers with the page to open, the dashboard with "삭제했습니다"; without one it failed. */
export async function deleteMonitor(
  formData: FormData,
): Promise<{ to?: string }> {
  const id = idOf(formData)
  if (id === null) return {}
  const api = await serverApi()
  const { isError } = await api.delete('/api/monitors/{id}', { params: { id } })
  return isError ? {} : { to: '/?deleted=1' }
}

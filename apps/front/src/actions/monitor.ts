'use server'

import { refresh, revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { serverApi } from '@/lib/api'

function idOf(formData: FormData): number | null {
  const id = Number(formData.get('id'))
  return Number.isInteger(id) && id > 0 ? id : null
}

/** [일시 정지] / [다시 켜기] on 감시 상세. */
export async function togglePause(formData: FormData): Promise<void> {
  const id = idOf(formData)
  if (id === null) return
  const api = await serverApi()
  const path =
    formData.get('paused') === 'true'
      ? '/api/monitors/{id}/resume'
      : '/api/monitors/{id}/pause'
  await api.post(path, { params: { id } })
  refresh()
}

/** 04-3 [다시 만들기]: a new push address; the old one stops at once. */
export async function rotateToken(formData: FormData): Promise<void> {
  const id = idOf(formData)
  if (id === null) return
  const api = await serverApi()
  await api.post('/api/monitors/{id}/heartbeat-token', { params: { id } })
  refresh()
}

/** 04-6 [삭제]: then the dashboard with "삭제했습니다". */
export async function deleteMonitor(formData: FormData): Promise<void> {
  const id = idOf(formData)
  if (id === null) return
  const api = await serverApi()
  await api.delete('/api/monitors/{id}', { params: { id } })
  // The monitor's outages went with it: the sidebar's 장애 이력 count must drop too.
  revalidatePath('/', 'layout')
  redirect('/?deleted=1')
}

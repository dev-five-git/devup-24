'use server'

import { refresh } from 'next/cache'

import { serverApi } from '@/lib/api'
import type { DraftBody, DraftErrors, Plan } from '@/lib/maintenance-form'
import { MAINTENANCE_TABS } from '@/lib/maintenances'

/** How a button of 점검 일정 went. 'over': the turn had ended already. */
export type TurnAnswer = 'done' | 'over' | 'failed'

const over = (error: unknown) =>
  (error as { code?: string } | undefined)?.code === 'maintenance_over'

/** [30분 늘리기]: when it ends now. */
export async function extendTurn(
  id: number,
): Promise<{ endsAt: string } | Exclude<TurnAnswer, 'done'>> {
  const api = await serverApi()
  const result = await api.post('/api/maintenances/turns/{id}/extend', {
    params: { id },
  })
  if (!result.data && !over(result.error)) return 'failed'
  refresh()
  return result.data ? { endsAt: result.data.endsAt } : 'over'
}

/** [지금 끝내기]. */
export async function endTurn(id: number): Promise<TurnAnswer> {
  const api = await serverApi()
  const result = await api.post('/api/maintenances/turns/{id}/end', {
    params: { id },
  })
  if (!result.data && !over(result.error)) return 'failed'
  refresh()
  return result.data ? 'done' : 'over'
}

/** [점검 취소] · [모두 취소]. One that is gone already is as good as cancelled. */
export async function cancelMaintenance(id: number): Promise<boolean> {
  const api = await serverApi()
  const result = await api.delete('/api/maintenances/{id}', { params: { id } })
  const gone =
    (result.error as { code?: string } | undefined)?.code === 'not_found'
  if (!result.data && !gone) return false
  refresh()
  return true
}

export interface SaveAnswer {
  errors?: DraftErrors
  /** The sentence when no field is to blame. */
  message?: string
  /** Saved: the list to open. */
  to?: string
}

const FIELDS = ['title', 'starts', 'ends', 'days', 'at', 'until', 'targets']

/** [저장] of 점검 일정 추가 (no id) and 수정. */
export async function saveMaintenance(
  id: number | null,
  body: DraftBody,
): Promise<SaveAnswer> {
  const api = await serverApi()
  const result = id
    ? await api.put('/api/maintenances/{id}', { body, params: { id } })
    : await api.post('/api/maintenances', { body })
  if (result.data) {
    // One that began at once is under 진행 중.
    const tab =
      result.data.runningUntil && !result.data.repeat ? 'running' : 'upcoming'
    const list = MAINTENANCE_TABS[tab]
    return { to: `${list}${list.includes('?') ? '&' : '?'}saved=1` }
  }
  const error = result.error as { code?: string; message?: string } | undefined
  if (error?.code && FIELDS.includes(error.code))
    return { errors: { [error.code]: error.message } }
  return {
    message:
      id && error?.code === 'not_found'
        ? '이미 끝났거나 취소한 점검입니다. 목록에서 다시 확인해 주세요.'
        : '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
  }
}

/** 앞으로 5번 and what it overlaps, asked as the times change; null when it cannot be told. */
export async function planTurns(
  id: number | null,
  schedule: DraftBody,
): Promise<Plan | null> {
  const api = await serverApi()
  const result = await api.post('/api/maintenances/plan', {
    body: { id, schedule },
  })
  return result.data ?? null
}

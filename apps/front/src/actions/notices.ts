'use server'

import { revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'
import type { NoticeState } from '@/lib/public-status'

export interface NoticeResult {
  ok: boolean
  /** Why it was not posted, in Korean. */
  message: string | null
  /** The page to open now. */
  to?: string
}

const FAILED = '게시하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'

function refused(error: unknown, fallback = FAILED): NoticeResult {
  const message = (error as { message?: string } | undefined)?.message ?? ''
  return { message: /[가-힣]/.test(message) ? message : fallback, ok: false }
}

/** 08-4 [게시]: the notice and its first 기록; then the 장애 공지 tab says so. */
export async function createNotice(
  pageId: number,
  input: {
    title: string
    state: NoticeState
    body: string
    affected: number[]
    incidentId: number | null
  },
): Promise<NoticeResult> {
  const api = await serverApi()
  const result = await api.post('/api/status-pages/{id}/notices', {
    body: { ...input, incidentId: input.incidentId ?? undefined },
    params: { id: pageId },
  })
  if (!result.data) return refused(result.error)
  return {
    message: null,
    ok: true,
    to: `/status-pages/${pageId}/notices?posted=1`,
  }
}

/** 08-5 새 기록 [게시]. */
export async function addRecord(
  pageId: number,
  noticeId: number,
  input: { state: NoticeState; body: string },
): Promise<NoticeResult> {
  const api = await serverApi()
  const result = await api.post('/api/notices/{id}/updates', {
    body: input,
    params: { id: noticeId },
  })
  if (!result.data) return refused(result.error)
  revalidatePath(`/status-pages/${pageId}/notices`, 'layout')
  return { message: null, ok: true }
}

/** 08-5 기록 [수정]. */
export async function editRecord(
  pageId: number,
  noticeId: number,
  recordId: number,
  input: { state: NoticeState; body: string },
): Promise<NoticeResult> {
  const api = await serverApi()
  const result = await api.put('/api/notices/{id}/updates/{updateId}', {
    body: input,
    params: { id: noticeId, updateId: recordId },
  })
  if (!result.data)
    return refused(
      result.error,
      '고치지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  revalidatePath(`/status-pages/${pageId}/notices`, 'layout')
  return { message: null, ok: true }
}

/** 08-5 [제목·영향 고치기] [저장]: title and 영향받는 서비스 only; the 기록 stay as they are. */
export async function editNotice(
  pageId: number,
  noticeId: number,
  input: { title: string; affected: number[] },
): Promise<NoticeResult> {
  const api = await serverApi()
  const result = await api.put('/api/notices/{id}', {
    body: input,
    params: { id: noticeId },
  })
  if (!result.data)
    return refused(
      result.error,
      '고치지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  revalidatePath(`/status-pages/${pageId}/notices`, 'layout')
  return { message: null, ok: true }
}

/** 08-5 [공지 삭제]: back to the tab, which says so. */
export async function deleteNotice(
  pageId: number,
  noticeId: number,
): Promise<NoticeResult> {
  const api = await serverApi()
  const result = await api.delete('/api/notices/{id}', {
    params: { id: noticeId },
  })
  if (!result.data)
    return refused(
      result.error,
      '삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  return {
    message: null,
    ok: true,
    to: `/status-pages/${pageId}/notices?deleted=1`,
  }
}

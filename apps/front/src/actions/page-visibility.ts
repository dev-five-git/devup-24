'use server'

import { revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'
import type { PageVisibility } from '@/lib/domain-text'

export type VisibilityResult =
  | { saved: PageVisibility }
  /** `domain`: what is wrong with the typed one, shown under its box. */
  | { saved?: undefined; domain?: string; message?: string }

const FAILED = '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'

/** 08-6 [저장]: the four cards at once; a refusal keeps every value on the screen. */
export async function saveVisibility(
  id: number,
  input: {
    domain: string | null
    isPublished: boolean
    isPrivate: boolean
    password: string | null
    poweredBy: boolean
  },
): Promise<VisibilityResult> {
  const api = await serverApi()
  const { data, error } = await api.put('/api/status-pages/{id}/visibility', {
    body: input,
    params: { id },
  })
  if (data) {
    // [공개 화면 열기] and the list show the address and 비공개.
    revalidatePath('/status-pages', 'layout')
    return { saved: data as PageVisibility }
  }
  const { code = '', message = '' } = (error ?? {}) as {
    code?: string
    message?: string
  }
  return code.startsWith('domain') || code === 'external_url_needed'
    ? { domain: message }
    : { message: FAILED }
}

/**
 * [지금 다시 확인], and the first look after saving. `proof`: what this browser was answered at the
 * domain. null when the server could not be asked.
 */
export async function checkDomain(
  id: number,
  proof: string | null,
): Promise<PageVisibility | null> {
  const api = await serverApi()
  const { data } = await api.post('/api/status-pages/{id}/domain/check', {
    body: { proof },
    params: { id },
  })
  if (!data) return null
  revalidatePath('/status-pages', 'layout')
  return data as PageVisibility
}

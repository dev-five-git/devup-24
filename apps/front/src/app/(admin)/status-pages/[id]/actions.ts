'use server'

import { revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'
import type { EditorErrors } from '@/lib/status-page-editor'

export type SaveResult =
  { ok: true } | { ok: false; errors: EditorErrors; message: string | null }

/** 08-2 [저장]: the whole page at once; a refusal keeps every value in the editor. */
export async function savePage(
  id: number,
  input: {
    customerId: number
    slug: string
    title: string
    description: string | null
    logoUrl: string | null
    logoAlt: string | null
    language: string
    timezone: string
    footer: string | null
    monitors: {
      monitorId: number
      displayName: string | null
      groupName: string | null
    }[]
  },
): Promise<SaveResult> {
  const api = await serverApi()
  const result = await api.put('/api/status-pages/{id}', {
    body: input,
    params: { id },
  })
  if (result.data) {
    revalidatePath('/status-pages')
    return { ok: true }
  }
  const message =
    (result.error as { message?: string } | undefined)?.message ?? ''
  if (message.includes('주소 이름'))
    return { errors: { slug: message }, message: null, ok: false }
  if (message.includes('대체 글'))
    return { errors: { logoAlt: message }, message: null, ok: false }
  return {
    errors: {},
    message: /[가-힣]/.test(message)
      ? message
      : '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    ok: false,
  }
}

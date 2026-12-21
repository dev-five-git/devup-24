'use server'

import { revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'

export interface NoteState {
  /** Counts saves, so the toast plays again for each. */
  saved: number
  error: string | null
}

/** 메모 저장 (SCR-06-2): up to 1,000 characters; an empty note clears it. */
export async function saveNote(
  prev: NoteState,
  data: FormData,
): Promise<NoteState> {
  const id = Number(data.get('id'))
  const note = String(data.get('note') ?? '')
  const api = await serverApi()
  const result = await api.put('/api/incidents/{id}/note', {
    body: { note },
    params: { id },
  })
  if (!result.data)
    return {
      error: '메모를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      saved: prev.saved,
    }
  revalidatePath(`/incidents/${id}`)
  return { error: null, saved: prev.saved + 1 }
}

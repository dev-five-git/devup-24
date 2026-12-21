'use server'

import { revalidatePath } from 'next/cache'

import { serverApi } from '@/lib/api'

/** 확인 기록 보관 기간 [저장]; the sentence when it was not saved. */
export async function saveRetention(days: number): Promise<string | null> {
  const api = await serverApi()
  const result = await api.put('/api/settings/retention', {
    body: { checkDays: days },
  })
  if (!result.data)
    return '보관 기간을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'
  revalidatePath('/settings')
  return null
}

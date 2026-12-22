'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { serverApi } from '@/lib/api'
import { slugError } from '@/lib/status-pages'

import type { CreatePageState } from './status-pages-state'

/** 08-1 [만들고 편집하기]: makes the page, then opens 08-2 편집. */
export async function createPage(
  _prev: CreatePageState,
  data: FormData,
): Promise<CreatePageState> {
  const title = String(data.get('title') ?? '').trim()
  const slug = String(data.get('slug') ?? '').trim()
  const errors: CreatePageState['errors'] = {}
  if (!title) errors.title = '제목을 넣어 주세요'
  else if ([...title].length > 100)
    errors.title = '제목은 100자까지 쓸 수 있습니다'
  const bad = slugError(slug)
  if (bad) errors.slug = bad
  if (Object.keys(errors).length) return { errors, message: null }
  const api = await serverApi()
  const result = await api.post('/api/status-pages', {
    body: {
      customerId: Number(data.get('customerId')),
      monitors: [],
      slug,
      title,
    },
  })
  if (!result.data) {
    const message =
      (result.error as { message?: string } | undefined)?.message ?? ''
    if (message.includes('주소 이름'))
      return { errors: { slug: message }, message: null }
    return {
      errors: {},
      message: /[가-힣]/.test(message)
        ? message
        : '만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    }
  }
  revalidatePath('/status-pages')
  redirect(`/status-pages/${result.data.id}`)
}

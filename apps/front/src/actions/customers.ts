'use server'

import { refresh, revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { serverApi } from '@/lib/api'
import {
  CUSTOMER_COOKIE,
  CUSTOMER_NAME_MAX,
  CUSTOMER_NOTE_MAX,
  EVERY_CUSTOMER,
  listOf,
} from '@/lib/customer'

import type { CustomerFormState, CustomerImpact } from './customers-state'

const YEAR = 365 * 24 * 60 * 60

async function remember(id: number | null) {
  const jar = await cookies()
  jar.set(CUSTOMER_COOKIE, id === null ? EVERY_CUSTOMER : String(id), {
    httpOnly: true,
    maxAge: YEAR,
    path: '/',
    sameSite: 'lax',
  })
  // Every screen the browser already holds is the previous customer's.
  revalidatePath('/', 'layout')
}

/** 고객 바꾸기 (03-5) and [열기] (11): remembers the customer (null: 전체 보기) and shows it. */
export async function chooseCustomer(
  id: number | null,
  pathname: string,
): Promise<void> {
  await remember(id)
  redirect(listOf(pathname))
}

const FAILED = '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'

/**
 * 고객 추가 · 고객 수정 (11-2). A new customer becomes the chosen one and its empty 대시보드
 * opens; an edit answers with `saved` for the list's toast.
 */
export async function saveCustomer(
  prev: CustomerFormState,
  data: FormData,
): Promise<CustomerFormState> {
  const text = (name: string) => String(data.get(name) ?? '').trim()
  const id = Number(data.get('id')) || null
  const name = text('name')
  const description = text('description')
  const errors: CustomerFormState['errors'] = {}
  if (!name) errors.name = '고객 이름을 넣어 주세요.'
  else if ([...name].length > CUSTOMER_NAME_MAX)
    errors.name = `고객 이름은 ${CUSTOMER_NAME_MAX}자까지 쓸 수 있습니다.`
  if ([...description].length > CUSTOMER_NOTE_MAX)
    errors.description = `설명은 ${CUSTOMER_NOTE_MAX}자까지 쓸 수 있습니다.`
  if (Object.keys(errors).length) return { ...prev, errors, message: null }
  const api = await serverApi()
  const timezone = text('timezone')
  const body = {
    description: description || null,
    name,
    // The install's own zone is kept as "none", so the customer follows it when it changes.
    timezone: timezone === text('installZone') ? null : timezone,
  }
  const result = id
    ? await api.put('/api/customers/{id}', { body, params: { id } })
    : await api.post('/api/customers', { body })
  if (!result.data) {
    const error = result.error as { code?: string } | undefined
    return error?.code === 'duplicate_name'
      ? {
          ...prev,
          errors: { name: '이미 있는 고객 이름입니다.' },
          message: null,
        }
      : { ...prev, errors: {}, message: FAILED }
  }
  if (!id) {
    await remember(result.data.id)
    redirect('/')
  }
  refresh()
  return { errors: {}, message: null, saved: prev.saved + 1 }
}

/** What goes with the customer (11-3); null when it could not be counted. */
export async function customerImpact(
  id: number,
): Promise<CustomerImpact | null> {
  const api = await serverApi()
  const result = await api.get('/api/customers/{id}/impact', { params: { id } })
  return result.data ?? null
}

/** 고객 삭제 (11-3): all of it or none of it. false: nothing was deleted. */
export async function deleteCustomer(
  id: number,
  name: string,
): Promise<boolean> {
  const api = await serverApi()
  const result = await api.delete('/api/customers/{id}', {
    params: { id },
    query: { name },
  })
  if (!result.data) return false
  refresh()
  return true
}

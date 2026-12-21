'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { serverApi } from '@/lib/api'
import {
  type FieldErrors,
  type MonitorValues,
  readValues,
  toInput,
  validate,
} from '@/lib/monitor-form'

import type { MonitorFormState, TestLine } from './form-state'

interface ApiProblem {
  message?: string
  errors?: { message: string; path?: string }[]
}

/** Fields the API names in its 422 answer (garde paths are the camelCase field names). */
const API_FIELDS: Partial<Record<string, keyof MonitorValues>> = {
  acceptedStatusCodes: 'acceptedStatusCodes',
  dnsExpected: 'dnsExpected',
  jsonPath: 'jsonPath',
  name: 'name',
  port: 'port',
  target: 'target',
  timeoutSeconds: 'timeoutSeconds',
}

function problem(error: unknown): {
  errors: FieldErrors
  message: string | null
} {
  const p = (error ?? {}) as ApiProblem
  const errors: FieldErrors = {}
  for (const e of p.errors ?? []) {
    const field = e.path ? API_FIELDS[e.path] : undefined
    if (field) errors[field] = e.message
  }
  const unplaced = (p.errors ?? []).find((e) => !(e.path && API_FIELDS[e.path]))
  return {
    errors,
    message:
      p.message ??
      unplaced?.message ??
      (Object.keys(errors).length
        ? null
        : '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'),
  }
}

function testLine(r: {
  ok: boolean
  statusCode?: number | null
  latencyMs?: number | null
  summary?: string | null
  certExpiresAt?: string | null
  testedAt: string
}): TestLine {
  const parts = r.ok
    ? [
        '성공',
        r.statusCode ? `응답 코드 ${r.statusCode}` : null,
        r.latencyMs == null
          ? null
          : r.latencyMs < 1
            ? '1ms 미만'
            : `${r.latencyMs}ms`,
        r.certExpiresAt
          ? `인증서 만료 ${Math.ceil((new Date(r.certExpiresAt).getTime() - new Date(r.testedAt).getTime()) / 86_400_000)}일 남음`
          : null,
      ]
    : ['실패', r.summary ?? '접속 실패']
  return {
    at: r.testedAt,
    ok: r.ok,
    text: parts.filter(Boolean).join(' · '),
  }
}

/**
 * 감시 대상 추가·수정 (SCR-05, 05-7): [지금 시험] runs one check with what is typed;
 * [저장] creates or updates, then goes to 감시 상세 (04-4 toast). Errors keep every value
 * (05-6 11:12133).
 */
export async function monitorAction(
  prev: MonitorFormState,
  data: FormData,
): Promise<MonitorFormState> {
  const values = readValues(data)
  const version = prev.version + 1
  const testing = data.get('intent') === 'test'
  const errors = validate(values)
  if (Object.keys(errors).length)
    return {
      errors,
      message: null,
      test: testing ? null : prev.test,
      values,
      version,
    }
  const api = await serverApi()
  const body = toInput(values, Number(data.get('customerId')))
  if (testing) {
    const result = await api.post('/api/monitors/test', { body })
    if (!result.data)
      return { ...problem(result.error), test: null, values, version }
    return {
      errors: {},
      message: null,
      test: testLine(result.data),
      values,
      version,
    }
  }
  const id = Number(data.get('id'))
  const result =
    id > 0
      ? await api.put('/api/monitors/{id}', { body, params: { id } })
      : await api.post('/api/monitors', { body })
  if (!result.data)
    return { ...problem(result.error), test: prev.test, values, version }
  revalidatePath('/', 'layout')
  redirect(
    id > 0
      ? `/monitors/${id}?saved=1`
      : `/monitors/${result.data.id}?created=1`,
  )
}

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

import type { MonitorFormState, TestLine } from './monitor-form-state'

interface ApiProblem {
  message?: string
  errors?: { message: string; path?: string }[]
}

/** Fields the API names in its 422 answer, by camelCase name (garde paths are snake_case). */
const API_FIELDS: Partial<Record<string, keyof MonitorValues>> = {
  acceptedStatusCodes: 'acceptedStatusCodes',
  dnsExpected: 'dnsExpected',
  dnsResolver: 'dnsResolver',
  intervalSeconds: 'intervalSeconds',
  jsonExpected: 'jsonExpected',
  jsonPath: 'jsonPath',
  name: 'name',
  port: 'port',
  target: 'target',
  timeoutSeconds: 'timeoutSeconds',
}

const camel = (path: string) =>
  path.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())

const SAVE_FAILED = '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'

/**
 * Only Korean reaches the screen: the API's own refusals are Korean, but a field check of the
 * validation library says "greater than 300"; that becomes a plain ask to look at the field.
 */
const shown = (message: string, fallback: string) =>
  /[가-힣]/.test(message) ? message : fallback

/** The 인증 the monitor has stays as it is: same kind, no new token or password typed. */
function keepsSecret(v: MonitorValues): boolean {
  if (!v.authSaved || v.authKind !== v.authSaved) return false
  return v.authKind === 'bearer' ? !v.authToken : !v.authPassword
}

function problem(error: unknown): {
  errors: FieldErrors
  message: string | null
} {
  const p = (error ?? {}) as ApiProblem
  const errors: FieldErrors = {}
  const fieldOf = (path?: string) =>
    path ? API_FIELDS[camel(path)] : undefined
  for (const e of p.errors ?? []) {
    const field = fieldOf(e.path)
    if (field) errors[field] = shown(e.message, '이 값을 다시 확인해 주세요')
  }
  const unplaced = (p.errors ?? []).find((e) => !fieldOf(e.path))
  const message = p.message ?? unplaced?.message
  return {
    errors,
    message: message
      ? shown(message, SAVE_FAILED)
      : Object.keys(errors).length
        ? null
        : SAVE_FAILED,
  }
}

interface TestAnswer {
  ok: boolean
  statusCode?: number | null
  latencyMs?: number | null
  message?: string | null
  summary?: string | null
  certExpiresAt?: string | null
  observed?: string[]
  replies?: number | null
  sent?: number | null
  testedAt: string
}

/** 꺼낸 값 sentence of 05-3, by 비교 방법; the value stays in brackets, never before a particle. */
const JSON_LEADS: Record<string, string> = {
  contains: '꺼낸 값에 기대값이 들어 있습니다',
  eq: '꺼낸 값이 기대값과 같습니다',
  gt: '꺼낸 값이 기대값보다 큽니다',
  lt: '꺼낸 값이 기대값보다 작습니다',
  ne: '꺼낸 값이 기대값과 다릅니다',
}

function latency(ms: number | null | undefined): string | null {
  if (ms == null) return null
  return ms < 1 ? '1ms 미만' : `${ms}ms`
}

/**
 * 시험 결과 by kind (05-2 4:4311, 05-2-2 14:12153, 05-3 11:11817, 05-5 11:12756, 05-5-2
 * 11:13070, 05-5-3 11:13338): the headline, then what the check saw.
 */
function testLine(v: MonitorValues, r: TestAnswer): TestLine {
  const line = (text: (string | null | undefined)[], lead: string | null) => ({
    at: r.testedAt,
    lead,
    ok: r.ok,
    text: text.filter(Boolean).join(' · '),
  })
  const observed = r.observed ?? []
  if (!r.ok) {
    const replies =
      v.kind === 'ping' && r.sent ? `응답 ${r.replies ?? 0}/${r.sent}` : null
    return line(['실패', r.summary ?? '접속 실패', replies], null)
  }
  switch (v.kind) {
    case 'dns': {
      const first = observed[0]
      const more = observed.length > 1 ? ` 외 ${observed.length - 1}개` : ''
      return line(
        ['성공', first ? `${first}${more}` : null, latency(r.latencyMs)],
        `${v.dnsRecordType.toUpperCase()} 레코드 ${observed.length}개를 받았습니다.`,
      )
    }
    case 'port':
      return line(
        ['성공', '연결됨', latency(r.latencyMs)],
        `${v.target}:${v.port}에 연결했습니다. 데이터는 보내지 않습니다.`,
      )
    case 'ping':
      return line(
        ['성공', `응답 ${r.replies}/${r.sent}`, latency(r.latencyMs)],
        `${v.target} 서버가 응답했습니다.`,
      )
    case 'json':
      return line(
        [
          '성공',
          r.statusCode ? `응답 코드 ${r.statusCode}` : null,
          latency(r.latencyMs),
        ],
        `${JSON_LEADS[v.jsonOperator] ?? JSON_LEADS.eq} (${observed[0] ?? ''}).`,
      )
    default: {
      const days = r.certExpiresAt
        ? Math.ceil(
            (new Date(r.certExpiresAt).getTime() -
              new Date(r.testedAt).getTime()) /
              86_400_000,
          )
        : null
      return line(
        [
          '성공',
          r.statusCode ? `응답 코드 ${r.statusCode}` : null,
          latency(r.latencyMs),
          days === null ? null : `인증서 만료 ${days}일 남음`,
          // 응답 글자 확인 on: what the check found (‘로그인’ 글자를 찾았습니다).
          v.keyword ? r.message : null,
        ],
        null,
      )
    }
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
  const intent = data.get('intent')
  const testing = intent === 'test' || intent === 'peek'
  // [응답 보기] only needs the address and the headers sent there: the path is what the person is
  // looking for.
  const errors =
    intent === 'peek'
      ? Object.fromEntries(
          Object.entries(validate(values)).filter(
            ([k]) => k === 'target' || k === 'requestHeaders',
          ),
        )
      : validate(values)
  if (Object.keys(errors).length)
    return {
      errors,
      message: null,
      peek: prev.peek,
      test: testing ? null : prev.test,
      values,
      version,
    }
  const api = await serverApi()
  const id = Number(data.get('id'))
  const body = {
    ...toInput(values, Number(data.get('customerId'))),
    // [지금 시험]: whose saved headers the dots stand for.
    savedId: id > 0 ? id : null,
  }
  // 05-7: a saved token or password never leaves the server; left empty, its dots go back and it
  // stays.
  if (id > 0 && keepsSecret(values)) {
    const saved = await api.get('/api/monitors/{id}', { params: { id } })
    const header = saved.data?.requestHeaders.Authorization
    if (values.authKind === 'basic' && saved.data?.authUser !== values.authUser)
      return {
        errors: { authPassword: '아이디를 바꾸면 비밀번호도 새로 넣어 주세요' },
        message: null,
        peek: prev.peek,
        test: testing ? null : prev.test,
        values,
        version,
      }
    if (header)
      body.requestHeaders = { ...body.requestHeaders, Authorization: header }
  }
  if (testing) {
    // [응답 보기] asks before a name is typed; the API wants one, so the address stands in.
    const tried = body.name.trim() ? body : { ...body, name: values.target }
    const result = await api.post('/api/monitors/test', { body: tried })
    if (!result.data)
      return {
        ...problem(result.error),
        peek: prev.peek,
        test: null,
        values,
        version,
      }
    return {
      errors: {},
      message: null,
      ...(intent === 'peek'
        ? // [응답 보기] shows the body only; the last 시험 결과 stays as it was.
          {
            peek: {
              body: result.data.body ?? null,
              failure:
                result.data.body == null
                  ? (result.data.summary ?? '응답을 받지 못했습니다')
                  : null,
            },
            test: prev.test,
          }
        : { peek: prev.peek, test: testLine(values, result.data) }),
      values,
      version,
    }
  }
  const result =
    id > 0
      ? await api.put('/api/monitors/{id}', { body, params: { id } })
      : await api.post('/api/monitors', { body })
  if (!result.data)
    return {
      ...problem(result.error),
      peek: prev.peek,
      test: prev.test,
      values,
      version,
    }
  revalidatePath('/', 'layout')
  redirect(
    id > 0
      ? `/monitors/${id}?saved=1`
      : `/monitors/${result.data.id}?created=1`,
  )
}

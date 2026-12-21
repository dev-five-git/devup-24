import type { MonitorKind } from '@/components/dashboard/labels'

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head'
export type DnsRecordType = 'a' | 'aaaa' | 'cname' | 'mx' | 'ns' | 'txt'
export type KeywordRule = 'present' | 'absent'

/** A choice of a select: value as sent, label as shown. */
export interface Choice {
  value: string
  label: string
}

/** "20초", "2분", "1시간", "하루" (05 확인 주기·시간 제한·유예 시간). */
export function secondsLabel(seconds: number): string {
  if (seconds % 86_400 === 0 && seconds >= 86_400) {
    const days = seconds / 86_400
    return days === 1 ? '하루' : `${days}일`
  }
  if (seconds % 3600 === 0) return `${seconds / 3600}시간`
  if (seconds % 60 === 0 && seconds > 60) return `${seconds / 60}분`
  return `${seconds}초`
}

const seconds = (values: number[]): Choice[] =>
  values.map((v) => ({ label: secondsLabel(v), value: String(v) }))

/** 확인 주기: 최소 20초 · 최대 24시간 (4:4311). */
export const INTERVALS = seconds([
  20, 30, 60, 120, 300, 600, 1800, 3600, 21_600, 43_200, 86_400,
])
/** 시간 제한: shorter than the interval. */
export const TIMEOUTS = seconds([5, 10, 15, 30, 60, 90, 120])
/** 장애로 볼 연속 실패, 회복으로 볼 연속 성공: 1~10번. */
export const COUNTS: Choice[] = Array.from({ length: 10 }, (_, i) => ({
  label: `${i + 1}번`,
  value: String(i + 1),
}))
/** 장애가 이어질 때 다시 알림: 끔 · 10분 · 30분 · 1시간 · 6시간 · 24시간. */
export const RENOTIFY: Choice[] = [
  { label: '끔', value: '' },
  { label: '10분', value: '10' },
  { label: '30분', value: '30' },
  { label: '1시간', value: '60' },
  { label: '6시간', value: '360' },
  { label: '24시간', value: '1440' },
]
/** 배치 작업 예상 주기: 1분 ~ 30일 (11:12442). */
export const JOB_INTERVALS = seconds([
  60, 300, 600, 1800, 3600, 21_600, 43_200, 86_400, 604_800, 2_592_000,
])
/** 배치 작업 유예 시간: 기본 5분. */
export const GRACES = seconds([60, 300, 600, 1800, 3600, 21_600, 86_400])
export const METHODS: Choice[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
].map((m) => ({ label: m, value: m.toLowerCase() }))
/** 리다이렉션 따라가기. */
export const REDIRECTS: Choice[] = [
  { label: '따라가지 않음', value: '0' },
  { label: '5번', value: '5' },
  { label: '10번', value: '10' },
  { label: '20번', value: '20' },
]
/** 인증서 만료 알림. */
export const CERT_DAYS = [30, 14, 7, 1]

/** Everything the form holds, as strings — what the inputs show and send back. */
export interface MonitorValues {
  kind: MonitorKind
  name: string
  tags: string[]
  target: string
  port: string
  intervalSeconds: string
  timeoutSeconds: string
  failureThreshold: string
  recoveryThreshold: string
  renotifyMinutes: string
  channelIds: string[]
  description: string
  httpMethod: string
  acceptedStatusCodes: string
  maxRedirects: string
  requestHeaders: string
  /** 인증: none, bearer (토큰) or basic (아이디·비밀번호) → an Authorization header. */
  authKind: string
  authToken: string
  authUser: string
  authPassword: string
  requestBody: string
  ignoreTlsErrors: boolean
  certAlertDays: string[]
  keyword: string
  keywordRule: string
  keywordCaseSensitive: boolean
  jsonPath: string
  jsonExpected: string
  dnsRecordType: string
  dnsResolver: string
  dnsExpected: string
}

/** A new monitor of `kind`: the defaults drawn in 05-2 (60초, 30초, 3번, 2번, 끔). */
export function blankValues(
  kind: MonitorKind,
  channelIds: string[],
): MonitorValues {
  const job = kind === 'heartbeat'
  return {
    acceptedStatusCodes: '200~299',
    authKind: 'none',
    authPassword: '',
    authToken: '',
    authUser: '',
    certAlertDays: ['30', '14', '7'],
    channelIds,
    description: '',
    dnsExpected: '',
    dnsRecordType: 'a',
    dnsResolver: '',
    failureThreshold: '3',
    httpMethod: 'get',
    ignoreTlsErrors: false,
    intervalSeconds: job ? '86400' : '60',
    jsonExpected: '',
    jsonPath: '',
    keyword: '',
    keywordCaseSensitive: false,
    keywordRule: 'present',
    kind,
    maxRedirects: '10',
    name: '',
    port: '',
    recoveryThreshold: '2',
    renotifyMinutes: '',
    requestBody: '',
    requestHeaders: '',
    tags: [],
    target: '',
    timeoutSeconds: job ? '300' : '30',
  }
}

const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim()

/** Reads the submitted form back into values (unchanged, so nothing typed is lost — 05-6). */
export function readValues(data: FormData): MonitorValues {
  const kind = text(data, 'kind') as MonitorKind
  return {
    acceptedStatusCodes: text(data, 'acceptedStatusCodes'),
    authKind: text(data, 'authKind') || 'none',
    authPassword: String(data.get('authPassword') ?? ''),
    authToken: text(data, 'authToken'),
    authUser: text(data, 'authUser'),
    certAlertDays: data.getAll('certAlertDays').map(String),
    channelIds: data.getAll('channelIds').map(String),
    description: String(data.get('description') ?? ''),
    dnsExpected: text(data, 'dnsExpected'),
    dnsRecordType: text(data, 'dnsRecordType') || 'a',
    dnsResolver: text(data, 'dnsResolver'),
    failureThreshold: text(data, 'failureThreshold'),
    httpMethod: text(data, 'httpMethod') || 'get',
    ignoreTlsErrors: data.get('ignoreTlsErrors') === 'on',
    intervalSeconds: text(data, 'intervalSeconds'),
    jsonExpected: text(data, 'jsonExpected'),
    jsonPath: text(data, 'jsonPath'),
    keyword: text(data, 'keyword'),
    keywordCaseSensitive: data.get('keywordCaseSensitive') === 'on',
    keywordRule: text(data, 'keywordRule') || 'present',
    kind,
    maxRedirects: text(data, 'maxRedirects'),
    name: text(data, 'name'),
    port: text(data, 'port'),
    recoveryThreshold: text(data, 'recoveryThreshold'),
    renotifyMinutes: text(data, 'renotifyMinutes'),
    requestBody: String(data.get('requestBody') ?? ''),
    requestHeaders: String(data.get('requestHeaders') ?? ''),
    tags: data
      .getAll('tags')
      .map((t) => String(t).trim())
      .filter(Boolean),
    target: text(data, 'target'),
    timeoutSeconds: text(data, 'timeoutSeconds'),
  }
}

export type FieldErrors = Partial<Record<keyof MonitorValues, string>>

/** "이름: 값" lines → headers; a line without ":" is reported. */
export function parseHeaders(lines: string): Record<string, string> | null {
  const out: Record<string, string> = {}
  for (const line of lines
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)) {
    const at = line.indexOf(':')
    if (at < 1) return null
    out[line.slice(0, at).trim()] = line.slice(at + 1).trim()
  }
  return out
}

export const AUTH_KINDS: Choice[] = [
  { label: '없음', value: 'none' },
  { label: 'Bearer 토큰', value: 'bearer' },
  { label: '기본 인증 (아이디·비밀번호)', value: 'basic' },
]

/** 요청 머리글 plus the Authorization header 인증 makes. */
export function headersOf(v: MonitorValues): Record<string, string> {
  const headers = parseHeaders(v.requestHeaders) ?? {}
  if (v.authKind === 'bearer' && v.authToken)
    headers.Authorization = `Bearer ${v.authToken}`
  if (v.authKind === 'basic' && v.authUser)
    headers.Authorization = `Basic ${btoa(
      String.fromCharCode(
        ...new TextEncoder().encode(`${v.authUser}:${v.authPassword}`),
      ),
    )}`
  return headers
}

const URL_KINDS: MonitorKind[] = ['http', 'json']

/**
 * The checks a person can fix on the form, in the order of the fields (05-6 11:12133);
 * the API checks again.
 */
export function validate(v: MonitorValues): FieldErrors {
  const e: FieldErrors = {}
  if (!v.name) e.name = '이름을 넣어 주세요'
  else if ([...v.name].length > 100) e.name = '이름은 100자까지 쓸 수 있습니다'
  if (URL_KINDS.includes(v.kind)) {
    if (!/^https?:\/\/\S+$/i.test(v.target))
      e.target = 'http:// 또는 https://로 시작하는 주소를 넣어 주세요'
  } else if (v.kind !== 'heartbeat' && !v.target) {
    e.target = v.kind === 'dns' ? '도메인을 넣어 주세요' : '주소를 넣어 주세요'
  }
  if (v.kind === 'port') {
    const port = Number(v.port)
    if (!Number.isInteger(port) || port < 1 || port > 65_535)
      e.port = '포트는 1~65535 사이의 숫자로 넣어 주세요'
  }
  const interval = Number(v.intervalSeconds)
  if (v.kind !== 'heartbeat' && Number(v.timeoutSeconds) >= interval)
    e.timeoutSeconds = `확인 주기(${secondsLabel(interval)})보다 짧아야 합니다`
  if (v.kind === 'http' && parseHeaders(v.requestHeaders) === null)
    e.requestHeaders = "한 줄에 하나씩 '이름: 값'으로 넣어 주세요"
  if (v.kind === 'json' && !v.jsonPath)
    e.jsonPath = '꺼낼 값의 경로를 넣어 주세요'
  return e
}

/** The API's body for create, update and 지금 시험. */
export function toInput(v: MonitorValues, customerId: number) {
  const web = v.kind === 'http' || v.kind === 'json'
  return {
    acceptedStatusCodes: web ? v.acceptedStatusCodes || null : null,
    certExpiryAlertDays: web ? v.certAlertDays.map(Number) : null,
    channelIds: v.channelIds.map(Number),
    customerId,
    description: v.description.trim() || null,
    dnsExpected: v.kind === 'dns' ? v.dnsExpected || null : null,
    dnsRecordType:
      v.kind === 'dns' ? (v.dnsRecordType as DnsRecordType) : undefined,
    dnsResolver: v.kind === 'dns' ? v.dnsResolver || null : null,
    failureThreshold: Number(v.failureThreshold),
    httpMethod: web ? (v.httpMethod as HttpMethod) : undefined,
    ignoreTlsErrors: web && v.ignoreTlsErrors,
    intervalSeconds: Number(v.intervalSeconds),
    jsonExpected: v.kind === 'json' ? v.jsonExpected || null : null,
    jsonPath: v.kind === 'json' ? v.jsonPath : null,
    keyword: v.kind === 'http' ? v.keyword || null : null,
    keywordCaseSensitive: v.kind === 'http' && v.keywordCaseSensitive,
    keywordRule:
      v.kind === 'http' && v.keyword
        ? (v.keywordRule as KeywordRule)
        : undefined,
    kind: v.kind,
    maxRedirects: web ? Number(v.maxRedirects) : null,
    name: v.name,
    port: v.kind === 'port' ? Number(v.port) : null,
    recoveryThreshold: Number(v.recoveryThreshold),
    renotifyMinutes: v.renotifyMinutes ? Number(v.renotifyMinutes) : null,
    requestBody: web ? v.requestBody || null : null,
    requestHeaders: web ? headersOf(v) : undefined,
    tagNames: v.tags,
    target: v.kind === 'heartbeat' ? null : v.target,
    timeoutSeconds: Number(v.timeoutSeconds),
  }
}

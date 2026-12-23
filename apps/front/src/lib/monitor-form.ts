import type { MonitorKind } from './labels'
import type { LostHeaders } from './lost'

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head'
export type DnsRecordType = 'a' | 'aaaa' | 'cname' | 'mx' | 'ns' | 'txt'
export type KeywordRule = 'present' | 'absent'
export type JsonOperator = 'eq' | 'ne' | 'contains' | 'gt' | 'lt'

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
/** 비교 방법 (05-3 11:11817): 같음 · 다름 · 포함 · 크다 · 작다. */
export const JSON_OPERATORS: Choice[] = [
  { label: '같음', value: 'eq' },
  { label: '다름', value: 'ne' },
  { label: '포함', value: 'contains' },
  { label: '크다', value: 'gt' },
  { label: '작다', value: 'lt' },
]
/** 레코드 종류 (05-5 11:12756): A · AAAA · CNAME · MX · TXT · NS. */
export const DNS_TYPES: Choice[] = [
  'A',
  'AAAA',
  'CNAME',
  'MX',
  'TXT',
  'NS',
].map((t) => ({ label: t, value: t.toLowerCase() }))
/** What may be left out of a 기대값, by record; of the others the whole value is compared. */
const DNS_PART: Record<string, string> = {
  mx: '메일 서버 이름만 적어도 됩니다. ',
  txt: '값의 일부만 적어도 됩니다. ',
}

/** The line under 기대값 (05-5, 유진 12/23). */
export function dnsExpectedHelp(type: string): string {
  return `${DNS_PART[type] ?? ''}여러 값이면 쉼표로 구분합니다. 모두 있어야 성공입니다.`
}
/** 보낼 횟수 (05-5-3 11:13338): 1 ~ 5번. */
export const PING_COUNTS: Choice[] = COUNTS.slice(0, 5)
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
  /**
   * Names of 요청 머리글 whose value has to be typed, one a line: 복제 leaves a secret one behind
   * (headersWhy 'copied'), or the server cannot read it any more (secret.key).
   */
  headersBlank: string
  headersWhy: string
  /** 인증: none, bearer (토큰) or basic (아이디·비밀번호) → an Authorization header. */
  authKind: string
  authToken: string
  authUser: string
  authPassword: string
  /**
   * 05-7: the 인증 the monitor already has (bearer or basic). Its secret never comes to the
   * screen (명세 11:23384); left empty, 저장 keeps it.
   */
  authSaved: string
  /** 복제: the 인증 (bearer or basic) the original has; its secret has to be typed again. */
  authCopied: string
  requestBody: string
  ignoreTlsErrors: boolean
  certAlertDays: string[]
  keyword: string
  keywordRule: string
  keywordCaseSensitive: boolean
  jsonPath: string
  jsonOperator: string
  jsonExpected: string
  dnsRecordType: string
  dnsResolver: string
  dnsExpected: string
  pingCount: string
}

/** A new monitor of `kind`: the defaults drawn in 05-2 (60초, 30초, 3번, 2번, 끔). */
export function blankValues(
  kind: MonitorKind,
  channelIds: string[],
): MonitorValues {
  const job = kind === 'heartbeat'
  return {
    acceptedStatusCodes: '200~299',
    authCopied: '',
    authKind: 'none',
    authPassword: '',
    authSaved: '',
    authToken: '',
    authUser: '',
    certAlertDays: ['30', '14', '7'],
    channelIds,
    description: '',
    dnsExpected: '',
    dnsRecordType: 'a',
    // DNS 서버 is required (no 선택 on 05-5 11:12756); the drawing starts with 1.1.1.1.
    dnsResolver: kind === 'dns' ? '1.1.1.1' : '',
    // A batch job's missed window is an outage at once, and one signal ends it.
    failureThreshold: job ? '1' : '3',
    httpMethod: 'get',
    ignoreTlsErrors: false,
    intervalSeconds: job ? '86400' : '60',
    jsonExpected: '',
    jsonOperator: 'eq',
    jsonPath: '',
    keyword: '',
    keywordCaseSensitive: false,
    keywordRule: 'present',
    kind,
    maxRedirects: '10',
    name: '',
    pingCount: '1',
    port: '',
    recoveryThreshold: job ? '1' : '2',
    renotifyMinutes: '',
    requestBody: '',
    headersBlank: '',
    headersWhy: '',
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
    authCopied: text(data, 'authCopied'),
    authKind: text(data, 'authKind') || 'none',
    authPassword: String(data.get('authPassword') ?? ''),
    authSaved: text(data, 'authSaved'),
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
    jsonOperator: text(data, 'jsonOperator') || 'eq',
    jsonPath: text(data, 'jsonPath'),
    keyword: text(data, 'keyword'),
    keywordCaseSensitive: data.get('keywordCaseSensitive') === 'on',
    keywordRule: text(data, 'keywordRule') || 'present',
    kind,
    maxRedirects: text(data, 'maxRedirects'),
    name: text(data, 'name'),
    pingCount: text(data, 'pingCount') || '1',
    port: text(data, 'port'),
    recoveryThreshold: text(data, 'recoveryThreshold'),
    renotifyMinutes: text(data, 'renotifyMinutes'),
    requestBody: String(data.get('requestBody') ?? ''),
    headersBlank: text(data, 'headersBlank'),
    headersWhy: text(data, 'headersWhy'),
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

/** What the server sends in place of a saved secret; sent back, the saved one stays. */
export const DOTS = '••••••••'

/** The first of headersBlank still without its value; 인증 makes Authorization itself. */
function blankHeader(v: MonitorValues): string | undefined {
  const headers = parseHeaders(v.requestHeaders) ?? {}
  return v.headersBlank
    .split(/\r?\n/) // A posted form ends its lines with \r\n.
    .find(
      (name) =>
        headers[name] === '' &&
        (name !== 'Authorization' || v.authKind === 'none'),
    )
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

/** IPv4 (1.1.1.1) or IPv6 (2606:4700::1111) — the API asks the DNS server by its address. */
export function isIp(text: string): boolean {
  const v4 = text.split('.')
  if (v4.length === 4)
    return v4.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)
  return (
    /^[0-9a-f:]+$/i.test(text) &&
    text.includes(':') &&
    (text.match(/::/g) ?? []).length <= 1
  )
}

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
  if (v.kind === 'dns') {
    if (!v.dnsResolver) e.dnsResolver = 'DNS 서버를 넣어 주세요'
    else if (!isIp(v.dnsResolver))
      e.dnsResolver = 'IP 주소로 넣어 주세요 (예: 1.1.1.1)'
  }
  if (v.kind === 'port') {
    const port = Number(v.port)
    if (!Number.isInteger(port) || port < 1 || port > 65_535)
      e.port = '포트는 1~65535 사이의 숫자로 넣어 주세요'
  }
  const interval = Number(v.intervalSeconds)
  if (v.kind !== 'heartbeat' && Number(v.timeoutSeconds) >= interval)
    e.timeoutSeconds = `확인 주기(${secondsLabel(interval)})보다 짧아야 합니다`
  if (URL_KINDS.includes(v.kind) && parseHeaders(v.requestHeaders) === null)
    e.requestHeaders = '한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요'
  const blank = blankHeader(v)
  if (URL_KINDS.includes(v.kind) && blank)
    e.requestHeaders = `${blank} 값을 넣어 주세요`
  if (URL_KINDS.includes(v.kind) && v.authKind !== v.authSaved) {
    if (v.authKind === 'bearer' && !v.authToken)
      e.authToken = '토큰을 넣어 주세요'
    if (v.authKind === 'basic') {
      if (!v.authUser) e.authUser = '아이디를 넣어 주세요'
      // Some services take a key as 아이디 and no password, so only a copy, whose original may
      // have had one, asks for it.
      if (v.authCopied === 'basic' && !v.authPassword)
        e.authPassword = '비밀번호를 넣어 주세요'
    }
  }
  if (v.kind === 'json' && !v.jsonPath)
    e.jsonPath = '꺼낼 값의 경로를 넣어 주세요'
  if (v.kind === 'json') {
    if (!v.jsonExpected) e.jsonExpected = '기대값을 넣어 주세요'
    else if (
      (v.jsonOperator === 'gt' || v.jsonOperator === 'lt') &&
      !Number.isFinite(Number(v.jsonExpected))
    )
      e.jsonExpected = '크다·작다는 숫자로 넣어 주세요'
  }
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
    jsonOperator:
      v.kind === 'json' ? (v.jsonOperator as JsonOperator) : undefined,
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
    pingCount: v.kind === 'ping' ? Number(v.pingCount) : null,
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

/** The saved monitor as the API returns it — what 05-7 수정 opens with. */
export interface SavedMonitor {
  kind: MonitorKind
  name: string
  tags: string[]
  target?: string | null
  port?: number | null
  intervalSeconds: number
  timeoutSeconds: number
  failureThreshold: number
  recoveryThreshold: number
  renotifyMinutes?: number | null
  channelIds: number[]
  description?: string | null
  httpMethod?: string | null
  acceptedStatusCodes?: string | null
  maxRedirects?: number | null
  /** Secret ones come as dots: 'Bearer ••••••••'. */
  requestHeaders: Record<string, string>
  /** 아이디 of the 기본 인증 in them. */
  authUser?: string | null
  /** Those of them the server cannot read any more; their values come empty. */
  lost?: LostHeaders | null
  requestBody?: string | null
  ignoreTlsErrors: boolean
  certExpiryAlertDays: number[]
  keyword?: string | null
  keywordRule?: string | null
  keywordCaseSensitive: boolean
  jsonPath?: string | null
  jsonOperator?: string | null
  jsonExpected?: string | null
  dnsRecordType?: string | null
  dnsResolver?: string | null
  dnsExpected?: string | null
  pingCount?: number | null
}

/**
 * A saved monitor back into form values (05-7 11:23071). The Authorization header returns to
 * 인증 (Bearer or 기본 인증) so it is not shown twice; any other header stays a line. The
 * token and the password stay on the server: the form shows that one is saved (authSaved).
 */
export function valuesOf(m: SavedMonitor): MonitorValues {
  const blank = blankValues(m.kind, [])
  const headers = { ...m.requestHeaders }
  const auth = headers.Authorization ?? ''
  let authKind = 'none'
  let authUser = ''
  if (m.lost?.auth) {
    // Which box to fill is known, its value is not (05-7-2 56:54742).
    authKind = m.lost.auth === 'unknown' ? 'none' : m.lost.auth
    delete headers.Authorization
  } else if (auth.startsWith('Bearer ')) {
    authKind = 'bearer'
    delete headers.Authorization
  } else if (auth.startsWith('Basic ') && m.authUser != null) {
    authKind = 'basic'
    authUser = m.authUser
    delete headers.Authorization
  }
  const text = (v: string | null | undefined, fallback = '') => v ?? fallback
  return {
    ...blank,
    acceptedStatusCodes: text(m.acceptedStatusCodes, blank.acceptedStatusCodes),
    authKind,
    authPassword: '',
    authSaved: authKind === 'none' || m.lost?.auth ? '' : authKind,
    authToken: '',
    authUser,
    certAlertDays: m.certExpiryAlertDays.map(String),
    channelIds: m.channelIds.map(String),
    description: text(m.description),
    dnsExpected: text(m.dnsExpected),
    dnsRecordType: text(m.dnsRecordType, blank.dnsRecordType),
    dnsResolver: text(m.dnsResolver, blank.dnsResolver),
    failureThreshold: String(m.failureThreshold),
    httpMethod: text(m.httpMethod, blank.httpMethod),
    ignoreTlsErrors: m.ignoreTlsErrors,
    intervalSeconds: String(m.intervalSeconds),
    jsonExpected: text(m.jsonExpected),
    jsonOperator: text(m.jsonOperator, blank.jsonOperator),
    jsonPath: text(m.jsonPath),
    keyword: text(m.keyword),
    keywordCaseSensitive: m.keywordCaseSensitive,
    keywordRule: text(m.keywordRule, blank.keywordRule),
    maxRedirects:
      m.maxRedirects == null ? blank.maxRedirects : String(m.maxRedirects),
    name: m.name,
    pingCount: m.pingCount == null ? blank.pingCount : String(m.pingCount),
    port: m.port == null ? '' : String(m.port),
    recoveryThreshold: String(m.recoveryThreshold),
    renotifyMinutes: m.renotifyMinutes == null ? '' : String(m.renotifyMinutes),
    requestBody: text(m.requestBody),
    headersBlank: (m.lost?.headers ?? []).join('\n'),
    headersWhy: '',
    requestHeaders: Object.entries(headers)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n'),
    tags: m.tags,
    target: text(m.target),
    timeoutSeconds: String(m.timeoutSeconds),
  }
}

/** A box whose value a 설정 파일 came without (명세 31:38965). */
export const LEFT_EMPTY = '가져온 설정에 값이 없습니다. 다시 넣어 주세요.'

/** The boxes of 수정 whose saved value cannot be read any more (05-7-2 56:54742). */
export function lostErrors(m: SavedMonitor): FieldErrors {
  const e: FieldErrors = {}
  if (m.lost?.empty)
    return {
      ...(m.lost.auth && {
        [{ basic: 'authPassword', bearer: 'authToken', unknown: 'authKind' }[
          m.lost.auth
        ]]: LEFT_EMPTY,
      }),
      ...(m.lost.headers.length > 0 && {
        requestHeaders: `${m.lost.headers.join(', ')}: ${LEFT_EMPTY}`,
      }),
    }
  if (m.lost?.auth === 'bearer')
    e.authToken = '저장한 토큰을 읽지 못했습니다. 다시 넣어 주세요.'
  if (m.lost?.auth === 'basic')
    e.authPassword = '저장한 비밀번호를 읽지 못했습니다. 다시 넣어 주세요.'
  if (m.lost?.auth === 'unknown')
    e.authKind =
      '저장한 인증 값을 읽지 못했습니다. 방식을 고르고 다시 넣어 주세요.'
  if (m.lost?.headers.length)
    e.requestHeaders = `${m.lost.headers.join(', ')} 값을 읽지 못했습니다. 다시 넣어 주세요.`
  return e
}

const COPY_MARK = ' (복사본)'

/**
 * 복제 (FR-018, 49:48414): the saved monitor as a new one, named '… (복사본)' within 100 characters.
 * Its token, password or other secret header does not come along and has to be typed again; of a
 * header the name stays.
 */
export function copyValues(m: SavedMonitor): MonitorValues {
  const values = valuesOf(m)
  const secret = values.requestHeaders
    .split('\n')
    .filter((line) => line.endsWith(DOTS) || line.endsWith(': '))
    .map((line) => line.slice(0, line.indexOf(':')))
  const room = 100 - [...COPY_MARK].length
  return {
    ...values,
    authCopied: values.authKind === 'none' ? '' : values.authKind,
    authSaved: '',
    headersBlank: secret.join('\n'),
    headersWhy: secret.length ? 'copied' : '',
    requestHeaders: values.requestHeaders
      .split('\n')
      .map((line) =>
        line.endsWith(DOTS) ? line.slice(0, line.indexOf(':') + 2) : line,
      )
      .join('\n'),
    name: [...m.name].slice(0, room).join('') + COPY_MARK,
  }
}

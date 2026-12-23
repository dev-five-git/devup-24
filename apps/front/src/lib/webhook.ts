/** 웹훅 (FR-025, SCR-07-10): what is typed for it, and what is sent. The API checks the same. */

import { DOTS } from '@/lib/monitor-form'

const MOST_HEADERS = 10
/** Of the request itself. */
const NOT_FOR_USE = new Set([
  'connection',
  'content-length',
  'content-type',
  'host',
  'transfer-encoding',
])

export type WebhookField = 'webhookUrl' | 'requestHeaders'

/** http:// is taken, with a word about it as it is typed (07-10-3). */
export const isPlain = (url: string) => /^http:\/\//i.test(url.trim())

/** Why the 받을 주소 cannot be used (07-10-5). */
export function addressError(url: string): string | null {
  if (!/^https?:\/\/[^/?#\s]/.test(url) || !URL.canParse(url))
    return 'http:// 또는 https://로 시작하는 주소를 넣어 주세요'
  const { password, username } = new URL(url)
  return username || password
    ? '아이디와 비밀번호는 주소에 넣을 수 없습니다. 요청 머리글에 넣어 주세요.'
    : null
}

/** The lines of 요청 머리글 as headers, or why they are none (07-10-5). */
export function headersOf(
  lines: string,
): { headers: Record<string, string> } | { error: string } {
  const headers: Record<string, string> = {}
  const seen = new Set<string>()
  for (const line of lines.split(/\r?\n/).map((l) => l.trim())) {
    if (!line) continue
    const at = line.indexOf(':')
    const name = line.slice(0, Math.max(at, 0)).trim()
    // The letters a name may have (RFC 9110).
    if (!/^[\w!#$%&'*+.^`|~-]+$/.test(name))
      return { error: '한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요' }
    const lower = name.toLowerCase()
    if (NOT_FOR_USE.has(lower))
      return { error: `쓸 수 없는 머리글입니다: ${name}` }
    if (seen.has(lower))
      return { error: `같은 머리글이 두 번 있습니다: ${name}` }
    seen.add(lower)
    headers[name] = line.slice(at + 1).trim()
    if (!headers[name]) return { error: `‘${name}’ 값을 다시 넣어 주세요` }
  }
  return seen.size > MOST_HEADERS
    ? { error: `요청 머리글은 ${MOST_HEADERS}개까지 넣을 수 있습니다` }
    : { headers }
}

/** The saved headers as lines of the form: the values as dots, or empty when they are lost. */
export function linesOf(headers: Record<string, string>): string {
  return Object.entries(headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n')
}

export const keepsHeaders = (headers: Record<string, string>) =>
  Object.values(headers).some((v) => v.endsWith(DOTS))

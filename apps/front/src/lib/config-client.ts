import { withBase } from '@/lib/base-path'

/** What the API said no with. */
export interface Problem {
  code?: string
  message?: string
  attemptsLeft?: number
  retryAfterSeconds?: number
}

export type Answer<T> =
  { data: T; problem?: undefined } | { data?: undefined; problem: Problem }

/**
 * 설정 파일 goes straight through the /api proxy with the session cookie: a file may be 5MB, more
 * than a server action takes.
 */
export async function askConfigFile<T>(
  what: 'export' | 'check' | 'import',
  body: object,
): Promise<Answer<T>> {
  try {
    const answer = await fetch(withBase(`/api/config-file/${what}`), {
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    })
    const said = await answer.json()
    return answer.ok ? { data: said } : { problem: said }
  } catch {
    // No answer, or a page of a proxy in between.
    return { problem: {} }
  }
}

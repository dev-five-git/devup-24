import { createApi, type Middleware } from '@devup-api/fetch'
import { cookies, headers } from 'next/headers'

import { API_ORIGIN } from './api-origin'
import { NAMES_HEADER, SHARED_HEADER, VISITOR_HEADER } from './visitor-headers'

export { API_ORIGIN }

/**
 * Adds headers to an outgoing API request. A middleware rather than
 * `createApi({ headers })`: @devup-api/fetch 0.1 replaces the default headers with
 * each call's own (empty) headers, so default headers never reach the API.
 */
export function forwardHeaders(sent: [string, string][]): Middleware {
  return {
    onRequest({ request }) {
      for (const [name, value] of sent) request.headers.set(name, value)
      return undefined
    },
  }
}

/**
 * API client for Server Components and Server Actions. Forwards the visitor's cookies, and their
 * address for 로그인 기록 and the limit of wrong logins (FR-006).
 */
export async function serverApi() {
  const asked = await headers()
  const sent = [
    ['cookie', (await cookies()).toString()],
    ...[VISITOR_HEADER, SHARED_HEADER, NAMES_HEADER].map((name) => [
      name,
      asked.get(name),
    ]),
  ].filter((pair): pair is [string, string] => !!pair[1])
  const api = createApi({ baseUrl: API_ORIGIN, cache: 'no-store' })
  if (sent.length) api.use(forwardHeaders(sent))
  return api
}

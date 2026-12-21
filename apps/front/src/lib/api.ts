import { createApi, type Middleware } from '@devup-api/fetch'
import { cookies } from 'next/headers'

import { API_ORIGIN } from './api-origin'

export { API_ORIGIN }

/**
 * Adds the visitor's cookies to an outgoing API request. A middleware rather than
 * `createApi({ headers })`: @devup-api/fetch 0.1 replaces the default headers with
 * each call's own (empty) headers, so default headers never reach the API.
 */
export function forwardCookie(cookie: string): Middleware {
  return {
    onRequest({ request }) {
      request.headers.set('cookie', cookie)
      return undefined
    },
  }
}

/** API client for Server Components and Server Actions. Forwards the visitor's session cookie. */
export async function serverApi() {
  const cookie = (await cookies()).toString()
  const api = createApi({ baseUrl: API_ORIGIN, cache: 'no-store' })
  if (cookie) api.use(forwardCookie(cookie))
  return api
}

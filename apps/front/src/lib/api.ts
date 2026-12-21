import { createApi } from '@devup-api/fetch'
import { cookies } from 'next/headers'

/** Address of the Devup24 API process. Browsers reach it through the /api/* proxy route. */
export const API_ORIGIN = process.env.DEVUP24_API_URL ?? 'http://127.0.0.1:8000'

/** API client for Server Components and Server Actions. Forwards the visitor's session cookie. */
export async function serverApi() {
  const cookie = (await cookies()).toString()
  return createApi({
    baseUrl: API_ORIGIN,
    cache: 'no-store',
    headers: cookie ? { cookie } : {},
  })
}

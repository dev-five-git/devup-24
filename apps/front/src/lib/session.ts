import { cookies } from 'next/headers'

export const SESSION_COOKIE = 'devup24_session'

/**
 * Copies the API's session cookie onto the browser response of a Server Action,
 * keeping its lifetime and Secure flag.
 */
export async function forwardSessionCookie(
  response: Response,
): Promise<boolean> {
  const header = response.headers
    .getSetCookie()
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
  if (!header) return false
  const [pair, ...attributes] = header.split(';').map((part) => part.trim())
  const value = pair.slice(SESSION_COOKIE.length + 1)
  const maxAge = attributes
    .find((a) => a.toLowerCase().startsWith('max-age='))
    ?.slice('max-age='.length)
  const store = await cookies()
  store.set(SESSION_COOKIE, value, {
    httpOnly: true,
    maxAge: maxAge === undefined ? undefined : Number(maxAge),
    path: '/',
    sameSite: 'lax',
    secure: attributes.some((a) => a.toLowerCase() === 'secure'),
  })
  return true
}

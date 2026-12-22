import { cookies } from 'next/headers'

export const SESSION_COOKIE = 'devup24_session'
/** A login that waits for its 2단계 인증 number (/login/2fa), five minutes long. */
export const LOGIN_COOKIE = 'devup24_2fa'

/**
 * Copies a cookie of the API's answer onto the browser response of a Server Action, keeping its
 * lifetime and Secure flag.
 */
export async function forwardCookie(
  response: Response,
  name: string,
): Promise<boolean> {
  const header = response.headers
    .getSetCookie()
    .find((c) => c.startsWith(`${name}=`))
  if (!header) return false
  const [pair, ...attributes] = header.split(';').map((part) => part.trim())
  const value = pair.slice(name.length + 1)
  const maxAge = attributes
    .find((a) => a.toLowerCase().startsWith('max-age='))
    ?.slice('max-age='.length)
  const store = await cookies()
  store.set(name, value, {
    httpOnly: true,
    maxAge: maxAge === undefined ? undefined : Number(maxAge),
    path: '/',
    sameSite: 'lax',
    secure: attributes.some((a) => a.toLowerCase() === 'secure'),
  })
  return true
}

import { beforeEach, describe, expect, it } from 'bun:test'

import { cookieJar } from '../../../test-preload'

const { set } = cookieJar
beforeEach(() => set.mockClear())

const { forwardSessionCookie } = await import('../session')

// The DOM test environment's Response drops Set-Cookie, so use a stand-in.
function response(setCookie: string[]): Response {
  return { headers: { getSetCookie: () => setCookie } } as unknown as Response
}

describe('forwardSessionCookie', () => {
  it('copies the session cookie with its lifetime', async () => {
    const ok = await forwardSessionCookie(
      response([
        'other=1; Path=/',
        'devup24_session=tok=en; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000',
      ]),
    )
    expect(ok).toBe(true)
    expect(set).toHaveBeenLastCalledWith('devup24_session', 'tok=en', {
      httpOnly: true,
      maxAge: 2592000,
      path: '/',
      sameSite: 'lax',
      secure: false,
    })
  })

  it('keeps the Secure flag and allows a session cookie without Max-Age', async () => {
    await forwardSessionCookie(
      response(['devup24_session=abc; Path=/; HttpOnly; Secure']),
    )
    expect(set).toHaveBeenLastCalledWith('devup24_session', 'abc', {
      httpOnly: true,
      maxAge: undefined,
      path: '/',
      sameSite: 'lax',
      secure: true,
    })
  })

  it('reports a missing cookie', async () => {
    set.mockClear()
    expect(await forwardSessionCookie(response([]))).toBe(false)
    expect(set).not.toHaveBeenCalled()
  })
})

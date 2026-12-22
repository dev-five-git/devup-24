import { beforeEach, describe, expect, it } from 'bun:test'

import { cookieJar, withCookies } from '../../../test-preload'
import { forwardCookie } from '../session'

const { set } = cookieJar
beforeEach(() => set.mockClear())

describe('forwardCookie', () => {
  it('copies the named cookie with its lifetime', async () => {
    const ok = await forwardCookie(
      withCookies(
        'other=1; Path=/',
        'devup24_session=tok=en; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000',
      ),
      'devup24_session',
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

  it('keeps the Secure flag and allows a cookie without Max-Age', async () => {
    await forwardCookie(
      withCookies('devup24_2fa=abc; Path=/; HttpOnly; Secure'),
      'devup24_2fa',
    )
    expect(set).toHaveBeenLastCalledWith('devup24_2fa', 'abc', {
      httpOnly: true,
      maxAge: undefined,
      path: '/',
      sameSite: 'lax',
      secure: true,
    })
  })

  it('reports a missing cookie', async () => {
    expect(await forwardCookie(withCookies(), 'devup24_session')).toBe(false)
    expect(set).not.toHaveBeenCalled()
  })
})

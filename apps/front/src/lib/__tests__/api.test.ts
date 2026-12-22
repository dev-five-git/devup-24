import { DevupApi } from '@devup-api/fetch'
import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'

import { cookieJar, realApi, requestHeaders } from '../../../test-preload'
import { SHARED_HEADER, VISITOR_HEADER } from '../visitor-headers'

const { API_ORIGIN, forwardHeaders, serverApi } = realApi
const { proxyToApi } = await import('../proxy')

const realFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = realFetch
  cookieJar.header = ''
  requestHeaders.delete(VISITOR_HEADER)
  requestHeaders.delete(SHARED_HEADER)
})

describe('serverApi', () => {
  it('targets the API process and forwards the session cookie on every call', async () => {
    cookieJar.header = 'devup24_session=abc'
    const use = spyOn(DevupApi.prototype, 'use')
    const api = await serverApi()
    expect(api.getBaseUrl()).toBe(API_ORIGIN)
    expect(api.getDefaultOptions()).toEqual({ cache: 'no-store' })
    expect(use).toHaveBeenCalledTimes(1)
    // The DOM test environment's Request drops the forbidden Cookie header, so the
    // middleware runs on a request-shaped object; the live API run covers the rest.
    const request = { headers: new Headers({ accept: 'application/json' }) }
    expect(
      use.mock.calls[0][0].onRequest?.({ request } as never),
    ).toBeUndefined()
    expect(request.headers.get('cookie')).toBe('devup24_session=abc')
    expect(request.headers.get('accept')).toBe('application/json')
    use.mockRestore()
  })

  it('sends no cookie header for anonymous visitors', async () => {
    const use = spyOn(DevupApi.prototype, 'use')
    await serverApi()
    expect(use).not.toHaveBeenCalled()
    use.mockRestore()
  })

  it.each([
    ['one visitor', { [VISITOR_HEADER]: '211.45.12.7' }],
    [
      'an address many share',
      { [SHARED_HEADER]: '1', [VISITOR_HEADER]: '172.17.0.1' },
    ],
  ])('tells the API who asks: %s', async (_, visitor) => {
    for (const [name, value] of Object.entries(visitor))
      requestHeaders.set(name, value)
    const use = spyOn(DevupApi.prototype, 'use')
    await serverApi()
    const request = { headers: new Headers() }
    use.mock.calls[0][0].onRequest?.({ request } as never)
    expect(Object.fromEntries(request.headers)).toEqual(visitor)
    use.mockRestore()
  })

  it('replaces a cookie header set by the call', () => {
    const request = { headers: new Headers({ cookie: 'old=1' }) }
    forwardHeaders([['cookie', 'devup24_session=x']]).onRequest?.({
      request,
    } as never)
    expect(request.headers.get('cookie')).toBe('devup24_session=x')
  })
})

describe('proxyToApi', () => {
  it('forwards method, path, query, cookie and body', async () => {
    const seen: { url: string; init: RequestInit }[] = []
    globalThis.fetch = mock(
      async (url: URL | RequestInfo, init?: RequestInit) => {
        seen.push({ url: String(url), init: init ?? {} })
        return new Response('{"ok":true}', {
          headers: {
            'content-encoding': 'gzip',
            'content-type': 'application/json',
            'x-request-id': 'r1',
          },
          status: 201,
        })
      },
    ) as unknown as typeof fetch

    // A plain request object: the DOM test environment's Request drops the
    // forbidden Cookie header, which the server runtime keeps.
    const request = {
      body: '{"name":"x"}',
      headers: new Headers({
        cookie: 'devup24_session=abc',
        host: 'localhost:3000',
        [VISITOR_HEADER]: '211.45.12.7',
      }),
      method: 'POST',
      url: 'http://localhost:3000/api/monitors?page=2',
    } as unknown as Request
    const res = await proxyToApi(request)

    expect(seen[0].url).toBe(`${API_ORIGIN}/api/monitors?page=2`)
    const headers = new Headers(seen[0].init.headers)
    expect(seen[0].init.method).toBe('POST')
    expect(headers.get('cookie')).toBe('devup24_session=abc')
    expect(headers.get('host')).toBeNull()
    // Written by lib/request-guard.ts: POST /api/auth/login counts wrong tries by it.
    expect(headers.get(VISITOR_HEADER)).toBe('211.45.12.7')
    expect(headers.get('x-forwarded-host')).toBe('localhost:3000')
    expect(headers.get('x-forwarded-proto')).toBe('http')
    expect(await new Response(seen[0].init.body).text()).toBe('{"name":"x"}')
    expect(res.status).toBe(201)
    // Set-Cookie pass-through is checked against the live API (the DOM test
    // environment's Response drops it).
    expect(res.headers.get('x-request-id')).toBe('r1')
    expect(res.headers.get('content-encoding')).toBeNull()
    expect(await res.json()).toEqual({ ok: true })
  })

  it('sends no body for GET', async () => {
    let body: unknown = 'unset'
    globalThis.fetch = mock(
      async (_url: URL | RequestInfo, init?: RequestInit) => {
        body = init?.body
        return new Response(null, { status: 401 })
      },
    ) as unknown as typeof fetch

    const res = await proxyToApi(
      new Request('http://localhost:3000/api/auth/me'),
    )
    expect(body).toBeUndefined()
    expect(res.status).toBe(401)
  })

  it.each([
    ['/api/public/domain-check', '*', null],
    ['/api/health', 'http://localhost:3000', 'true'],
  ])(
    'lets an admin screen elsewhere read %s: %s',
    async (path, origin, cookies) => {
      globalThis.fetch = mock(async () =>
        Response.json(
          {},
          {
            headers: {
              'access-control-allow-credentials': 'true',
              'access-control-allow-origin': 'http://localhost:3000',
            },
          },
        ),
      ) as unknown as typeof fetch
      const { headers } = await proxyToApi(
        new Request(`https://status.devfive.kr${path}`),
      )
      expect(headers.get('access-control-allow-origin')).toBe(origin)
      expect(headers.get('access-control-allow-credentials')).toBe(cookies)
    },
  )
})

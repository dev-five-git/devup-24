import type { IncomingMessage, Server, ServerResponse } from 'node:http'

import { describe, expect, it, mock, test } from 'bun:test'

import { register } from '../../instrumentation'
import type { DomainPage } from '../page-domains'
import { LIMIT, SHARED_LIMIT } from '../rate-limit'
import { guardRequest, guardServer, publicPagePath } from '../request-guard'
import {
  NAMES_HEADER,
  PLAIN_HEADER,
  SHARED_HEADER,
  VISITOR_HEADER,
  WAIT_FOR_HEADER,
  WAIT_SECONDS_HEADER,
} from '../visitor-headers'

function ask(
  url: string | undefined,
  remoteAddress: string | undefined,
  headers: Record<string, string> = {},
) {
  const writeHead = mock()
  const req = {
    headers,
    rawHeaders: Object.entries(headers).flat(),
    socket: { remoteAddress },
    url,
  }
  const res = { end: mock(), setHeader: mock(), writeHead }
  return {
    answered: guardRequest(
      req as unknown as IncomingMessage,
      res as unknown as ServerResponse,
    ),
    headers,
    req,
    res,
    writeHead,
  }
}

/** Uses up a visitor's minute. */
function useUp(address: string) {
  for (let i = 0; i < LIMIT; i++) ask('/status/a', address)
}

describe('publicPagePath', () => {
  test.each([
    ['/status/devfive', '', 'page'],
    ['/status/devfive?x=1', '', 'page'],
    ['/api/public/status/devfive?offsetMinutes=540', '', 'data'],
    // Other spellings of the same address.
    ['//status/a', '', 'page'],
    ['/st%61tus/a', '', 'page'],
    ['/x/../status/a', '', 'page'],
    ['/\\status/a', '', 'page'],
    ['/devup-24/status/a', '/devup-24', 'page'],
    // Logos, files, signals and the admin screens are not counted.
    ['/api/public/files/1', '', null],
    ['/fonts/PretendardVariable.woff2', '', null],
    ['/api/push/abc', '', null],
    ['/status-pages/1', '', null],
    ['/status/', '', null],
    ['/', '', null],
    ['/status/%zz', '', null],
  ] as const)('%s under %p is %p', (url, basePath, kind) => {
    expect(publicPagePath(url, basePath)).toBe(kind)
  })
})

describe('guardRequest', () => {
  it('stops the 61st request of a visitor in a minute, page or data', () => {
    const answers = Array.from(
      { length: LIMIT },
      (_, i) =>
        ask(i % 2 ? '/status/a' : '/api/public/status/a', '198.51.100.1')
          .answered,
    )
    expect(answers).not.toContain(true)

    const data = ask('/api/public/status/a', '198.51.100.1')
    expect(data.answered).toBe(true)
    expect(data.writeHead.mock.calls[0]).toEqual([
      429,
      { 'content-type': 'application/json' },
    ])
    const headers = new Map(
      data.res.setHeader.mock.calls as [string, unknown][],
    )
    expect(headers.get('cache-control')).toBe('no-store')
    expect(headers.get('retry-after')).toBeGreaterThan(0)
    expect(JSON.parse(data.res.end.mock.calls[0][0])).toMatchObject({
      code: 'too_many_requests',
    })
  })

  test.each([
    ['a logo for the same visitor', '/api/public/files/1', '198.51.100.30'],
    ['the page for another visitor', '/status/a', '198.51.100.31'],
  ])('goes on past the limit: %s', (_name, url, address) => {
    useUp('198.51.100.30')
    expect(ask(url, address).answered).toBe(false)
  })

  it('allows 600 for a nearby address many visitors may share', () => {
    const answers = Array.from(
      { length: SHARED_LIMIT },
      () => ask('/status/a', '172.17.0.1').answered,
    )
    expect(answers).not.toContain(true)
    expect(ask('/api/public/status/a', '172.17.0.1').answered).toBe(true)
    // A visitor the proxy names has a count of their own.
    expect(
      ask('/status/a', '172.17.0.1', { 'x-forwarded-for': '198.51.100.9' })
        .answered,
    ).toBe(false)
  })

  it('shows the wait screen, with status 429, at the address asked for', () => {
    useUp('198.51.100.20')
    const { answered, headers, req, res, writeHead } = ask(
      '//status/a?x=1',
      '198.51.100.20',
      { accept: 'text/html', [WAIT_SECONDS_HEADER]: '9999' },
    )
    expect(answered).toBe(false)
    expect(req.url).toBe('/status-wait')
    // One slash, or the link would lead to another site.
    expect(headers[WAIT_FOR_HEADER]).toBe('/status/a?x=1')
    const retryAfter = Number(res.setHeader.mock.calls[1][1])
    const shown = Number(headers[WAIT_SECONDS_HEADER])
    expect(shown).toBeGreaterThanOrEqual(retryAfter)
    expect(shown).toBeLessThanOrEqual(retryAfter + 5)
    // Both of Node's lists say the same, without the made-up value.
    expect(req.rawHeaders).toEqual([
      'accept',
      'text/html',
      VISITOR_HEADER,
      '198.51.100.20',
      WAIT_SECONDS_HEADER,
      String(shown),
      WAIT_FOR_HEADER,
      '/status/a?x=1',
    ])
    // The router answers 200 for the screen it renders.
    res.writeHead(200, 'OK', { vary: 'RSC' })
    expect(writeHead.mock.calls).toEqual([[429, { vary: 'RSC' }]])
  })

  it('answers a move inside the app without the screen', () => {
    useUp('198.51.100.21')
    const { answered, writeHead } = ask('/status/a', '198.51.100.21', {
      rsc: '1',
    })
    expect(answered).toBe(true)
    expect(writeHead.mock.calls[0][0]).toBe(429)
  })

  it.each([
    ['a visitor', '198.51.100.3', {}, '198.51.100.3', undefined],
    ['nobody told apart', '172.17.0.1', {}, '172.17.0.1', '1'],
    [
      'a visitor the proxy names',
      '172.17.0.1',
      { 'x-forwarded-for': '198.51.100.9' },
      '198.51.100.9',
      undefined,
    ],
  ])('writes over a made-up one: %s', (_, peer, sent, visitor, shared) => {
    const { headers } = ask('/login', peer, {
      ...sent,
      [SHARED_HEADER]: 'x',
      [VISITOR_HEADER]: '1.1.1.1',
    })
    expect(headers[VISITOR_HEADER]).toBe(visitor)
    expect(headers[SHARED_HEADER]).toBe(shared as string)
  })

  it('limits nobody when the connection has no address', () => {
    const { answered, headers } = ask(undefined, undefined, {
      [VISITOR_HEADER]: '1.1.1.1',
    })
    expect(answered).toBe(false)
    expect(headers[VISITOR_HEADER]).toBeUndefined()
    expect(ask(undefined, '198.51.100.4').answered).toBe(false)
  })
})

it('guards requests and passes every other event on', () => {
  const emit = mock().mockReturnValue(true)
  const server = { emit } as unknown as Pick<Server, 'emit'>
  guardServer(server)
  const req = (url: string) =>
    ({
      headers: {},
      rawHeaders: [],
      socket: { remoteAddress: '198.51.100.5' },
      url,
    }) as unknown as IncomingMessage
  const res = {
    end: mock(),
    setHeader: mock(),
    writeHead: mock(),
  } as unknown as ServerResponse

  server.emit('listening')
  expect(emit).toHaveBeenCalledTimes(1)
  for (let i = 0; i <= LIMIT; i++)
    expect(server.emit('request', req('/api/public/status/a'), res)).toBe(true)
  expect(emit).toHaveBeenCalledTimes(1 + LIMIT)
  expect(emit.mock.contexts[0]).toBe(server)
  expect(res.writeHead).toHaveBeenCalledTimes(1)
})

describe('at the domain of a page', () => {
  const SOME: DomainPage = { poweredBy: true, slug: 'some' }
  function serve(
    url: string,
    method = 'GET',
    find: (
      names: string[],
    ) => DomainPage | null | Promise<DomainPage | null> = (names) =>
      names.includes('status.devfive.kr') ? SOME : null,
    host = 'status.devfive.kr',
  ) {
    const emit = mock().mockReturnValue(true)
    const server = { emit } as unknown as Pick<Server, 'emit'>
    guardServer(server, find)
    // Made up by the visitor: taken off.
    const headers: Record<string, string> = { [PLAIN_HEADER]: '1', host }
    const req = {
      headers,
      method,
      rawHeaders: ['host', host, PLAIN_HEADER, '1'],
      socket: { remoteAddress: '198.51.100.40' },
      url,
    }
    const res = { end: mock(), setHeader: mock(), writeHead: mock() }
    server.emit('request', req, res)
    return { emit, req, res }
  }

  test.each([
    ['the page', '/', 'GET', '/status/some'],
    ['its headers alone', '/', 'HEAD', '/status/some'],
    ['no login', '/login', 'GET', '/status/-'],
    ['no other page', '/status/other', 'GET', '/status/-'],
    [
      'a password given',
      '/api/public/status/some/door',
      'POST',
      '/api/public/status/some/door',
    ],
  ])('shows %s', (_, url, method, at) => {
    const { emit, req, res } = serve(url, method)
    expect(emit).toHaveBeenCalledTimes(1)
    expect(req.url).toBe(at)
    expect(req.headers[NAMES_HEADER]).toBe('status.devfive.kr')
    expect(req.headers[PLAIN_HEADER]).toBeUndefined()
    expect(res.writeHead).not.toHaveBeenCalled()
  })

  test.each([
    ['the admin API', '/api/monitors', 'GET'],
    ['an action of an admin screen', '/', 'POST'],
    ['a change through the API', '/api/settings/general', 'PUT'],
  ])('answers 404 to %s', (_, url, method) => {
    const { emit, res } = serve(url, method)
    expect(emit).not.toHaveBeenCalled()
    expect(res.writeHead.mock.calls[0][0]).toBe(404)
    expect(JSON.parse(res.end.mock.calls[0][0]).code).toBe('not_found')
  })

  it('leaves the admin screens at their own address', () => {
    const { emit, req } = serve('/login', 'GET', undefined, 'ops.devfive.kr')
    expect(emit).toHaveBeenCalledTimes(1)
    expect(req.url).toBe('/login')
    expect(req.headers[PLAIN_HEADER]).toBeUndefined()
  })

  it('tells the notices there when the page hides Powered by', () => {
    const { req } = serve('/login', 'GET', () => ({
      ...SOME,
      poweredBy: false,
    }))
    expect(req.url).toBe('/status/-')
    expect(req.headers[PLAIN_HEADER]).toBe('1')
    expect(req.rawHeaders.join()).toContain(`${PLAIN_HEADER},1`)
  })

  it('holds the request until the name is known', async () => {
    const { promise, resolve } = Promise.withResolvers<DomainPage | null>()
    const { emit, req } = serve('/', 'GET', () => promise)
    expect(emit).not.toHaveBeenCalled()
    resolve(SOME)
    await promise
    await Promise.resolve()
    expect(emit).toHaveBeenCalledTimes(1)
    expect(req.url).toBe('/status/some')
  })
})

it('is put on the server at start', async () => {
  const { Server } = await import('node:http')
  const { emit } = Server.prototype
  await register()
  expect(Server.prototype.emit).not.toBe(emit)
  Server.prototype.emit = emit
})

import type { IncomingMessage, Server, ServerResponse } from 'node:http'

import { describe, expect, it, mock } from 'bun:test'

import { register } from '../../instrumentation'
import { LIMIT, SHARED_LIMIT } from '../rate-limit'
import { guardRequest, guardServer, publicPagePath } from '../request-guard'
import {
  VISITOR_HEADER,
  WAIT_FOR_HEADER,
  WAIT_SECONDS_HEADER,
} from '../visitor'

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
  it('counts the page and the data it refreshes with', () => {
    expect(publicPagePath('/status/devfive')).toBe('page')
    expect(publicPagePath('/status/devfive?x=1')).toBe('page')
    expect(publicPagePath('/api/public/status/devfive?offsetMinutes=540')).toBe(
      'data',
    )
  })

  it('counts other spellings of the same address', () => {
    for (const url of [
      '//status/a',
      '/st%61tus/a',
      '/x/../status/a',
      '/\\status/a',
    ])
      expect(publicPagePath(url)).toBe('page')
    expect(publicPagePath('/devup-24/status/a', '/devup-24')).toBe('page')
  })

  it('leaves logos, files, signals and the admin screens alone', () => {
    for (const url of [
      '/api/public/files/1',
      '/fonts/PretendardVariable.woff2',
      '/api/push/abc',
      '/status-pages/1',
      '/status/',
      '/',
      '/status/%zz',
    ])
      expect(publicPagePath(url)).toBeNull()
  })
})

describe('guardRequest', () => {
  it('stops the 61st page or data request of a visitor in a minute', () => {
    for (let i = 0; i < LIMIT; i++)
      expect(
        ask(i % 2 ? '/status/a' : '/api/public/status/a', '198.51.100.1')
          .answered,
      ).toBe(false)

    const data = ask('/api/public/status/a', '198.51.100.1')
    expect(data.answered).toBe(true)
    expect(data.writeHead.mock.calls[0]).toEqual([
      429,
      { 'content-type': 'application/json' },
    ])
    expect(data.res.setHeader.mock.calls[0]).toEqual([
      'cache-control',
      'no-store',
    ])
    expect(JSON.parse(data.res.end.mock.calls[0][0])).toMatchObject({
      code: 'too_many_requests',
    })

    const [name, wait] = data.res.setHeader.mock.calls[1]
    expect(name).toBe('retry-after')
    expect(wait).toBeGreaterThan(0)

    // Everything else, and everyone else, goes on.
    expect(ask('/api/public/files/1', '198.51.100.1').answered).toBe(false)
    expect(ask('/status/a', '198.51.100.2').answered).toBe(false)
  })

  it('allows 600 for a nearby address many visitors may share', () => {
    for (let i = 0; i < SHARED_LIMIT; i++)
      expect(ask('/status/a', '172.17.0.1').answered).toBe(false)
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

  it('writes the visitor over a made-up one', () => {
    const { headers } = ask('/login', '198.51.100.3', {
      [VISITOR_HEADER]: '1.1.1.1',
    })
    expect(headers[VISITOR_HEADER]).toBe('198.51.100.3')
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

it('is put on the server at start', async () => {
  const { Server } = await import('node:http')
  const { emit } = Server.prototype
  await register()
  expect(Server.prototype.emit).not.toBe(emit)
  Server.prototype.emit = emit
})

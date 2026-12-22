import type { IncomingMessage, Server, ServerResponse } from 'node:http'

import { describe, expect, it, mock } from 'bun:test'

import { register } from '../../instrumentation'
import { LIMIT, SHARED_LIMIT } from '../rate-limit'
import { guardRequest, guardServer, publicPagePath } from '../request-guard'
import { VISITOR_HEADER } from '../visitor'

function ask(
  url: string | undefined,
  remoteAddress: string | undefined,
  headers: Record<string, string> = {},
) {
  const req = { headers, socket: { remoteAddress }, url }
  const res = { end: mock(), writeHead: mock() }
  return {
    answered: guardRequest(
      req as unknown as IncomingMessage,
      res as unknown as ServerResponse,
    ),
    headers,
    res,
  }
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
    expect(data.res.writeHead.mock.calls[0]).toMatchObject([
      429,
      { 'cache-control': 'no-store', 'content-type': 'application/json' },
    ])
    expect(JSON.parse(data.res.end.mock.calls[0][0])).toMatchObject({
      code: 'too_many_requests',
    })

    const page = ask('/status/a', '198.51.100.1')
    expect(page.res.writeHead.mock.calls[0][1]['retry-after']).toMatch(/^\d+$/)
    expect(page.res.end.mock.calls[0][0]).toContain('잠시 후 다시 열어 주세요')

    // Everything else, and everyone else, goes on.
    expect(ask('/api/public/files/1', '198.51.100.1').answered).toBe(false)
    expect(ask('/status/a', '198.51.100.2').answered).toBe(false)
  })

  it('allows 600 for a nearby address many visitors may share', () => {
    for (let i = 0; i < SHARED_LIMIT; i++)
      expect(ask('/status/a', '172.17.0.1').answered).toBe(false)
    expect(ask('/status/a', '172.17.0.1').answered).toBe(true)
    // A visitor the proxy names has a count of their own.
    expect(
      ask('/status/a', '172.17.0.1', { 'x-forwarded-for': '198.51.100.9' })
        .answered,
    ).toBe(false)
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
      socket: { remoteAddress: '198.51.100.5' },
      url,
    }) as unknown as IncomingMessage
  const res = { end: mock(), writeHead: mock() } as unknown as ServerResponse

  server.emit('listening')
  expect(emit).toHaveBeenCalledTimes(1)
  for (let i = 0; i <= LIMIT; i++)
    expect(server.emit('request', req('/status/a'), res)).toBe(true)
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

import type { IncomingMessage, Server, ServerResponse } from 'node:http'

import { BASE_PATH } from './base-path'
import { createLimiter, SHARED_LIMIT, tooManyRequests } from './rate-limit'
import { identifyVisitor, proxyHops, VISITOR_HEADER } from './visitor'

const pages = createLimiter()
const sharedPages = createLimiter(SHARED_LIMIT)

/**
 * 공개 화면 and the data it refreshes with (FR-031). Its logo (/api/public/files), fonts and
 * styles are not counted. Written the way the router reads a path, so another spelling of the
 * same address counts too.
 */
export function publicPagePath(url: string, basePath = BASE_PATH) {
  let path: string
  try {
    path = decodeURIComponent(new URL(`http://localhost${url}`).pathname)
  } catch {
    return null
  }
  path = path.replaceAll('\\', '/').replace(/\/{2,}/g, '/')
  if (basePath && path.startsWith(`${basePath}/`))
    path = path.slice(basePath.length)
  if (/^\/api\/public\/status\/[^/]/.test(path)) return 'data'
  return /^\/status\/[^/]/.test(path) ? 'page' : null
}

/** A page opened past the limit: there is no last answer to show yet. */
function tooManyPage(seconds: number): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>잠시 후 다시 열어 주세요</title></head><body><h1>잠시 후 다시 열어 주세요</h1><p>짧은 시간에 요청이 많았습니다. ${seconds}초 뒤에 다시 열 수 있습니다.</p></body></html>`
}

/** Notes who is asking for the routes behind, and answers 429 itself. true: answered. */
export function guardRequest(
  req: IncomingMessage,
  res: ServerResponse,
): boolean {
  const visitor = identifyVisitor(
    req.socket.remoteAddress,
    req.headers['x-forwarded-for'],
    proxyHops(),
  )
  delete req.headers[VISITOR_HEADER]
  if (!visitor) return false
  req.headers[VISITOR_HEADER] = visitor.address

  const kind = publicPagePath(req.url ?? '/')
  const limiter = visitor.shared ? sharedPages : pages
  const wait = kind ? limiter.hit(visitor.address) : 0
  if (!wait) return false
  res.writeHead(429, {
    'cache-control': 'no-store',
    'content-type':
      kind === 'data' ? 'application/json' : 'text/html; charset=utf-8',
    'retry-after': String(wait),
  })
  res.end(
    kind === 'data' ? JSON.stringify(tooManyRequests(wait)) : tooManyPage(wait),
  )
  return true
}

/**
 * Puts the guard before every handler of the server. vinext gives routes no way to see the
 * connection, and a forwarded header alone can be made up.
 */
export function guardServer(prototype: Pick<Server, 'emit'>) {
  const emit = prototype.emit as (...args: unknown[]) => boolean
  prototype.emit = function guarded(this: Server, ...args: unknown[]) {
    const [event, req, res] = args
    if (
      event === 'request' &&
      guardRequest(req as IncomingMessage, res as ServerResponse)
    )
      return true
    return emit.apply(this, args)
  } as Server['emit']
}

import type { IncomingMessage, Server, ServerResponse } from 'node:http'

import { BASE_PATH } from './base-path'
import { createLimiter, SHARED_LIMIT, tooManyRequests } from './rate-limit'
import { identifyVisitor, proxyHops } from './visitor'
import {
  SHARED_HEADER,
  VISITOR_HEADER,
  WAIT_FOR_HEADER,
  WAIT_SECONDS_HEADER,
} from './visitor-headers'

const pages = createLimiter()
const sharedPages = createLimiter(SHARED_LIMIT)
/** app/status-wait: the screen shown instead of a page past the limit. */
const WAIT_PATH = '/status-wait'
/** Up to 5 seconds more by chance, so one office does not open its pages again all at once. */
const SPREAD_SECONDS = 5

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

/**
 * Puts a header on the request, or takes it off, in both lists Node keeps: the server of an
 * install reads `headers`, the development server `rawHeaders`.
 */
function setHeader(req: IncomingMessage, name: string, value?: string) {
  const kept: string[] = []
  for (let i = 0; i < req.rawHeaders.length; i += 2)
    if (req.rawHeaders[i].toLowerCase() !== name)
      kept.push(req.rawHeaders[i], req.rawHeaders[i + 1])
  delete req.headers[name]
  if (value !== undefined) {
    req.headers[name] = value
    kept.push(name, value)
  }
  req.rawHeaders.splice(0, Infinity, ...kept)
}

/**
 * Opened past the limit there is no last answer to keep, so the router renders the wait screen
 * (09-6-3) at the address asked for, with status 429.
 */
function showWaitScreen(
  req: IncomingMessage,
  res: ServerResponse,
  wait: number,
) {
  const extra = Math.floor(Math.random() * (SPREAD_SECONDS + 1))
  setHeader(req, WAIT_SECONDS_HEADER, String(wait + extra))
  // One slash: "//host" would be another site as a link.
  setHeader(req, WAIT_FOR_HEADER, `/${String(req.url).replace(/^[/\\]+/, '')}`)
  req.url = BASE_PATH + WAIT_PATH
  const writeHead = res.writeHead.bind(res) as (
    ...args: unknown[]
  ) => ServerResponse
  res.writeHead = ((_status: number, ...rest: unknown[]) =>
    writeHead(
      429,
      ...rest.filter((value) => typeof value !== 'string'),
    )) as ServerResponse['writeHead']
}

/** Notes who is asking for the routes behind, and stops them past the limit. true: answered. */
export function guardRequest(
  req: IncomingMessage,
  res: ServerResponse,
): boolean {
  const visitor = identifyVisitor(
    req.socket.remoteAddress,
    req.headers['x-forwarded-for'],
    proxyHops(),
  )
  for (const name of [
    VISITOR_HEADER,
    SHARED_HEADER,
    WAIT_SECONDS_HEADER,
    WAIT_FOR_HEADER,
  ])
    setHeader(req, name)
  if (!visitor) return false
  setHeader(req, VISITOR_HEADER, visitor.address)
  if (visitor.shared) setHeader(req, SHARED_HEADER, '1')

  const kind = publicPagePath(req.url ?? '/')
  const limiter = visitor.shared ? sharedPages : pages
  const wait = kind ? limiter.hit(visitor.address) : 0
  if (!wait) return false
  res.setHeader('cache-control', 'no-store')
  res.setHeader('retry-after', wait)
  // A move inside the app asks for the page's data, not a document: a plain 429 there.
  if (kind === 'page' && req.headers.rsc === undefined) {
    showWaitScreen(req, res, wait)
    return false
  }
  res.writeHead(429, { 'content-type': 'application/json' })
  res.end(JSON.stringify(tooManyRequests(wait)))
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

import { API_ORIGIN } from './api-origin'
import { BASE_PATH } from './base-path'
import { limitSignal } from './signal-limit'

const HOP_BY_HOP = ['connection', 'host', 'keep-alive', 'transfer-encoding']

/**
 * Forwards a browser request to the API process and streams the answer back
 * (JSON, Set-Cookie and the server-sent event stream).
 */
export async function proxyToApi(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const headers = new Headers(request.headers)
  // The visitor headers go along: lib/request-guard.ts wrote them over whatever was sent.
  for (const name of HOP_BY_HOP) headers.delete(name)
  headers.set('x-forwarded-host', url.host)
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''))

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
  // Under a basePath (the 체험판) the API still answers at /api/….
  const path = url.pathname.replace(new RegExp(`^${BASE_PATH}(?=/)`), '')
  const upstream = await limitSignal(path, request, () =>
    fetch(new URL(path + url.search, API_ORIGIN), {
      body: hasBody ? request.body : undefined,
      // Required by fetch when streaming a request body.
      duplex: hasBody ? 'half' : undefined,
      headers,
      method: request.method,
      redirect: 'manual',
    } as RequestInit),
  )

  const responseHeaders = new Headers(upstream.headers)
  // fetch has already decoded the body.
  for (const name of ['content-encoding', 'content-length', ...HOP_BY_HOP])
    responseHeaders.delete(name)
  // An admin's browser asks a 자체 도메인 from the admin screens, another address (FR-035). What it
  // is told is sealed, and no cookie goes along.
  if (path === '/api/public/domain-check') {
    responseHeaders.set('access-control-allow-origin', '*')
    responseHeaders.delete('access-control-allow-credentials')
    responseHeaders.set('cache-control', 'no-store')
  }
  return new Response(upstream.body, {
    headers: responseHeaders,
    status: upstream.status,
    statusText: upstream.statusText,
  })
}

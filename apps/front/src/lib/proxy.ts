import { API_ORIGIN } from './api-origin'

const HOP_BY_HOP = ['connection', 'host', 'keep-alive', 'transfer-encoding']

/**
 * Forwards a browser request to the API process and streams the answer back
 * (JSON, Set-Cookie and the server-sent event stream).
 */
export async function proxyToApi(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const headers = new Headers(request.headers)
  for (const name of HOP_BY_HOP) headers.delete(name)
  headers.set('x-forwarded-host', url.host)
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''))

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
  const upstream = await fetch(new URL(url.pathname + url.search, API_ORIGIN), {
    body: hasBody ? request.body : undefined,
    // Required by fetch when streaming a request body.
    duplex: hasBody ? 'half' : undefined,
    headers,
    method: request.method,
    redirect: 'manual',
  } as RequestInit)

  const responseHeaders = new Headers(upstream.headers)
  // fetch has already decoded the body.
  for (const name of ['content-encoding', 'content-length', ...HOP_BY_HOP])
    responseHeaders.delete(name)
  return new Response(upstream.body, {
    headers: responseHeaders,
    status: upstream.status,
    statusText: upstream.statusText,
  })
}

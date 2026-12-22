import { createLimiter, tooManyRequests } from './rate-limit'
import { VISITOR_HEADER } from './visitor-headers'

const signals = createLimiter()
const misses = createLimiter()

/** The token as the API reads it, so %34… and 4… count as one address. */
function signalToken(path: string): string | null {
  const token = /^\/api\/push\/([^/]+)\/?$/.exec(path)?.[1]
  try {
    return token ? decodeURIComponent(token) : null
  } catch {
    return null
  }
}

function refuse(seconds: number): Response {
  return Response.json(tooManyRequests(seconds), {
    headers: { 'retry-after': String(seconds) },
    status: 429,
  })
}

/**
 * 신호 주소 (FR-015, NFR-004): 60 a minute for each address, not for each visitor, because one
 * server can run many batch jobs. An address that does not exist counts against the visitor
 * instead, only after the API has said so: a real signal from the same place is never stopped.
 */
export async function limitSignal(
  path: string,
  request: Pick<Request, 'headers'>,
  send: () => Promise<Response>,
): Promise<Response> {
  const token = signalToken(path)
  if (!token) return send()
  const wait = signals.hit(token)
  if (wait) return refuse(wait)

  const answer = await send()
  const visitor = request.headers.get(VISITOR_HEADER)
  if (answer.status !== 404 || !visitor) return answer
  const blocked = misses.hit(visitor)
  if (!blocked) return answer
  await answer.body?.cancel()
  return refuse(blocked)
}

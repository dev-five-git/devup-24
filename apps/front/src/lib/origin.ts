import { headers } from 'next/headers'

/**
 * The address the admin screen was opened at, e.g. "https://monitor.devfive.kr": batch-job
 * push URLs are this plus the API's /api/push/{token} (명세 11:11604). A proxy in front
 * passes the outside host and scheme in X-Forwarded-*.
 */
export async function requestOrigin(): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost'
  const proto = h.get('x-forwarded-proto') ?? 'http'
  return `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}`
}

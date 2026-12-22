/** As long as the server itself waits for the domain. */
const WAIT_MS = 10_000

/**
 * What this browser is answered at a 자체 도메인 (유진 12/22): an admin may get there where the server
 * cannot reach its own public address. The browser stops at a wrong certificate, and only this
 * server can read or make the answer. null: it did not get there.
 */
export async function proofFrom(domain: string): Promise<string | null> {
  try {
    const res = await fetch(`https://${domain}/api/public/domain-check`, {
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(WAIT_MS),
    })
    const { proof } = (await res.json()) as { proof?: unknown }
    return typeof proof === 'string' ? proof : null
  } catch {
    return null
  }
}

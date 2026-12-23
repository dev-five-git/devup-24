import { afterEach, expect, mock, test } from 'bun:test'

import { proofFrom } from '../domain-proof'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

test.each([
  ['this server', async () => Response.json({ proof: 'enc:v1:x' }), 'enc:v1:x'],
  ['another server', async () => Response.json({ status: 'ok' }), null],
  ['a page of something else', async () => new Response('<html>'), null],
  [
    'nobody, or a wrong certificate',
    async () => {
      throw new TypeError('Failed to fetch')
    },
    null,
  ],
] as [string, () => Promise<Response>, string | null][])(
  'answered by %s',
  async (_, answer, proof) => {
    const fetched = mock(answer)
    globalThis.fetch = fetched as unknown as typeof fetch
    expect(await proofFrom('status.devfive.kr')).toBe(proof)
    const [url, init] = fetched.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe('https://status.devfive.kr/api/public/domain-check')
    // The cookies of the admin screens are nobody else's.
    expect(init.credentials).toBe('omit')
  },
)

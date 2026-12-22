import { describe, expect, it, mock, test } from 'bun:test'

import { LIMIT } from '../rate-limit'
import { limitSignal } from '../signal-limit'
import { VISITOR_HEADER } from '../visitor-headers'

const from = (visitor?: string) => ({
  headers: new Headers(visitor ? { [VISITOR_HEADER]: visitor } : {}),
})
const known = () => Promise.resolve(Response.json({ ok: true }))
const unknown = () => Promise.resolve(new Response('{}', { status: 404 }))
const unknownEmpty = () => Promise.resolve(new Response(null, { status: 404 }))

/** The statuses of requests asked one after another. */
async function statuses(count: number, ask: (i: number) => Promise<Response>) {
  const seen: number[] = []
  for (let i = 0; i < count; i++) seen.push((await ask(i)).status)
  return seen
}
const all = (count: number, status: number) =>
  Array.from({ length: count }, () => status)

describe('limitSignal', () => {
  it('allows 60 signals a minute for each address, however many share a server', async () => {
    const send = mock(known)
    const both = await statuses(LIMIT * 2, (i) =>
      limitSignal(i % 2 ? '/api/push/a1' : '/api/push/b1', from('v1'), send),
    )
    expect(both).toEqual(all(LIMIT * 2, 200))
    // Another spelling of the same address.
    const refused = await limitSignal('/api/push/%611', from('v1'), send)
    expect(refused.status).toBe(429)
    expect(refused.headers.get('retry-after')).toMatch(/^\d+$/)
    expect(await refused.json()).toMatchObject({ code: 'too_many_requests' })
    expect(send).toHaveBeenCalledTimes(LIMIT * 2)
  })

  // A visitor has tried 60 addresses that do not exist; who asks next, and for what.
  test.each([
    ['m1', 'one more of them is stopped', 'm1', unknown, 429],
    ['m2', 'one without a body too', 'm2', unknownEmpty, 429],
    ['m3', 'a real signal from the same place goes on', 'm3', known, 200],
    ['m4', 'another visitor is not affected', 'm4-other', unknown, 404],
    ['m5', 'nobody to count against', undefined, unknown, 404],
  ])(
    'after 60 misses of %s: %s',
    async (visitor, _name, next, send, status) => {
      const misses = await statuses(LIMIT, (i) =>
        limitSignal(`/api/push/${visitor}-${i}`, from(visitor), unknown),
      )
      expect(misses).toEqual(all(LIMIT, 404))
      const last = await limitSignal(
        `/api/push/${visitor}-last`,
        from(next),
        send,
      )
      expect(last.status).toBe(status)
    },
  )

  test.each(['/api/monitors', '/api/push/', '/api/push/%zz'])(
    'leaves %s alone',
    async (path) => {
      const seen = await statuses(LIMIT + 1, () =>
        limitSignal(path, from('v5'), known),
      )
      expect(seen).toEqual(all(LIMIT + 1, 200))
    },
  )
})

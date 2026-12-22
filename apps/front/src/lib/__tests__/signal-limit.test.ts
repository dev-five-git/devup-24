import { describe, expect, it, mock } from 'bun:test'

import { LIMIT } from '../rate-limit'
import { limitSignal } from '../signal-limit'
import { VISITOR_HEADER } from '../visitor'

const from = (visitor?: string) => ({
  headers: new Headers(visitor ? { [VISITOR_HEADER]: visitor } : {}),
})
const known = () => Promise.resolve(Response.json({ ok: true }))
const unknown = () => Promise.resolve(new Response('{}', { status: 404 }))

describe('limitSignal', () => {
  it('allows 60 signals a minute for each address, however many share a server', async () => {
    const send = mock(known)
    for (let i = 0; i < LIMIT; i++) {
      expect((await limitSignal('/api/push/a1', from('v1'), send)).status).toBe(
        200,
      )
      expect((await limitSignal('/api/push/b1', from('v1'), send)).status).toBe(
        200,
      )
    }
    const refused = await limitSignal('/api/push/%611', from('v1'), send)
    expect(refused.status).toBe(429)
    expect(refused.headers.get('retry-after')).toMatch(/^\d+$/)
    expect(await refused.json()).toMatchObject({ code: 'too_many_requests' })
    expect(send).toHaveBeenCalledTimes(LIMIT * 2)
  })

  it('stops a visitor trying addresses, but never a real signal from the same place', async () => {
    const guess = (i: number, visitor?: string) =>
      limitSignal(`/api/push/guess-${i}`, from(visitor), unknown)
    for (let i = 0; i < LIMIT; i++)
      expect((await guess(i, 'v2')).status).toBe(404)
    expect((await guess(LIMIT, 'v2')).status).toBe(429)
    expect((await limitSignal('/api/push/c1', from('v2'), known)).status).toBe(
      200,
    )
    expect((await guess(LIMIT, 'v3')).status).toBe(404)
    // Nobody to count against.
    expect((await guess(LIMIT)).status).toBe(404)
  })

  it('refuses a miss without a body too', async () => {
    const empty = () => Promise.resolve(new Response(null, { status: 404 }))
    let last = 0
    for (let i = 0; i <= LIMIT; i++)
      last = (await limitSignal(`/api/push/e-${i}`, from('v4'), empty)).status
    expect(last).toBe(429)
  })

  it('leaves every other path alone', async () => {
    for (const path of ['/api/monitors', '/api/push/', '/api/push/%zz'])
      for (let i = 0; i <= LIMIT; i++)
        expect((await limitSignal(path, from('v5'), known)).status).toBe(200)
  })
})

import { describe, expect, it } from 'bun:test'

import { lockLeft, msLeft, wholeMinutes } from '../lock'

describe('lock helpers', () => {
  const now = Date.parse('2026-12-21T03:00:00Z')

  it.each([
    [541_000, 10],
    [540_000, 9],
    [-60_000, 1],
  ])('%i ms are %i minutes on the screen', (ms, minutes) => {
    expect(wholeMinutes(ms)).toBe(minutes)
  })

  it('counts the milliseconds a login still waits', () => {
    expect(msLeft('2026-12-21T03:00:01Z', now)).toBe(1000)
    expect(msLeft(new Date(Date.now() - 1).toISOString())).toBeLessThan(0)
  })

  it('reports only a lock that is still ahead', () => {
    expect(lockLeft('2026-12-21T03:14:30Z', now)).toBe(870_000)
    expect(lockLeft('2026-12-21T03:00:00Z', now)).toBeUndefined()
    expect(lockLeft('not a date', now)).toBeUndefined()
    expect(lockLeft(undefined)).toBeUndefined()
  })
})

import { describe, expect, it } from 'bun:test'

import { lockMinutesLeft, msLeft, remainingMinutes } from '../lock'

describe('lock helpers', () => {
  const now = Date.parse('2026-12-21T03:00:00Z')

  it('rounds the remaining time up to whole minutes', () => {
    expect(remainingMinutes('2026-12-21T03:09:01Z', now)).toBe(10)
    expect(remainingMinutes('2026-12-21T03:09:00Z', now)).toBe(9)
    expect(remainingMinutes('2026-12-21T02:59:00Z', now)).toBe(1)
  })

  it('counts the milliseconds a login still waits', () => {
    expect(msLeft('2026-12-21T03:00:01Z', now)).toBe(1000)
    expect(msLeft(new Date(Date.now() - 1).toISOString())).toBeLessThan(0)
  })

  it('reports only a lock that is still ahead', () => {
    expect(lockMinutesLeft('2026-12-21T03:14:30Z', now)).toBe(15)
    expect(lockMinutesLeft('2026-12-21T03:00:00Z', now)).toBeUndefined()
    expect(lockMinutesLeft('not a date', now)).toBeUndefined()
    expect(lockMinutesLeft(undefined, now)).toBeUndefined()
    expect(lockMinutesLeft(new Date(Date.now() + 60_000).toISOString())).toBe(1)
  })
})

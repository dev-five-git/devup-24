import { describe, expect, it } from 'bun:test'

import { eventTime, gmtLabel, offsetMinutes, zonedParts } from '../timezone'

describe('offsetMinutes', () => {
  it('reads fixed and daylight-saving offsets', () => {
    const winter = new Date('2026-01-15T12:00:00Z')
    const summer = new Date('2026-07-15T12:00:00Z')
    expect(offsetMinutes('Asia/Seoul', winter)).toBe(540)
    expect(offsetMinutes('UTC', winter)).toBe(0)
    expect(offsetMinutes('America/New_York', winter)).toBe(-300)
    expect(offsetMinutes('America/New_York', summer)).toBe(-240)
    expect(offsetMinutes('Asia/Kolkata', summer)).toBe(330)
  })

  it('handles midnight and a date line crossing', () => {
    expect(offsetMinutes('Asia/Seoul', new Date('2026-12-31T15:00:00Z'))).toBe(
      540,
    )
    expect(
      offsetMinutes('Pacific/Kiritimati', new Date('2026-06-01T23:30:00Z')),
    ).toBe(840)
  })
})

describe('gmtLabel', () => {
  it('writes the design notation', () => {
    expect(gmtLabel(540)).toBe('GMT+9')
    expect(gmtLabel(-240)).toBe('GMT-4')
    expect(gmtLabel(330)).toBe('GMT+5:30')
    expect(gmtLabel(-570)).toBe('GMT-9:30')
    expect(gmtLabel(0)).toBe('GMT')
  })
})

describe('zonedParts', () => {
  it('reads the wall clock of the zone', () => {
    expect(zonedParts('Asia/Seoul', new Date('2026-12-31T15:30:09Z'))).toEqual({
      day: 1,
      hour: 0,
      minute: 30,
      month: 1,
      second: 9,
      year: 2027,
    })
  })
})

describe('eventTime', () => {
  const now = new Date('2026-12-21T05:10:00Z')

  it('shows only the time for today in the zone', () => {
    expect(eventTime('2026-12-21T05:02:00Z', 'Asia/Seoul', now)).toBe('14:02')
    expect(eventTime('2026-12-20T15:00:00Z', 'Asia/Seoul', now)).toBe('00:00')
  })

  it('adds the date for other days', () => {
    expect(eventTime('2026-12-20T14:59:00Z', 'Asia/Seoul', now)).toBe(
      '12/20 23:59',
    )
    expect(eventTime('2026-11-05T09:30:00Z', 'Asia/Seoul', now)).toBe(
      '11/05 18:30',
    )
    expect(eventTime('2026-12-20T14:59:00Z', 'UTC', now)).toBe('12/20 14:59')
  })
})

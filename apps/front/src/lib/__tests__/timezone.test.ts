import { describe, expect, it } from 'bun:test'

import { gmtLabel, offsetMinutes } from '../timezone'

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

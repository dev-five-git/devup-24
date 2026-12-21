import { describe, expect, it } from 'bun:test'

import { dayTone, RED_SECONDS } from '../day-tone'

const done = [{ resolvedAt: '2026-12-21T05:00:00Z' }]
describe('dayTone (명세 09 31:65779, 04 11:11609)', () => {
  it('reds a day from 30분 of outage or while one goes on', () => {
    expect(RED_SECONDS).toBe(1800)
    expect(
      dayTone({ incidentSeconds: 1799, incidents: done, uptime: 99 }),
    ).toBe('incident')
    expect(
      dayTone({ incidentSeconds: 1800, incidents: done, uptime: 97 }),
    ).toBe('down')
    expect(
      dayTone({
        incidentSeconds: 60,
        incidents: [{ resolvedAt: null }],
        uptime: 99,
      }),
    ).toBe('down')
  })

  it('puts an outage before 점검, and greys a day without checks', () => {
    expect(
      dayTone({
        incidentSeconds: 60,
        incidents: done,
        maintenance: true,
        uptime: 99,
      }),
    ).toBe('incident')
    expect(
      dayTone({
        incidentSeconds: 0,
        incidents: [],
        maintenance: true,
        uptime: 100,
      }),
    ).toBe('maintenance')
    expect(dayTone({ incidentSeconds: 0, incidents: [], uptime: null })).toBe(
      'empty',
    )
    expect(dayTone({ incidentSeconds: 0, incidents: [], uptime: 100 })).toBe(
      'up',
    )
  })
})

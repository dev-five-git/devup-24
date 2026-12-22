import { describe, expect, it } from 'bun:test'

import { periodOf } from '@/components/pages/monitors/[id]/periods'

import {
  axisTop,
  checkTime,
  clock,
  dayClock,
  daysLeft,
  dayTime,
  duration,
  isoDate,
  monthDay,
  outageAge,
  shortDate,
  soFar,
  span,
} from '../format'

const NOW = new Date('2026-12-21T05:00:00Z')

describe('monitor format', () => {
  it('writes check times with the date only on another day', () => {
    expect(checkTime('2026-12-21T04:59:07Z', 'Asia/Seoul', NOW)).toBe(
      '13:59:07',
    )
    expect(checkTime('2026-12-20T04:59:07Z', 'Asia/Seoul', NOW)).toBe(
      '12/20 13:59:07',
    )
    expect(dayTime('2026-11-03T00:12:00Z', 'Asia/Seoul')).toBe('11/03 09:12')
    expect(clock('2026-11-03T00:12:00Z', 'Asia/Seoul')).toBe('09:12')
    expect(isoDate('2026-11-19T15:30:00Z', 'Asia/Seoul')).toBe('2026-11-20')
    expect(monthDay('2026-11-03')).toBe('11월 3일')
    expect(shortDate('2026-11-03')).toBe('11/3')
  })

  it('writes durations and how long an outage has lasted', () => {
    expect(duration(30)).toBe('1분 미만')
    expect(duration(180)).toBe('3분')
    expect(duration(3600)).toBe('1시간')
    expect(duration(4800)).toBe('1시간 20분')
    expect(outageAge(5)).toBe('1분째')
    expect(outageAge(720)).toBe('12분째')
    expect(outageAge(7200)).toBe('2시간째')
    expect(outageAge(10_140)).toBe('2시간 49분째')
    // Counting the minute in progress, like 장애 N분째, for totals with an ongoing outage.
    expect(soFar(12_059)).toBe('3시간 21분')
    expect(duration(12_059)).toBe('3시간 20분')
  })

  it('counts certificate days and rounds the axis to four steps', () => {
    expect(daysLeft('2027-01-04T05:00:00Z', NOW)).toBe(14)
    expect(daysLeft('2026-12-19T05:00:00Z', NOW)).toBe(-2)
    expect(axisTop([])).toBe(100)
    expect(axisTop([248, 296])).toBe(400)
    expect(axisTop([410])).toBe(600)
    expect(axisTop([90_000])).toBe(120_000)
    // Two steps on Mobile 360: 300ms over 150ms for a 260ms line.
    expect(axisTop([260], 2)).toBe(300)
    expect(axisTop([30_000], 2)).toBe(40_000)
  })

  it('names the day of batch-job times and their spans', () => {
    // NOW is 14:00 on 12/21 in Seoul.
    expect(dayClock('2026-12-20T18:12:00Z', 'Asia/Seoul', NOW)).toBe(
      '오늘 03:12',
    )
    expect(dayClock('2026-12-21T18:12:00Z', 'Asia/Seoul', NOW)).toBe(
      '내일 03:12',
    )
    expect(dayClock('2026-12-19T23:50:00Z', 'Asia/Seoul', NOW)).toBe(
      '어제 08:50',
    )
    expect(dayClock('2026-12-18T23:50:00Z', 'Asia/Seoul', NOW)).toBe(
      '12/19 08:50',
    )
    expect(span(86_400)).toBe('하루')
    expect(span(172_800)).toBe('2일')
    expect(span(3600)).toBe('1시간')
    expect(span(600)).toBe('10분')
    expect(span(45)).toBe('45초')
    expect(span(0)).toBe('0초')
  })

  it('falls back to 24시간 for an unknown period', () => {
    expect(periodOf('90d')).toBe('90d')
    expect(periodOf('1y')).toBe('24h')
    expect(periodOf(undefined)).toBe('24h')
  })
})

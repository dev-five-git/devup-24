import { describe, expect, it } from 'bun:test'

import { monitorHref } from '../address'

describe('the address of a monitor (명세 82:33677)', () => {
  it.each([
    [{}, '/monitors/4'],
    [{ failedOnly: false, more: 0, page: 1, period: '24h' }, '/monitors/4'],
    [{ period: '7d' }, '/monitors/4?period=7d'],
    [{ failedOnly: true, page: 2 }, '/monitors/4?failed=1&page=2'],
    [
      { failedOnly: true, page: 3, period: '90d' },
      '/monitors/4?period=90d&failed=1&page=3',
    ],
    [{ more: 2, period: '30d' }, '/monitors/4?period=30d&more=2'],
  ] as const)('%j', (view, href) => {
    expect(monitorHref(4, view)).toBe(href)
  })
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

// The shim is one script for the browser, so its two functions are read out of the file.
const shim = readFileSync(join(import.meta.dir, '../shim.js'), 'utf8')
const { byKey, keyOf } = new Function(
  shim.slice(
    shim.indexOf('function keyOf('),
    shim.indexOf('QUERIES = byKey(QUERIES)'),
  ) + '; return { byKey, keyOf }',
)() as {
  byKey: (saved: Record<string, string>) => Record<string, string>
  keyOf: (path: string, search: string) => string
}

describe('the saved screen an address gets', () => {
  const saved = {
    '/': 'dashboard',
    '/?q=&status=&tag=': 'dashboard, the form with nothing chosen',
    '/?q=&status=up&tag=': 'up, by the form',
    '/?status=up': 'up, by the card',
    '/incidents': 'incidents',
    '/incidents?monitor=&period=90d&state=': 'incidents of 90 days',
    '/maintenances': 'upcoming',
    '/maintenances?tab=running': 'running',
    '/monitors/1': 'monitor',
    '/monitors/1?period=7d': 'monitor, 7 days',
  }
  const screens = byKey(saved)

  it.each([
    ['/', '', 'dashboard'],
    ['/', '?q=&status=&tag=', 'dashboard'],
    ['/', '?status=up', 'up, by the card'],
    ['/', '?q=&status=up&tag=', 'up, by the card'],
    ['/incidents', '?period=90d', 'incidents of 90 days'],
    ['/incidents', '?monitor=&period=90d&state=', 'incidents of 90 days'],
    ['/maintenances', '', 'upcoming'],
    ['/maintenances', '?tab=running&_rsc=abc', 'running'],
    ['/monitors/1', '?period=7d', 'monitor, 7 days'],
    ['/monitors/1', '?period=30d', undefined],
  ])('%s%s', (path, search, screen) => {
    expect(screens[keyOf(path, search)]).toBe(screen as string)
  })
})

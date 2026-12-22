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

const pastSaved = (saved: Record<string, string>, address: string) =>
  new Function(
    'SCREENS',
    'BASE',
    'location',
    'keyOf',
    shim.slice(
      shim.indexOf('function screenOf('),
      shim.indexOf('function answer('),
    ) + '; return pastSaved',
  )(
    byKey(saved),
    '/devup-24',
    { origin: 'https://demo.example' },
    keyOf,
  )(new URL(address, 'https://demo.example'))

describe('a link past the pages that were saved', () => {
  const saved = {
    '/devup-24/monitors/1': 'monitor',
    '/devup-24/monitors/1?failed=1': 'failed checks',
    '/devup-24/monitors/1?more=3': 'three presses',
    '/devup-24/monitors/1?page=3': 'page 3',
    '/devup-24/monitors/1?page=3&period=7d': 'page 3 of 7 days',
  }

  it.each([
    ['/devup-24/monitors/1', false],
    ['/devup-24/monitors/1?page=3', false],
    ['/devup-24/monitors/1?period=7d&page=3', false],
    ['/devup-24/monitors/1?page=4', true],
    ['/devup-24/monitors/1?period=7d&page=4', true],
    ['/devup-24/monitors/1?failed=1&page=2', true],
    ['/devup-24/monitors/1?more=3', false],
    ['/devup-24/monitors/1?more=4', true],
    // A word typed into 찾기 is not a page of a list.
    ['/devup-24/monitors/1?q=pay', false],
    // Not a screen of the 체험판 at all.
    ['/devup-24/unknown?page=4', false],
    ['https://github.com/dev-five-git/devup-24?page=4', false],
  ])('%s: %p', (address, past) => {
    expect(pastSaved(saved, address)).toBe(past)
  })
})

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

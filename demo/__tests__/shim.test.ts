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

it('has no file to make: [지금 만들어 내려받기] is stopped, by the words on it', () => {
  const words = new Function(
    `${shim.slice(shim.indexOf('var SENDS'), shim.indexOf('// Run buttons'))}; return SENDS`,
  )() as string[]
  const row = readFileSync(
    join(
      import.meta.dir,
      '../../apps/front/src/components/pages/status-pages/[id]/static/DownloadRow.tsx',
    ),
    'utf8',
  )
  expect(words).toContain('지금 만들어 내려받기')
  expect(row).toContain("'지금 만들어 내려받기'")
})

it('says that a file cannot be had, for the buttons that make one (하린 12/24)', () => {
  const noteFor = new Function(
    'NOTE',
    'NO_FILE',
    `${shim.slice(shim.indexOf('var FILES'), shim.indexOf('function stop('))}; return noteFor`,
  )('저장', '파일') as (button: { textContent: string } | null) => string
  const said = ['지금 만들어 내려받기', ' 내보내기\n', '저장'].map(
    (textContent) => noteFor({ textContent }),
  )
  expect(said).toEqual(['파일', '파일', '저장'])
  // Sent with Enter there is no button.
  expect(noteFor(null)).toBe('저장')
  expect(shim).toContain("'체험판에서는 파일을 내려받을 수 없습니다.'")
})

describe('the bar moves into the page', () => {
  const matched = (skip: { parentNode: object } | null) =>
    (
      new Function(
        'skipLink',
        `${shim.slice(shim.indexOf('function matched('), shim.indexOf('var waited'))}; return matched`,
      )(() => skip) as () => boolean
    )()

  it.each([
    [
      'while React is still matching what is around it',
      { parentNode: {} },
      false,
    ],
    ['once React has marked it', { parentNode: { __reactFiber$x1: {} } }, true],
    ['on a screen without 본문으로 건너뛰기', null, true],
  ])('%s: %p is %p', (_, skip, now) => {
    expect(matched(skip)).toBe(now)
  })
})

describe('a server action', () => {
  const ask = (action: string, body: string) => {
    const said: string[] = []
    const window = {} as {
      fetch: (url: string, init: object) => Promise<Response>
    }
    new Function(
      'window',
      'READS',
      'NOTE',
      'toast',
      'console',
      shim.slice(
        shim.indexOf('// Server actions that only read, asked'),
        shim.indexOf('// 로고 올리기'),
      ),
    )(
      window,
      { linkedMonitors: { '[1]': { body: 'saved', headers: {} } } },
      '저장하거나 보내지 않습니다',
      (text: string) => said.push(text),
      { warn: () => {} },
    )
    const answer = window.fetch('/', {
      body,
      headers: { 'x-rsc-action': `0a1b2c#${action}` },
      method: 'POST',
    })
    return { answer, said }
  }

  it('answers a read from what was saved', async () => {
    const { answer, said } = ask('linkedMonitors', '[1]')
    expect(await (await answer).text()).toBe('saved')
    expect(said).toEqual([])
  })

  it('fails quietly for what a form asks as it is filled in (검수 12/23)', async () => {
    const { answer, said } = ask('planTurns', '[null,{}]')
    expect(await answer.catch((e: Error) => e.name)).toBe('TypeError')
    expect(said).toEqual([])
  })

  it('says that a write is not sent', () => {
    const { said } = ask('saveMonitor', '[]')
    expect(said).toEqual(['저장하거나 보내지 않습니다'])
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

describe('[삭제] on a phone (하린 2027-01-02)', () => {
  // The address is a list's: /status-pages/1 has its own rule.
  const isWrite = new Function(
    'BASE',
    'location',
    `${shim.slice(
      shim.indexOf('var SENDS'),
      shim.indexOf("window.addEventListener(\n    'click'"),
    )}; return isWrite`,
  )('/devup-24', { pathname: '/devup-24/channels/' }) as (
    button: Element,
  ) => boolean
  const within = (dialog: string) => {
    const box = document.createElement('div')
    box.innerHTML = `${dialog}<button>삭제</button></dialog>`
    return isWrite(box.querySelector('button') as Element)
  }

  it('opens the 확인 창 from the ⋯ sheet, and is stopped in the 확인 창', () => {
    expect(within('<dialog data-motion="sheet">')).toBe(false)
    expect(within('<dialog>')).toBe(true)
  })

  it.each(['common/ActionSheet.tsx', 'pages/monitors/[id]/MonitorSheet.tsx'])(
    '%s is the sheet it knows',
    (file) => {
      expect(
        readFileSync(
          join(import.meta.dir, '../../apps/front/src/components', file),
          'utf8',
        ),
      ).toContain('data-motion="sheet"')
    },
  )
})

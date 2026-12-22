import { describe, expect, it } from 'bun:test'

import { updateLine } from '../update-line'

// 2026-12-22 14:10 KST.
const NOW = new Date('2026-12-22T05:10:00Z')
const on = {
  available: false,
  checkedAt: '2026-12-22T00:00:00Z',
  enabled: true,
  error: null,
  latest: null,
}
const newer = { available: true, latest: { version: '0.1.2' } }
const YESTERDAY = '2026-12-21T09:30:00Z'

describe('updateLine (명세 31:38945)', () => {
  it.each([
    ['a new version', newer, '마지막 확인 오늘 09:00 · v0.1.2 있음'],
    ['the latest', {}, '마지막 확인 오늘 09:00 · 최신 버전입니다'],
    [
      'an older release than this build',
      { latest: { version: '0.1.0' } },
      '마지막 확인 오늘 09:00 · 최신 버전입니다',
    ],
    [
      'failed today',
      { ...newer, error: 'x' },
      '오늘 09:00 확인 실패 · 내일 다시 확인합니다',
    ],
    [
      'failed yesterday',
      { checkedAt: YESTERDAY, error: 'x' },
      '12/21 18:30 확인 실패 · 오늘 다시 확인합니다',
    ],
    [
      'checked yesterday',
      { checkedAt: YESTERDAY },
      '마지막 확인 12/21 18:30 · 최신 버전입니다',
    ],
    [
      'never checked',
      { checkedAt: null },
      '아직 확인하지 않았습니다 · 곧 확인합니다',
    ],
    [
      'off',
      { ...newer, enabled: false },
      '꺼져 있습니다. 새 버전이 나와도 알려 드리지 않습니다.',
    ],
  ])('%s', (_, change, expected) => {
    expect(updateLine({ ...on, ...change }, 'Asia/Seoul', NOW)).toBe(expected)
  })
})

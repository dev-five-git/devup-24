import { describe, expect, test } from 'bun:test'

import {
  type ApiKey,
  expiries,
  keysLine,
  keyState,
  lastUsed,
} from '../api-keys'

const KEY: ApiKey = {
  customerId: 1,
  id: 1,
  name: '배포 자동화',
  role: 'read',
  startsWith: 'd24_7Fa2',
  state: 'on',
}
const NOW = new Date('2026-12-22T04:40:00Z')

test.each([
  ['사용 중', 'up', { daysLeft: null }],
  ['사용 중', 'up', { daysLeft: 8 }],
  ['만료 7일 전', 'warning', { daysLeft: 7 }],
  ['내일 만료', 'warning', { daysLeft: 1 }],
  ['오늘 만료', 'warning', { daysLeft: 0 }],
  ['꺼짐', 'plain', { daysLeft: 3, state: 'off' }],
  ['만료됨', 'down', { daysLeft: -2, state: 'expired' }],
] as const)('%s', (label, tone, over) => {
  expect(keyState({ ...KEY, ...over })).toEqual({ label, tone })
})

test.each([
  [null, '아직 없음'],
  ['2026-12-22T04:40:00Z', '오늘 13:40'],
  ['2026-11-05T13:10:00Z', '11/05 22:10'],
])('last used %p: %s', (lastUsedAt, says) => {
  expect(lastUsed({ ...KEY, lastUsedAt }, 'Asia/Seoul', NOW)).toBe(says)
})

describe('expiries', () => {
  test.each([
    ['Asia/Seoul', NOW, ['2027-01-21', '2027-03-22', '2027-12-22', '']],
    // Still the day before there.
    [
      'America/New_York',
      new Date('2026-12-22T03:00:00Z'),
      ['2027-01-20', '2027-03-21', '2027-12-21', ''],
    ],
    [
      'Asia/Seoul',
      new Date('2028-02-29T03:00:00Z'),
      ['2028-03-30', '2028-05-29', '2029-02-28', ''],
    ],
  ])('on the clocks of %s', (zone, now, days) => {
    expect(expiries(zone, now).map((e) => e.value)).toEqual(days)
  })

  test('says the day', () => {
    expect(expiries('Asia/Seoul', NOW).map((e) => e.label)).toEqual([
      '30일 뒤 (2027-01-21)',
      '90일 뒤 (2027-03-22)',
      '1년 뒤 (2027-12-22)',
      '만료 없음',
    ])
  })
})

test.each([
  [
    1,
    6,
    '‘배포 자동화’ API 키가 6일 뒤 만료됩니다',
    '가나다 복지관의 키입니다. 만료되면 이 키를 쓰는 프로그램이 멈춥니다. 새 키로 바꾼 뒤 이 키를 꺼 주세요.',
  ],
  [1, 1, '‘배포 자동화’ API 키가 내일 만료됩니다', '가나다 복지관의 키입니다.'],
  [1, 0, '‘배포 자동화’ API 키가 오늘 만료됩니다', '가나다 복지관의 키입니다.'],
  [
    3,
    6,
    'API 키 3개가 곧 만료됩니다',
    '가장 빠른 것은 ‘배포 자동화’(가나다 복지관)이고 6일 뒤입니다. 새 키로 바꾼 뒤 예전 키를 꺼 주세요.',
  ],
  [
    2,
    1,
    'API 키 2개가 곧 만료됩니다',
    '가장 빠른 것은 ‘배포 자동화’(가나다 복지관)이고 내일 만료됩니다.',
  ],
])('%i of them, %i days left', (count, daysLeft, title, text) => {
  const line = keysLine({
    count,
    customerIds: [2],
    customerName: '가나다 복지관',
    daysLeft,
    name: '배포 자동화',
  })
  expect(line.title).toBe(title)
  expect(line.text).toStartWith(text)
})

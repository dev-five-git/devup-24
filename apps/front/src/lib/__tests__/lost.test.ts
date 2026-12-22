import { describe, expect, it } from 'bun:test'

import {
  type LostHeaders,
  lostNames,
  lostWords,
  onlyTwoFactor,
  secretsLine,
} from '../lost'

const some = (n: number) =>
  Array.from({ length: n }, (_, id) => ({ customerName: '', id, name: '' }))

describe('what has to be typed again', () => {
  it.each<[string, LostHeaders, string, string, string]>([
    [
      'token',
      { auth: 'bearer', headers: [] },
      '토큰',
      '토큰을',
      '토큰 다시 넣기',
    ],
    [
      'password',
      { auth: 'basic', headers: [] },
      '비밀번호',
      '비밀번호를',
      '비밀번호 다시 넣기',
    ],
    [
      '인증 of another kind',
      { auth: 'unknown', headers: [] },
      '인증 값',
      '인증 값을',
      '값 다시 넣기',
    ],
    [
      'header',
      { auth: null, headers: ['X-Api-Key'] },
      'X-Api-Key',
      'X-Api-Key 값을',
      '값 다시 넣기',
    ],
    [
      'token and header',
      { auth: 'bearer', headers: ['Cookie'] },
      '토큰, Cookie',
      '토큰을',
      '토큰 다시 넣기',
    ],
  ])('%s', (_, lost, names, it, again) => {
    expect([lostNames(lost), lostWords(lost)]).toEqual([names, { again, it }])
  })

  it.each([
    [
      2,
      1,
      true,
      false,
      '감시 2개의 확인이 멈췄습니다. 알림 채널 1개와 메일로 알림을 보낼 수 없습니다.',
    ],
    [
      1,
      0,
      false,
      true,
      '감시 1개의 확인이 멈췄습니다. 2단계 인증 번호도 확인할 수 없습니다.',
    ],
    [1, 0, false, false, '감시 1개의 확인이 멈췄습니다.'],
    [0, 3, false, false, '알림 채널 3개로 알림을 보낼 수 없습니다.'],
    [0, 0, true, false, '메일로 알림을 보낼 수 없습니다.'],
  ])(
    '감시 %i, 채널 %i, 메일 %p, 2단계 인증 %p',
    (monitors, channels, mail, twoFactor, said) => {
      const lost = {
        channels: some(channels),
        mail,
        monitors: some(monitors),
        twoFactor,
      }
      expect(secretsLine(lost)).toBe(
        `열쇠 파일(secret.key)이 바뀌었습니다. ${said}`,
      )
      expect(onlyTwoFactor(lost)).toBe(false)
      expect(
        onlyTwoFactor({
          channels: [],
          mail: false,
          monitors: [],
          twoFactor: true,
        }),
      ).toBe(true)
    },
  )
})

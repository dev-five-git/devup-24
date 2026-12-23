import { describe, expect, it } from 'bun:test'

import {
  emptyLine,
  emptyOf,
  emptyTitle,
  type LostHeaders,
  lostNames,
  lostWords,
  onlyEmpty,
  onlyTwoFactor,
  secretsLine,
  waitingLine,
} from '../lost'

const some = (n: number, empty = false) =>
  Array.from({ length: n }, (_, id) => ({
    customerName: '가',
    empty,
    id,
    name: '',
    paused: false,
  }))

describe('what has to be typed again', () => {
  it.each<[string, Omit<LostHeaders, 'empty'>, string, string, string]>([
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
    const all = { ...lost, empty: false }
    const { is, ...words } = lostWords(all)
    expect([lostNames(all), words]).toEqual([names, { again, it }])
    // The same thing as a subject: 토큰이, 비밀번호가, 값이.
    expect(is.slice(0, -1)).toBe(it.slice(0, -1))
    expect(is).toEndWith(it.endsWith('를') ? '가' : '이')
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
        pages: [],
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
          pages: [],
          twoFactor: true,
        }),
      ).toBe(true)
      expect(onlyEmpty(lost)).toBe(false)
    },
  )

  // SCR-03-D4 (84:35821), 13-5-8 (84:35101).
  it.each([
    [
      [1, 2, 1],
      '설정 파일에서 가져온 감시 1개의 확인이 멈췄습니다. 알림 채널 2개로 알림을 보낼 수 없습니다. 비공개 상태 페이지 1개가 방문자에게 보이지 않습니다.',
      '넣을 때까지 감시 1개는 확인하지 않고, 알림 채널 2개로는 알림을 보내지 않습니다. 비공개 상태 페이지 1개는 방문자에게 보이지 않습니다.',
    ],
    [
      [0, 1, 0],
      '설정 파일에서 가져온 알림 채널 1개로 알림을 보낼 수 없습니다.',
      '넣을 때까지 알림 채널 1개로는 알림을 보내지 않습니다.',
    ],
    [
      [0, 0, 1],
      '설정 파일에서 가져온 비공개 상태 페이지 1개가 방문자에게 보이지 않습니다.',
      '넣을 때까지 비공개 상태 페이지 1개는 방문자에게 보이지 않습니다.',
    ],
  ])('left empty by a 설정 파일: %j', ([m, c, p], line, waiting) => {
    const w = {
      channels: some(c, true),
      mail: false,
      monitors: some(m, true),
      pages: some(p, true),
      twoFactor: false,
    }
    expect([onlyEmpty(w), emptyLine(w), waitingLine(w)]).toEqual([
      true,
      line,
      waiting,
    ])
    expect(emptyTitle(w)).toBe(
      `비밀 값을 다시 넣을 곳이 ${m + c + p}곳 있습니다`,
    )
    expect(emptyOf(w, '가')).toEqual(w)
    expect(emptyOf(w, '나')).toBeNull()
    expect(emptyOf(null, '가')).toBeNull()
    // With one that another key locked it is 03-D3, which counts them all.
    expect(onlyEmpty({ ...w, mail: true })).toBe(false)
    expect(onlyEmpty({ ...w, monitors: some(1) })).toBe(false)
  })
})

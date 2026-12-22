import { describe, expect, it } from 'bun:test'

import {
  commonZone,
  endedRow,
  endWords,
  firstOf,
  leftText,
  longSpan,
  outcome,
  type Planned,
  plannedRow,
  repeatDays,
  repeatText,
  runningRow,
  spanText,
  targetsText,
  type Turn,
  untilText,
} from '../maintenance-text'

const SEOUL = 'Asia/Seoul'
/** 2026-12-22 (화) 14:22 in Seoul. */
const now = new Date('2026-12-22T05:22:00Z')
const at = (day: number, time: string) =>
  new Date(`2026-12-${day}T${time}:00+09:00`).toISOString()

const planned: Planned = {
  customerId: 1,
  endsAt: at(27, '04:00'),
  id: 7,
  pages: ['데브파이브 서비스 상태'],
  startsAt: at(27, '03:00'),
  tags: [],
  targets: ['사내 위키'],
  timezone: SEOUL,
  title: '사내 위키 서버 정기 점검',
}
const weekly = { at: '03:00', days: [7], lengthMinutes: 60, skipped: [] }
const turn: Turn = {
  ...planned,
  endsAt: at(22, '15:00'),
  maintenanceId: 3,
  plannedEnd: at(22, '15:00'),
  startsAt: at(22, '14:00'),
  title: '배포 점검',
}
const customers = [
  { downCount: 0, id: 1, monitorCount: 1, name: '가온', statusPageCount: 0 },
  { downCount: 0, id: 2, monitorCount: 1, name: '나라', statusPageCount: 0 },
]
const sheet = {
  now,
  scope: { current: customers[0], customers },
  zone: 'GMT+9',
}

describe('times', () => {
  it.each([
    [at(27, '03:00'), at(27, '04:00'), '12/27(일) 03:00~04:00'],
    [at(22, '14:00'), at(22, '15:00'), '오늘 14:00~15:00'],
    [at(22, '23:00'), at(23, '01:00'), '오늘 23:00~12/23(수) 01:00'],
    [at(29, '23:00'), at(30, '02:00'), '12/29(화) 23:00~12/30(수) 02:00'],
  ])('%s ~ %s: %s', (from, to, text) => {
    expect(spanText(from, to, SEOUL, now)).toBe(text)
  })

  it('in full, for a public page', () => {
    expect(longSpan(at(27, '03:00'), at(27, '04:00'), SEOUL)).toBe(
      '12월 27일(일) 03:00~04:00',
    )
    expect(longSpan(at(27, '23:00'), at(28, '01:00'), SEOUL)).toBe(
      '12월 27일(일) 23:00~12월 28일(월) 01:00',
    )
  })

  it('until: with the day when it is another', () => {
    expect(untilText(at(22, '15:30'), SEOUL, now)).toBe('15:30')
    expect(untilText(at(23, '00:30'), SEOUL, now)).toBe('12/23(수) 00:30')
  })

  it('the time left counts the minute going on', () => {
    expect([
      leftText(38 * 60_000 - 1),
      leftText(80 * 60_000),
      leftText(-5),
    ]).toEqual(['38분', '1시간 20분', '1분'])
  })
})

describe('요일마다', () => {
  // 하린 12/22: three in a row or more are cut short.
  it.each([
    [[7], '매주 일', '매주 일요일 03:00~04:00'],
    [[1, 3], '매주 월·수', '매주 월·수요일 03:00~04:00'],
    [[1, 2], '매주 월·화', '매주 월·화요일 03:00~04:00'],
    [[1, 2, 3, 4, 5], '매주 월~금', '매주 월~금요일 03:00~04:00'],
    [[7, 1, 2, 3, 4, 5], '매주 월~금·일', '매주 월~금·일요일 03:00~04:00'],
    [[1, 2, 3, 4, 5, 6, 7], '매일', '매일 03:00~04:00'],
  ])('%p', (days, short, long) => {
    expect(repeatDays(days)).toBe(short)
    expect(repeatText({ ...weekly, days })).toBe(long)
  })

  it.each([
    ['23:00', 120, '매주 일요일 23:00~다음 날 01:00'],
    ['23:00', 60, '매주 일요일 23:00~다음 날 00:00'],
    ['03:00', 1440, '매주 일요일 03:00~다음 날 03:00'],
    ['03:05', 90, '매주 일요일 03:05~04:35'],
  ])('%s for %p minutes', (time, lengthMinutes, text) => {
    expect(repeatText({ ...weekly, at: time, lengthMinutes })).toBe(text)
  })
})

describe('names', () => {
  it.each([
    [[], [], '-'],
    [['사내 위키'], [], '사내 위키'],
    [['사내 위키', '메일', '파일'], [], '사내 위키 외 2개'],
    [['가', '나', '다'], ['운영'], '태그 운영 · 3개'],
    [[], ['운영', '배치'], '태그 운영, 배치 · 0개'],
  ])('%p by %p: %s', (targets, tags, text) => {
    expect(targetsText(targets, tags)).toBe(text)
  })

  it('pages are counted as 곳', () => {
    expect([firstOf([], '곳'), firstOf(['가', '나'], '곳')]).toEqual([
      null,
      '가 외 1곳',
    ])
  })
})

describe('the zone of the head', () => {
  it('is that of all of them, or each says its own', () => {
    const other = { ...planned, timezone: 'Europe/London' }
    expect(commonZone([planned, planned])).toBe('GMT+9')
    expect(commonZone([planned, other])).toBeNull()
    expect(commonZone([])).toBeNull()
    expect(plannedRow(other, { ...sheet, zone: null }).when).toBe(
      '12/26(토) 18:00~19:00 (GMT)',
    )
  })
})

describe('예정', () => {
  it('한 번', () => {
    expect(plannedRow(planned, sheet)).toEqual({
      cancel: {
        body: '상태 페이지의 예정 표시도 바로 지웁니다. 취소한 점검은 되돌릴 수 없습니다.',
        id: 7,
        title: '점검을 취소할까요?',
        when: '12/27(일) 03:00~04:00 (GMT+9)',
      },
      edit: '/maintenances/7',
      key: 7,
      kind: '한 번',
      note: undefined,
      owner: undefined,
      pages: '데브파이브 서비스 상태',
      targets: '사내 위키',
      title: '사내 위키 서버 정기 점검',
      when: '12/27(일) 03:00~04:00',
    })
  })

  it('요일마다, in 전체 보기, while a turn of it goes on', () => {
    const row = plannedRow(
      { ...planned, pages: [], repeat: weekly, runningUntil: at(22, '15:00') },
      { ...sheet, scope: { current: null, customers } },
    )
    expect(row).toMatchObject({
      kind: '매주 일',
      note: '다음 12/27(일)',
      owner: '가온',
      pages: null,
      when: '매주 일요일 03:00~04:00',
    })
    expect(row.cancel).toMatchObject({
      title: '반복 점검을 모두 취소할까요?',
      when: '매주 일요일 03:00~04:00 (GMT+9)',
    })
    expect(row.cancel?.body).toEndWith(
      '‘이번만 건너뛰기’를 눌러 주세요. 지금 진행 중인 점검은 15:00까지 이어집니다.',
    )
    expect(
      plannedRow({ ...planned, repeat: weekly }, sheet).cancel?.body,
    ).toEndWith('눌러 주세요.')
  })

  it('a customer added meanwhile has no name yet', () => {
    const scope = { current: null, customers }
    expect(
      plannedRow({ ...planned, customerId: 9 }, { ...sheet, scope }).owner,
    ).toBeUndefined()
  })
})

describe('진행 중', () => {
  it('is changed as a whole, and not cancelled', () => {
    expect(runningRow(turn, sheet)).toMatchObject({
      edit: '/maintenances/3',
      key: 7,
      kind: '한 번',
      when: '오늘 14:00~15:00',
    })
    expect(runningRow(turn, sheet).cancel).toBeUndefined()
    expect(runningRow({ ...turn, repeat: weekly }, sheet).kind).toBe('매주 일')
  })

  // SCR-10-7-3 ~ 10-7-5.
  it('ending it says what stays 점검 중 and when it comes again', () => {
    const nextAt = '2027-01-02T18:00:00Z'
    expect(endWords(turn, now)).toBe(
      '장애 알림이 바로 다시 켜지고, 상태 페이지의 ‘점검 중’ 표시도 사라집니다.',
    )
    expect(endWords({ ...turn, nextAt }, now)).toEndWith(
      '사라집니다. 다음 점검은 1/3(일) 03:00에 그대로 합니다.',
    )
    const still = {
      endsAt: at(22, '16:00'),
      targets: ['사내 위키'],
      title: '서버 이전 점검',
    }
    expect(endWords({ ...turn, still }, now)).toBe(
      '‘서버 이전 점검’이 16:00까지 남아 있어 사내 위키는 계속 점검 중입니다. 장애 알림은 그 점검이 끝나면 켜집니다.',
    )
    expect(
      endWords({ ...turn, still: { ...still, targets: [] } }, now),
    ).toContain('대상은 계속')
  })
})

describe('끝남', () => {
  it.each([
    [at(20, '15:00'), '끝남'],
    // The server looks every 5 seconds: by the minute it is the same.
    [new Date(Date.parse(at(20, '15:00')) + 5000).toISOString(), '끝남'],
    [at(20, '14:32'), '일찍 끝냄'],
    [at(20, '15:30'), '늘려서 끝남'],
  ])('%s: %s', (end, kind) => {
    expect(outcome(end, at(20, '15:00'))).toBe(kind as '끝남')
  })

  it('has the end it was meant to have when that differs', () => {
    const ended = {
      ...turn,
      endedAt: at(20, '14:32'),
      plannedEnd: at(20, '15:00'),
      startsAt: at(20, '14:00'),
    }
    expect(endedRow(ended, sheet)).toMatchObject({
      kind: '일찍 끝냄',
      note: '예정 15:00까지',
      when: '12/20(일) 14:00~14:32',
    })
    expect(
      endedRow({ ...ended, plannedEnd: at(21, '01:00') }, sheet).note,
    ).toBe('예정 12/21(월) 01:00까지')
    expect(
      endedRow({ ...ended, endedAt: null, endsAt: at(20, '15:00') }, sheet),
    ).toMatchObject({ kind: '끝남', note: undefined })
  })
})

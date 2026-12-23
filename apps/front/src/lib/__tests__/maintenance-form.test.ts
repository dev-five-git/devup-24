import { describe, expect, it } from 'bun:test'

import {
  blankDraft,
  type Draft,
  draftBody,
  draftErrors,
  draftOf,
  lengthLabel,
  overlapText,
  pagesOf,
  previewOf,
  targetsOf,
} from '../maintenance-form'

/** 2026-12-22 14:22 in Seoul. */
const now = new Date('2026-12-22T05:22:00Z')
const blank = blankDraft('Asia/Seoul', now)
const right: Draft = { ...blank, monitorIds: [1], title: '배포 점검' }
const targets = [
  { address: 'a.kr', id: 1, name: '사내 위키', tags: ['운영'] },
  { address: 'b.kr', id: 2, name: '메일', tags: ['운영', '외부'] },
  { address: 'c.kr', id: 3, name: '백업', tags: [] },
]
const pages = [
  {
    id: 1,
    isPublished: true,
    services: [
      { monitorId: 2, name: '메일 서비스' },
      { monitorId: 1, name: '위키' },
    ],
    timezone: 'Asia/Seoul',
    title: '서비스 상태',
  },
  {
    id: 2,
    isPublished: true,
    services: [],
    timezone: 'Europe/London',
    title: '빈 페이지',
  },
]

describe('blankDraft', () => {
  it('is an hour from the next full one on', () => {
    expect([blank.starts, blank.ends, blank.noticeDays]).toEqual([
      '2026-12-22T15:00',
      '2026-12-22T16:00',
      7,
    ])
    // Over midnight, and in a zone half an hour off.
    const late = blankDraft('Asia/Kolkata', new Date('2026-12-22T17:40:00Z'))
    expect([late.starts, late.ends]).toEqual([
      '2026-12-23T00:00',
      '2026-12-23T01:00',
    ])
  })
})

describe('draftOf', () => {
  const saved = {
    byTag: false,
    customerId: 1,
    id: 3,
    monitorIds: [1],
    noticeDays: 3,
    pageIds: [1],
    tagNames: [],
    timezone: 'Asia/Seoul',
    title: '배포 점검',
  }

  it('한 번', () => {
    const draft = draftOf(
      { ...saved, ends: '2026-12-27T04:00', starts: '2026-12-27T03:00' },
      now,
    )
    expect(draft).toMatchObject({
      endsSet: true,
      pageIds: [1],
      starts: '2026-12-27T03:00',
      weekly: false,
    })
    expect(draftBody(draft, 1, [1])).toMatchObject({
      description: null,
      ends: '2026-12-27T04:00',
      noticeDays: 3,
      repeat: undefined,
    })
  })

  it('요일마다', () => {
    const repeat = {
      at: '23:00',
      days: [1, 7],
      lengthMinutes: 45,
      skipped: ['2026-12-27'],
      until: '2027-03-01',
    }
    const draft = draftOf({ ...saved, description: '글', repeat }, now)
    expect(draft).toMatchObject({ endsSet: false, untilOn: true, weekly: true })
    expect(draftBody(draft, 1, [])).toMatchObject({
      description: '글',
      ends: null,
      repeat,
      starts: null,
    })
    expect(
      draftBody({ ...draft, untilOn: false }, 1, []).repeat?.until,
    ).toBeNull()
  })
})

describe('draftErrors', () => {
  const day = '2026-12-27T'
  it.each<[string, Partial<Draft>, object, boolean?]>([
    ['nothing', {}, {}],
    ['no title', { title: ' ' }, { title: '제목을 넣어 주세요' }],
    [
      'the end before the start (10-2-2)',
      { ends: `${day}02:00`, starts: `${day}03:00` },
      { ends: '끝은 시작보다 뒤여야 합니다.' },
    ],
    [
      'a time that is over',
      { ends: '2026-12-22T14:22', starts: '2026-12-22T14:00' },
      { ends: '이미 지난 시간입니다.' },
    ],
    [
      'an end that is over, of one going on (10-8)',
      { ends: '2026-12-22T14:10', starts: '2026-12-22T14:00' },
      { ends: '끝은 지금보다 뒤여야 합니다.' },
      true,
    ],
    [
      'no times',
      { ends: '', starts: '' },
      { ends: '끝을 넣어 주세요', starts: '시작을 넣어 주세요' },
    ],
    [
      'no day and no time of day',
      { at: '', weekly: true },
      { at: '시작 시각을 넣어 주세요', days: '요일을 하나 이상 골라 주세요' },
    ],
    [
      'no last day',
      { days: [1], untilOn: true, weekly: true },
      { until: '날짜를 넣어 주세요' },
    ],
    [
      'a last day that is over',
      { days: [1], until: '2026-12-21', untilOn: true, weekly: true },
      { until: '오늘이거나 그 뒤여야 합니다.' },
    ],
    [
      'today as the last day',
      { days: [2], until: '2026-12-22', untilOn: true, weekly: true },
      {},
    ],
    [
      'no target (10-2-6)',
      { monitorIds: [] },
      { targets: '감시 대상을 하나 이상 골라 주세요' },
    ],
    ['no tag', { byTag: true }, { targets: '태그를 하나 이상 골라 주세요' }],
  ])('%s', (_, patch, errors, going = false) => {
    expect(draftErrors({ ...right, ...patch }, now, going)).toEqual(errors)
  })
})

describe('대상 and 알릴 상태 페이지', () => {
  it('one by one, or whatever has one of the tags', () => {
    expect(targetsOf(right, targets).map((t) => t.id)).toEqual([1])
    const byTag = { ...right, byTag: true, tagNames: ['외부', '운영'] }
    expect(targetsOf(byTag, targets).map((t) => t.id)).toEqual([1, 2])
    expect(draftBody(byTag, 1, [])).toMatchObject({
      monitorIds: [],
      tagNames: ['외부', '운영'],
    })
  })

  it('the pages that show one are picked until someone picks', () => {
    expect(pagesOf(right, pages, [targets[0]])).toEqual([1])
    expect(pagesOf(right, pages, [targets[2]])).toEqual([])
    expect(pagesOf({ ...right, pageIds: [2] }, pages, targets)).toEqual([2])
  })
})

describe('previewOf', () => {
  const once = {
    ...right,
    description: ' 글 ',
    ends: '2026-12-27T04:00',
    starts: '2026-12-27T03:00',
  }

  it('has the targets of the page by their names on it, in its order', () => {
    expect(previewOf(once, null, pages[0], targets, false)).toEqual({
      description: '글',
      endsAt: '2026-12-26T19:00:00.000Z',
      goingOn: false,
      startsAt: '2026-12-26T18:00:00.000Z',
      targets: ['메일 서비스', '위키'],
      title: '배포 점검',
    })
  })

  it('요일마다 shows the next turn that is not skipped', () => {
    const turns = ['2026-12-27', '2027-01-03'].map((day) => ({
      day,
      endsAt: `${day}T04:00:00Z`,
      skipped: false,
      startsAt: `${day}T03:00:00Z`,
    }))
    const weekly = { ...once, skipped: ['2026-12-27'], title: '', weekly: true }
    expect(previewOf(weekly, { turns }, pages[0], [], true)).toMatchObject({
      goingOn: false,
      startsAt: '2027-01-03T03:00:00Z',
      targets: [],
      title: '제목',
    })
    expect(previewOf(weekly, null, pages[0], [], false)).toBeNull()
  })

  it('한 번 going on reads 점검 중', () => {
    expect(previewOf(once, null, pages[0], [], true)?.goingOn).toBe(true)
  })

  it.each([
    ['no page', once, undefined],
    ['no start', { ...once, starts: '' }, pages[0]],
    ['the end before the start', { ...once, ends: once.starts }, pages[0]],
  ])('%s: nothing to show', (_, draft, page) => {
    expect(previewOf(draft, null, page, targets, false)).toBeNull()
  })
})

describe('lengthLabel', () => {
  it.each([
    [30, '30분'],
    [90, '1시간 30분'],
    [1440, '24시간'],
  ])('%p: %s', (minutes, text) => {
    expect(lengthLabel(minutes)).toBe(text)
  })
})

describe('overlapText', () => {
  it.each([
    [['사내 위키'], '사내 위키가 두 점검에'],
    [['메일'], '메일이 두 점검에'],
    [['사내 위키', '메일', '백업'], '사내 위키 외 2개가 두 점검에'],
    [[], '같은 대상이 두 점검에'],
  ])('%p', (targets, starts) => {
    const [title, line] = overlapText({
      day: '2027-01-10',
      targets,
      title: '배포',
    })
    expect(title).toBe('1월 10일에 ‘배포’와 겹칩니다')
    expect(line).toStartWith(starts)
  })
})

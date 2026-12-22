import { describe, expect, it } from 'bun:test'

import { days } from '../../components/public-status/__tests__/fixtures'
import type { PageState } from '../page-state'
import {
  editorErrors,
  type EditorGroup,
  type EditorState,
  fromDetail,
  groupKey,
  landing,
  logoError,
  moveGroup,
  moveItem,
  overallOf,
  type PageDetail,
  type PagePreview,
  previewPage,
  sizeLabel,
  stepItem,
  toInput,
} from '../status-page-editor'

const detail: PageDetail = {
  customerId: 1,
  description: null,
  footer: '문의: support@devfive.kr',
  id: 2,
  language: 'ko',
  logo: { name: 'devfive-logo.svg', size: 18_000 },
  logoAlt: '데브파이브 로고',
  logoUrl: '/api/public/files/1',
  monitors: [
    { displayName: null, groupName: '웹 서비스', monitorId: 4 },
    { displayName: 'Braillify Studio', groupName: '웹 서비스', monitorId: 27 },
    { displayName: null, groupName: null, monitorId: 1 },
    { displayName: null, groupName: '웹 서비스', monitorId: 6 },
  ],
  slug: 'devfive',
  timezone: null,
  title: '데브파이브 서비스 상태',
}
const names = new Map([
  [4, '데브파이브 홈페이지'],
  [27, '데브파이브 블로그'],
  [1, 'Golden5 API'],
  [6, '메일 서버 (587)'],
])
const state = (): EditorState => fromDetail(detail, names, 'Asia/Seoul')
const shape = (groups: EditorGroup[]) =>
  groups.map((g) => `${g.name}:${g.items.map((i) => i.monitorId).join(',')}`)

describe('editor state', () => {
  it('reads the saved page; runs of one 묶음 become one group', () => {
    const s = state()
    expect(shape(s.groups)).toEqual(['웹 서비스:4,27', ':1', '웹 서비스:6'])
    expect(s.groups[0].items[0]).toEqual({
      displayName: '데브파이브 홈페이지',
      monitorId: 4,
      monitorName: '데브파이브 홈페이지',
    })
    expect(s.groups[0].items[1].displayName).toBe('Braillify Studio')
    expect(s.timezone).toBe('Asia/Seoul')
    expect(s.logo).toEqual({
      name: 'devfive-logo.svg',
      size: 18_000,
      url: '/api/public/files/1',
    })
    expect(new Set(s.groups.map((g) => g.key)).size).toBe(3)
    const bare = fromDetail(
      {
        ...detail,
        footer: null,
        logo: null,
        logoAlt: null,
        logoUrl: null,
        monitors: [{ displayName: null, groupName: null, monitorId: 9 }],
        timezone: 'UTC',
      },
      names,
      'Asia/Seoul',
    )
    expect(bare.logo).toBeNull()
    expect(bare.footer).toBe('')
    expect(bare.timezone).toBe('UTC')
    expect(bare.groups[0].items[0]).toEqual({
      displayName: '',
      monitorId: 9,
      monitorName: '',
    })
    expect(groupKey()).not.toBe(groupKey())
  })

  it('sends the page flattened in the shown order', () => {
    const s = state()
    s.groups[0].items[0].displayName = '  홈페이지  '
    s.groups[2].items[0].displayName = ''
    s.description = '  '
    expect(toInput(s, 1)).toEqual({
      customerId: 1,
      description: null,
      footer: '문의: support@devfive.kr',
      language: 'ko',
      logoAlt: '데브파이브 로고',
      logoUrl: '/api/public/files/1',
      monitors: [
        { displayName: '홈페이지', groupName: '웹 서비스', monitorId: 4 },
        {
          displayName: 'Braillify Studio',
          groupName: '웹 서비스',
          monitorId: 27,
        },
        // Its own name is no 표시 이름.
        { displayName: null, groupName: null, monitorId: 1 },
        { displayName: null, groupName: '웹 서비스', monitorId: 6 },
      ],
      slug: 'devfive',
      timezone: 'Asia/Seoul',
      title: '데브파이브 서비스 상태',
    })
    expect(toInput({ ...s, logo: null }, 1).logoAlt).toBeNull()
    expect(toInput({ ...s, logo: null }, 1).logoUrl).toBeNull()
  })

  it('checks what 저장 needs', () => {
    expect(editorErrors(state())).toEqual({})
    expect(
      editorErrors({
        ...state(),
        footer: '가'.repeat(501),
        logoAlt: ' ',
        slug: 'A',
        title: ' ',
      }),
    ).toEqual({
      footer: '아래쪽 글은 500자까지 쓸 수 있습니다',
      logoAlt: '로고를 올렸으면 대체 글을 넣어 주세요',
      slug: '영문 소문자·숫자·하이픈 3~40자로 써 주세요',
      title: '제목을 넣어 주세요',
    })
    expect(editorErrors({ ...state(), title: '가'.repeat(101) }).title).toBe(
      '제목은 100자까지 쓸 수 있습니다',
    )
    expect(editorErrors({ ...state(), logo: null, logoAlt: '' })).toEqual({})
  })
})

describe('preview', () => {
  const preview: PagePreview = {
    activeNotices: [],
    // Their targets are monitor ids, 99 one that is not on the page.
    maintenances: [
      {
        endsAt: '2026-12-26T19:00:00Z',
        goingOn: false,
        startsAt: '2026-12-26T18:00:00Z',
        targets: ['1', '4', '99'],
        title: '정기 점검',
      },
    ],
    offsetMinutes: 540,
    pastMaintenances: [
      {
        endedAt: '2026-12-20T05:32:00Z',
        plannedEnd: '2026-12-20T06:00:00Z',
        startsAt: '2026-12-20T05:00:00Z',
        targets: ['99'],
        title: '배포 점검',
      },
    ],
    pastNotices: [],
    poweredBy: true,
    services: [
      {
        days: days(),
        monitorId: 4,
        name: '데브파이브 홈페이지',
        state: 'operational',
        uptime90d: 100,
      },
      {
        days: days(),
        monitorId: 27,
        name: '데브파이브 블로그',
        state: 'outage',
        uptime90d: 99,
      },
      {
        days: days(),
        monitorId: 1,
        name: 'Golden5 API',
        state: 'operational',
        uptime90d: 100,
      },
    ],
    updatedAt: '2026-12-21T05:25:00Z',
  }

  it('draws the unsaved names and order on the services’ data', () => {
    const s = state()
    s.groups[0].items[0].displayName = ''
    const page = previewPage({ ...s, description: ' ', footer: '' }, preview)
    expect(page.monitors.map((m) => [m.name, m.groupName, m.state])).toEqual([
      ['데브파이브 홈페이지', '웹 서비스', 'operational'],
      ['Braillify Studio', '웹 서비스', 'outage'],
      ['Golden5 API', null, 'operational'],
    ])
    expect(page.overall).toBe('degraded')
    expect(page.description).toBeNull()
    expect(page.footer).toBeNull()
    expect(page.logoUrl).toBe('/api/public/files/1')
    expect(previewPage({ ...s, logo: null }, preview).logoAlt).toBeNull()
    // 대상 by the names here and in this order, whatever is not on the page left out.
    expect(page.maintenances.map((m) => m.targets)).toEqual([
      ['데브파이브 홈페이지', 'Golden5 API'],
    ])
    expect(page.pastMaintenances.map((m) => m.targets)).toEqual([[]])
  })

  // The same cases as public.rs overall_state_summarises_monitors.
  it.each<[PageState[], PageState]>([
    [[], 'operational'],
    [['outage', 'outage'], 'outage'],
    [['outage', 'operational'], 'degraded'],
    [['operational', 'maintenance'], 'maintenance'],
    [['operational', 'unwatched'], 'operational'],
    [['outage', 'unwatched'], 'outage'],
    [['operational', 'outage', 'unwatched'], 'degraded'],
    [['unwatched', 'unwatched'], 'unwatched'],
  ])('says the state of %j as the API does: %s', (states, whole) => {
    expect(overallOf(states)).toBe(whole)
  })
})

describe('moving', () => {
  const groups = () => state().groups

  it('moves a service within and across 묶음', () => {
    expect(
      shape(moveItem(groups(), { group: 0, index: 0 }, { group: 0, index: 2 })),
    ).toEqual(['웹 서비스:27,4', ':1', '웹 서비스:6'])
    expect(
      shape(moveItem(groups(), { group: 0, index: 1 }, { group: 2, index: 0 })),
    ).toEqual(['웹 서비스:4', ':1', '웹 서비스:27,6'])
    expect(landing({ group: 0, index: 0 }, { group: 0, index: 2 })).toEqual({
      group: 0,
      index: 1,
    })
    expect(landing({ group: 0, index: 1 }, { group: 2, index: 0 })).toEqual({
      group: 2,
      index: 0,
    })
  })

  it('steps a lifted service with ↑↓ across the edges', () => {
    const g = groups()
    expect(stepItem(g, { group: 0, index: 0 }, -1)).toBeNull()
    expect(stepItem(g, { group: 0, index: 1 }, -1)).toEqual({
      group: 0,
      index: 0,
    })
    expect(stepItem(g, { group: 1, index: 0 }, -1)).toEqual({
      group: 0,
      index: 2,
    })
    expect(stepItem(g, { group: 0, index: 0 }, 1)).toEqual({
      group: 0,
      index: 2,
    })
    expect(stepItem(g, { group: 0, index: 1 }, 1)).toEqual({
      group: 1,
      index: 0,
    })
    expect(stepItem(g, { group: 2, index: 0 }, 1)).toBeNull()
  })

  it('moves a 묶음', () => {
    expect(shape(moveGroup(groups(), 0, 3))).toEqual([
      ':1',
      '웹 서비스:6',
      '웹 서비스:4,27',
    ])
    expect(shape(moveGroup(groups(), 2, 0))).toEqual([
      '웹 서비스:6',
      '웹 서비스:4,27',
      ':1',
    ])
  })
})

describe('logo file', () => {
  it('words sizes and refusals like the API', () => {
    expect(sizeLabel(18 * 1024)).toBe('18KB')
    expect(sizeLabel(100)).toBe('1KB')
    expect(sizeLabel(2.4 * 1024 * 1024)).toBe('2.4MB')
    expect(sizeLabel(1024 * 1024)).toBe('1.0MB')
    expect(logoError({ size: 10, type: 'image/png' })).toBeNull()
    expect(logoError({ size: 10, type: 'image/svg+xml' })).toBeNull()
    expect(logoError({ size: 10, type: 'image/jpeg' })).toBe(
      'PNG나 SVG 파일만 올릴 수 있습니다',
    )
    expect(logoError({ size: 2.4 * 1024 * 1024, type: 'image/png' })).toBe(
      '1MB가 넘는 파일은 올릴 수 없습니다 (2.4MB). 크기를 줄여 다시 올려 주세요.',
    )
  })
})

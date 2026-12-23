import type { PublicDay, PublicPage, PublicService } from '@/lib/public-status'

/** 90 days ending 2026-12-21 (KST), all at 100% unless changed. */
export function days(
  change: Record<number, Partial<PublicDay>> = {},
): PublicDay[] {
  const start = Date.UTC(2026, 8, 23)
  return Array.from({ length: 90 }, (_, i) => ({
    date: new Date(start + i * 86_400_000).toISOString().slice(0, 10),
    incidentSeconds: 0,
    incidents: [],
    maintenance: false,
    uptime: 100,
    ...change[i],
  }))
}

export function service(over: Partial<PublicService> = {}): PublicService {
  return {
    days: days(),
    groupName: '웹 서비스',
    name: '데브파이브 홈페이지',
    state: 'operational',
    uptime90d: 100,
    ...over,
  }
}

/** The 4:2825 page: one outage going on, three groups, four past notices. */
export function page(over: Partial<PublicPage> = {}): PublicPage {
  return {
    activeNotices: [
      {
        affected: ['Golden5 API'],
        createdAt: '2026-12-21T05:05:00Z',
        id: 1,
        resolvedAt: null,
        state: 'monitoring',
        title: 'Golden5 API 응답 오류',
        updates: [
          {
            body: '원인을 찾았습니다. Golden5 서버 인증서 갱신 문제로, 갱신 작업 중입니다.',
            createdAt: '2026-12-21T05:20:00Z',
            id: 3,
            state: 'monitoring',
          },
          {
            body: '외부 연동 서버 쪽 문제로 보입니다.',
            createdAt: '2026-12-21T05:12:00Z',
            id: 2,
            state: 'identified',
          },
          {
            body: 'Golden5 연동이 일시적으로 응답하지 않고 있습니다.',
            createdAt: '2026-12-21T05:05:00Z',
            id: 1,
            state: 'investigating',
          },
        ],
      },
    ],
    description: null,
    footer: '문의: support@devfive.kr',
    isPrivate: false,
    language: 'ko',
    logoAlt: '데브파이브 로고',
    logoUrl: '/api/public/files/1',
    maintenances: [],
    monitors: [
      service(),
      service({
        days: days({
          50: {
            incidentSeconds: 120,
            incidents: [
              {
                resolvedAt: '2026-11-12T05:12:00Z',
                startedAt: '2026-11-12T05:10:00Z',
              },
            ],
            uptime: 99.86,
          },
          60: { uptime: null },
        }),
        name: 'Braillify Studio',
        uptime90d: 99.98,
      }),
      service({
        days: days({
          89: {
            incidentSeconds: 600,
            incidents: [
              { resolvedAt: null, startedAt: '2026-12-21T05:00:00Z' },
            ],
            uptime: 98.61,
          },
        }),
        groupName: '외부 연동',
        name: 'Golden5 API',
        state: 'outage',
        uptime90d: 98.61,
      }),
      service({
        days: days({ 88: { maintenance: true } }),
        groupName: null,
        name: '사내 위키',
        state: 'maintenance',
        uptime90d: null,
      }),
    ],
    offsetMinutes: 540,
    overall: 'degraded',
    pastMaintenances: [],
    pastNotices: [
      ['고객 문의 접수 지연', '2026-12-06T01:03:00Z', '2026-12-06T01:12:00Z'],
      ['홈페이지 접속 지연', '2026-12-02T02:20:00Z', '2026-12-02T02:30:00Z'],
      ['예약 페이지 점검 연장', '2026-11-27T18:00:00Z', '2026-11-27T18:40:00Z'],
      ['Golden5 API 응답 지연', '2026-11-20T04:00:00Z', '2026-11-20T05:35:00Z'],
    ].map(([title, createdAt, resolvedAt], i) => ({
      affected: [],
      createdAt,
      id: 10 + i,
      resolvedAt,
      state: 'resolved' as const,
      title,
      updates: [
        {
          body: '정상으로 돌아왔습니다.',
          createdAt: resolvedAt,
          id: 20 + i,
          state: 'resolved' as const,
        },
        {
          body: '확인하고 있습니다.',
          createdAt,
          id: 30 + i,
          state: 'investigating' as const,
        },
      ],
    })),
    poweredBy: true,
    timezone: 'Asia/Seoul',
    title: '데브파이브 서비스 상태',
    updatedAt: '2026-12-21T05:25:00Z',
    ...over,
  }
}

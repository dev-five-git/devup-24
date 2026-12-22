import type { MonitorRow } from '../MonitorTable'
import type { EventRow } from '../RecentEvents'

const at = (minutesAgo: number) =>
  new Date(Date.UTC(2026, 11, 21, 5, 10) - minutesAgo * 60_000).toISOString()

/** 30 checks with failures at the end, like Golden5 API in SCR-03. */
export const failing = Array.from({ length: 30 }, (_, i) => ({
  checkedAt: at(30 - i),
  ok: i < 27,
}))

export const monitors: MonitorRow[] = [
  {
    customerId: 1,
    id: 1,
    kind: 'json',
    lastLatencyMs: null,
    name: 'Golden5 API',
    recent: failing,
    status: 'down',
    tags: ['외부 API'],
    target: 'https://api.golden5.kr/health',
    uptime24h: 97.5,
  },
  {
    customerId: 1,
    id: 2,
    kind: 'http',
    lastLatencyMs: 182,
    name: 'Braillify Studio',
    recent: failing.map((c) => ({ ...c, ok: true })),
    status: 'up',
    tags: ['운영', '웹'],
    target: 'https://studio.braillify.kr',
    uptime24h: 100,
  },
  {
    customerId: 1,
    id: 3,
    kind: 'heartbeat',
    lastLatencyMs: null,
    name: '야간 정산 배치',
    recent: [],
    status: 'pending',
    tags: ['배치'],
    target: null,
    uptime24h: null,
  },
  {
    customerId: 1,
    id: 4,
    kind: 'ping',
    lastLatencyMs: 12,
    name: '사내 NAS',
    recent: failing.slice(0, 5).map((c) => ({ ...c, ok: true })),
    status: 'paused',
    tags: [],
    target: '10.0.0.12',
    uptime24h: 99.9,
  },
]

export const events: EventRow[] = [
  {
    id: 11,
    kind: 'down',
    message: '응답 없음 (30초 안에 응답하지 않음)',
    monitorId: 1,
    monitorName: 'Golden5 API',
    occurredAt: at(8),
  },
  {
    id: 12,
    kind: 'certExpiring',
    message: null,
    monitorId: 2,
    monitorName: 'Braillify Studio',
    occurredAt: '2026-11-05T09:30:00Z',
  },
  {
    id: 13,
    kind: 'up',
    message: '정상으로 돌아왔습니다',
    monitorId: 3,
    monitorName: '사내 NAS',
    occurredAt: at(240),
  },
]

/** Rows whose second line differs by kind (port, DNS, batch job with a signal). */
export const moreKinds: MonitorRow[] = [
  {
    dnsRecordType: null,
    customerId: 1,
    id: 5,
    kind: 'port',
    lastLatencyMs: 21,
    name: '메일 서버 (587)',
    port: 587,
    recent: [],
    status: 'up',
    tags: [],
    target: 'mail.devfive.kr',
    uptime24h: 100,
  },
  {
    dnsRecordType: 'a',
    customerId: 1,
    id: 6,
    kind: 'dns',
    lastLatencyMs: 0,
    name: 'devfive.kr DNS',
    recent: [],
    status: 'up',
    tags: [],
    target: 'devfive.kr',
    uptime24h: 100,
  },
  {
    customerId: 1,
    id: 7,
    kind: 'heartbeat',
    lastLatencyMs: null,
    lastSignalAt: '2026-12-20T18:12:00Z',
    name: '야간 백업',
    recent: [],
    status: 'up',
    tags: ['배치'],
    target: null,
    uptime24h: 100,
  },
]

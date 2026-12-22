import { eventTime } from '@/lib/timezone'

import type { MonitorKind } from './labels'

export type DnsRecordType = 'a' | 'aaaa' | 'cname' | 'mx' | 'ns' | 'txt'

export interface RowSource {
  kind: MonitorKind
  target: string | null
  port?: number | null
  dnsRecordType?: DnsRecordType | null
  lastSignalAt?: string | null
}

/** Second line under the name (SCR-03): address, "host : port", "name · A 레코드" or the last batch signal. */
export function subtitle(m: RowSource, timezone: string, now: Date): string {
  switch (m.kind) {
    case 'heartbeat':
      return m.lastSignalAt
        ? `마지막 신호 ${eventTime(m.lastSignalAt, timezone, now)}`
        : '아직 신호 없음'
    case 'port':
      return m.port ? `${m.target ?? ''} : ${m.port}` : (m.target ?? '')
    case 'dns':
      return `${m.target ?? ''} · ${(m.dnsRecordType ?? 'a').toUpperCase()} 레코드`
    default:
      return m.target ?? ''
  }
}

/** The address after a customer's name: no https://, and none for a batch job (명세 30:18821). */
export function shortAddress(m: RowSource, timezone: string, now: Date) {
  return m.kind === 'heartbeat'
    ? undefined
    : subtitle(m, timezone, now).replace(/^https:\/\//, '')
}

/** "182ms"; under a millisecond reads "1ms 미만" so 0 is not mistaken for no answer. */
export function latencyLabel(ms: number | null): string {
  if (ms === null) return '-'
  return ms < 1 ? '1ms 미만' : `${ms}ms`
}

/**
 * 지금 응답 시간 of a monitor: none while it is paused or its checks are stopped, since nothing checks it and the last value
 * would read as current (검수 01:24, 명세 11:11592). Table, mobile card and 감시 상세 all use it.
 */
export function currentLatency(m: {
  status: string
  lastLatencyMs?: number | null
}): number | null {
  return m.status === 'paused' || m.status === 'unchecked'
    ? null
    : (m.lastLatencyMs ?? null)
}

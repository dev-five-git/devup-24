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

/** "182ms"; under a millisecond reads "1ms 미만" so 0 is not mistaken for no answer. */
export function latencyLabel(ms: number | null): string {
  if (ms === null) return '-'
  return ms < 1 ? '1ms 미만' : `${ms}ms`
}

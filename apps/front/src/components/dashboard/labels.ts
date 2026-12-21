import type { IconName } from '@/components/common/Icon'
import type { MonitorStatus } from '@/components/common/StatusBadge'

export type MonitorKind =
  'http' | 'json' | 'ping' | 'port' | 'dns' | 'heartbeat'
export type EventKind =
  'down' | 'up' | 'paused' | 'resumed' | 'certExpiring' | 'heartbeat'

/** Kind column of the monitor list (SCR-03). */
export const KIND_LABEL: Record<MonitorKind, string> = {
  dns: 'DNS',
  heartbeat: '배치 작업',
  http: '웹',
  json: 'JSON 값',
  ping: 'Ping',
  port: '포트',
}

/** Event column of 최근 이벤트 (SCR-03). */
export const EVENT: Record<
  EventKind,
  { label: string; icon: IconName; color: string }
> = {
  certExpiring: {
    color: '$statusPendingFg',
    icon: 'warning-fill',
    label: '인증서 만료 경고',
  },
  down: { color: '$statusDownFg', icon: 'x-circle-fill', label: '장애 시작' },
  heartbeat: { color: '$statusUpFg', icon: 'heartbeat', label: '신호 받음' },
  paused: {
    color: '$statusPausedFg',
    icon: 'pause-circle-fill',
    label: '일시 정지',
  },
  resumed: { color: '$statusUpFg', icon: 'play', label: '다시 시작' },
  up: { color: '$statusUpFg', icon: 'check-circle-fill', label: '회복' },
}

/** Status filter of the toolbar; maintenance is hidden in phase 1. */
export const STATUS_FILTERS: { value: MonitorStatus; label: string }[] = [
  { label: '정상', value: 'up' },
  { label: '장애', value: 'down' },
  { label: '확인 중', value: 'pending' },
  { label: '일시 정지', value: 'paused' },
]

/** "99.90%", "100%", "-". */
export function uptimeLabel(uptime: number | null): string {
  if (uptime === null) return '-'
  return uptime >= 100 ? '100%' : `${uptime.toFixed(2)}%`
}

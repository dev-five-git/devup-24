import { serverApi } from '@/lib/api'
import { offsetMinutes, zonedParts } from '@/lib/timezone'

/** 기간 (SCR-06 11:13639): 오늘 counts from local midnight, the rest by days. Default 최근 7일. */
export const INCIDENT_PERIODS = [
  { days: 0, label: '오늘', value: 'today' },
  { days: 7, label: '최근 7일', value: '7d' },
  { days: 30, label: '최근 30일', value: '30d' },
  { days: 90, label: '최근 90일', value: '90d' },
] as const

export const INCIDENT_STATES = [
  { label: '진행 중', value: 'open' },
  { label: '끝남', value: 'resolved' },
] as const

export interface IncidentFilter {
  period?: string
  monitor?: string
  state?: string
}

/** Midnight of today in `timeZone`, as an instant. */
export function localMidnight(timeZone: string, now: Date): Date {
  const p = zonedParts(timeZone, now)
  const wall = Date.UTC(p.year, p.month - 1, p.day)
  return new Date(wall - offsetMinutes(timeZone, now) * 60_000)
}

/** Everything SCR-06 장애 이력 needs. */
export async function loadIncidents(filter: IncidentFilter) {
  const api = await serverApi()
  const [me, settings, monitors] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/monitors', { query: {} }),
  ])
  const timezone = settings.data?.timezone ?? 'Asia/Seoul'
  const now = new Date()
  const period =
    INCIDENT_PERIODS.find((p) => p.value === filter.period) ??
    INCIDENT_PERIODS[1]
  const monitorId = Number(filter.monitor) || undefined
  const state = INCIDENT_STATES.find((s) => s.value === filter.state)?.value
  // Only the conditions that are set: the client would send a missing one as "undefined".
  const incidents = await api.get('/api/incidents', {
    query: {
      ...(monitorId ? { monitorId } : {}),
      ...(state ? { state } : {}),
      ...(period.days === 0
        ? { since: localMidnight(timezone, now).toISOString() }
        : { days: period.days }),
    },
  })
  return {
    filter: {
      monitor: monitorId ? String(monitorId) : '',
      period: period.value,
      state: state ?? '',
    },
    incidents: incidents.data ?? [],
    // The dashboard's order, not a locale sort that differs between ICU versions.
    monitors: (monitors.data ?? []).map((m) => ({ id: m.id, name: m.name })),
    now,
    timezone,
    username: me.data?.username ?? '',
  }
}

import { serverApi } from '@/lib/api'
import { ofCustomer, ownersOf } from '@/lib/customer'
import { loadScope } from '@/lib/customer-data'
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
  /** [더 보기] pressed n-1 times: shows 50 × n rows. */
  more?: string
}

/** Rows per [더 보기] (명세 11:14783). */
export const INCIDENT_PAGE = 50

/** The address of the list with these conditions; empty ones are left out. */
export function incidentsHref(filter: IncidentFilter): string {
  const query = new URLSearchParams(
    Object.entries(filter).filter((e): e is [string, string] => Boolean(e[1])),
  ).toString()
  return query ? `/incidents?${query}` : '/incidents'
}

/** Midnight of today in `timeZone`, as an instant. */
export function localMidnight(timeZone: string, now: Date): Date {
  const p = zonedParts(timeZone, now)
  const wall = Date.UTC(p.year, p.month - 1, p.day)
  return new Date(wall - offsetMinutes(timeZone, now) * 60_000)
}

/** Everything SCR-06 장애 이력 needs. */
export async function loadIncidents(filter: IncidentFilter) {
  const [api, scope] = await Promise.all([serverApi(), loadScope()])
  const [me, settings, monitors] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/monitors', { query: ofCustomer(scope.current) }),
  ])
  const timezone =
    scope.current?.timezone ?? settings.data?.timezone ?? 'Asia/Seoul'
  const now = new Date()
  const period =
    INCIDENT_PERIODS.find((p) => p.value === filter.period) ??
    INCIDENT_PERIODS[1]
  const monitorId = Number(filter.monitor) || undefined
  const state = INCIDENT_STATES.find((s) => s.value === filter.state)?.value
  // Only the conditions that are set: the client would send a missing one as "undefined".
  const incidents = await api.get('/api/incidents', {
    query: {
      ...ofCustomer(scope.current),
      ...(monitorId ? { monitorId } : {}),
      ...(state ? { state } : {}),
      ...(period.days === 0
        ? { since: localMidnight(timezone, now).toISOString() }
        : { days: period.days }),
    },
  })
  const pages = Math.max(1, Math.floor(Number(filter.more)) || 1)
  return {
    filter: {
      monitor: monitorId ? String(monitorId) : '',
      period: period.value,
      state: state ?? '',
    },
    /** null: the list could not be loaded. */
    incidents: incidents.data ?? null,
    pages,
    // The dashboard's order, not a locale sort that differs between ICU versions.
    monitors: (monitors.data ?? []).map((m) => ({ id: m.id, name: m.name })),
    now,
    owners: ownersOf(scope, monitors.data ?? []),
    timezone,
    username: me.data?.username ?? '',
  }
}

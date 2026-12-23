import { cache } from 'react'

import {
  type Period,
  periodOf,
  PERIODS,
} from '@/components/pages/monitors/[id]/periods'
import { serverApi } from '@/lib/api'
import { whoseDetail, zoneOf } from '@/lib/customer'
import { loadScope } from '@/lib/customer-data'
import { shownStatus } from '@/lib/lost'
import { offsetMinutes } from '@/lib/timezone'

/** Rows Mobile 360 shows before 더 보기, and how many each press adds (04-M 11:11364). */
export const MOBILE_ROWS = 4
export const MOBILE_MORE = 10
/** The most it lists: the API gives a hundred checks at a time. */
export const MOBILE_MAX = 100
/** Presses that take the list there; an address asking for more gets as much. */
const MOST_PRESSES = Math.ceil((MOBILE_MAX - MOBILE_ROWS) / MOBILE_MORE)

export interface MonitorQuery {
  period?: string
  page?: string
  failed?: string
  /** Set by 감시 등록 after saving: SCR-04-4's toast. */
  created?: string
  /** Set by 감시 대상 수정 (05-7) after saving. */
  saved?: string
  /** Mobile 360 확인 기록 더 보기 pressed N times: 10 more rows each (04-M). */
  more?: string
}

/** The monitor itself, asked once a request: the tab's title and the page both need it. */
export const getMonitor = cache(async (id: number) =>
  (await serverApi()).get('/api/monitors/{id}', { params: { id } }),
)

/** Everything SCR-04 감시 상세 needs; null when the monitor does not exist. */
export async function loadMonitor(id: number, query: MonitorQuery) {
  const api = await serverApi()
  const period = periodOf(query.period)
  const page = Math.max(1, Number(query.page) || 1)
  const failedOnly = query.failed === '1'
  const more = Math.min(
    MOST_PRESSES,
    Math.max(0, Math.floor(Number(query.more) || 0)),
  )
  const [me, detail, settings, scope] = await Promise.all([
    api.get('/api/auth/me'),
    getMonitor(id),
    api.get('/api/settings'),
    loadScope(),
  ])
  if (!detail.data) return null
  const timezone = zoneOf(
    scope.customers,
    detail.data.customerId,
    settings.data?.timezone ?? 'Asia/Seoul',
  )
  const now = new Date()
  const [history, mobile, incidents, impact, response] = await Promise.all([
    api.get('/api/monitors/{id}/history', {
      params: { id },
      query: { failedOnly, page },
    }),
    // Mobile 360 lists the latest checks, 4 and 10 more a press; the PC table pages on its own.
    api.get('/api/monitors/{id}/history', {
      params: { id },
      query: {
        page: 1,
        pageSize: Math.min(MOBILE_MAX, MOBILE_ROWS + MOBILE_MORE * more),
      },
    }),
    api.get('/api/incidents', { query: { days: 90, monitorId: id } }),
    api.get('/api/monitors/{id}/impact', { params: { id } }),
    // A batch job has no 응답 시간 graph (04-3).
    detail.data.kind === 'heartbeat'
      ? { daily: null, raw: [] }
      : loadResponse(id, period, timezone, now),
  ])
  return {
    ...response,
    created: query.created === '1',
    saved: query.saved === '1',
    more,
    mobileHistory: mobile.data ?? {
      items: [],
      page: 1,
      pageSize: MOBILE_ROWS,
      total: 0,
    },
    detail: { ...detail.data, status: shownStatus(detail.data) },
    /** The customer's name where the sidebar does not already say it. */
    whose: whoseDetail(scope, detail.data.customerId),
    /** 외부 접속 주소: the 신호 주소 is made from it, else from the address opened (FR-077). */
    externalUrl: settings.data?.externalUrl ?? null,
    failedOnly,
    history: history.data ?? { items: [], page, pageSize: 10, total: 0 },
    impact: impact.data ?? {
      checks: 0,
      incidents: 0,
      statusPageId: null,
      statusPages: 0,
    },
    incidents: (incidents.data ?? []).slice(0, 5),
    now,
    period,
    timezone,
    username: me.data?.username ?? '',
  }
}

/** The 응답 시간 graph's data: the checks of 24 hours, or one entry a day for 7일 and longer. */
export async function loadResponse(
  id: number,
  period: Period,
  timezone: string,
  now: Date,
) {
  const api = await serverApi()
  if (period === '24h') {
    const raw = await api.get('/api/monitors/{id}/checks', {
      params: { id },
      query: { hours: 24 },
    })
    return {
      daily: null,
      raw: (raw.data?.points ?? []).map((p) => ({
        at: p.at,
        latencyMs: p.latencyMs ?? null,
        okRatio: p.okRatio,
        summary: p.summary ?? null,
      })),
    }
  }
  const days = PERIODS.find((p) => p.value === period)?.days ?? 7
  const daily = await api.get('/api/monitors/{id}/daily', {
    params: { id },
    query: { days, offsetMinutes: offsetMinutes(timezone, now) },
  })
  return { daily: daily.data ?? null, raw: [] }
}

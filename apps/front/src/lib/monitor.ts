import { type Period, periodOf, PERIODS } from '@/components/monitor/periods'
import { serverApi } from '@/lib/api'
import { offsetMinutes } from '@/lib/timezone'

export interface MonitorQuery {
  period?: string
  page?: string
  failed?: string
  /** Set by 감시 등록 after saving: SCR-04-4's toast. */
  created?: string
  /** Set by 감시 대상 수정 (05-7) after saving. */
  saved?: string
  /** Mobile 360 확인 기록 더 보기: the whole page of checks. */
  more?: string
}

/** Everything SCR-04 감시 상세 needs; null when the monitor does not exist. */
export async function loadMonitor(id: number, query: MonitorQuery) {
  const api = await serverApi()
  const period = periodOf(query.period)
  const page = Math.max(1, Number(query.page) || 1)
  const failedOnly = query.failed === '1'
  const [me, detail, settings] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/monitors/{id}', { params: { id } }),
    api.get('/api/settings'),
  ])
  if (!detail.data) return null
  const timezone = settings.data?.timezone ?? 'Asia/Seoul'
  const now = new Date()
  const [history, incidents, impact, response] = await Promise.all([
    api.get('/api/monitors/{id}/history', {
      params: { id },
      query: { failedOnly, page },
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
    more: query.more === '1',
    detail: detail.data,
    failedOnly,
    history: history.data ?? { items: [], page, pageSize: 10, total: 0 },
    impact: impact.data ?? { checks: 0, incidents: 0, statusPages: 0 },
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

import { serverApi } from '@/lib/api'
import { ofCustomer, ownersOf } from '@/lib/customer'
import { loadScope } from '@/lib/customer-data'
import { shownStatus } from '@/lib/lost'

/** Everything SCR-03 needs for one request, plus the time the request was served. */
export async function loadDashboard() {
  const [api, scope] = await Promise.all([serverApi(), loadScope()])
  const query = ofCustomer(scope.current)
  const [me, counts, monitors, events, settings, warnings, update] =
    await Promise.all([
      api.get('/api/auth/me'),
      api.get('/api/monitors/counts', { query }),
      api.get('/api/monitors', { query }),
      api.get('/api/events', { query: { ...query, limit: 10 } }),
      api.get('/api/settings'),
      api.get('/api/system/warnings'),
      api.get('/api/system/update'),
    ])
  return {
    /** 외부 접속 주소 is empty and its notice was not closed (SCR-03-D2). */
    addressNotice: settings.data?.externalUrlNotice ?? false,
    /** The id of the chosen customer. null: 전체 보기. */
    chosen: scope.current?.id ?? null,
    counts: counts.data
      ? { ...counts.data, unchecked: counts.data.stopped }
      : {
          down: 0,
          maintenance: 0,
          paused: 0,
          pending: 0,
          total: 0,
          unchecked: 0,
          up: 0,
        },
    /** 전체 보기: every row says whose it is, and a new one asks (03-6). null: one customer. */
    customers: scope.current ? null : scope.customers,
    events: events.data ?? [],
    monitors: (monitors.data ?? []).map((m) => ({
      ...m,
      status: shownStatus(m),
    })),
    owners: ownersOf(scope, monitors.data ?? []),
    servedAt: new Date(),
    timezone:
      scope.current?.timezone ?? settings.data?.timezone ?? 'Asia/Seoul',
    username: me.data?.username ?? '',
    update: update.data ?? { current: '', latest: null, show: false },
    warnings: warnings.data ?? {
      cleanup: null,
      delivery: null,
      keys: null,
      probe: null,
      secrets: null,
    },
  }
}

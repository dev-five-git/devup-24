import { serverApi } from '@/lib/api'

/** Everything SCR-03 needs for one request, plus the time the request was served. */
export async function loadDashboard() {
  const api = await serverApi()
  const [me, counts, monitors, events, settings, warnings, update] =
    await Promise.all([
      api.get('/api/auth/me'),
      api.get('/api/monitors/counts', { query: {} }),
      api.get('/api/monitors', { query: {} }),
      api.get('/api/events', { query: { limit: 10 } }),
      api.get('/api/settings'),
      api.get('/api/system/warnings'),
      api.get('/api/system/update'),
    ])
  return {
    counts: counts.data ?? { down: 0, paused: 0, pending: 0, total: 0, up: 0 },
    events: events.data ?? [],
    monitors: monitors.data ?? [],
    servedAt: new Date(),
    timezone: settings.data?.timezone ?? 'Asia/Seoul',
    username: me.data?.username ?? '',
    update: update.data ?? { current: '', latest: null, show: false },
    warnings: warnings.data ?? { delivery: null, probe: null },
  }
}

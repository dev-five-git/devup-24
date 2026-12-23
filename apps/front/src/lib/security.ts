import { serverApi } from '@/lib/api'

/** Rows per [더 보기], as in 장애 이력. */
export const EVENTS_PAGE = 50

/** Everything 설정 > 보안 needs (SCR-13-2). What could not be loaded is null. */
export async function loadSecurity(more?: string) {
  const pages = Math.max(1, Math.floor(Number(more)) || 1)
  const shown = EVENTS_PAGE * pages
  const api = await serverApi()
  const [me, settings, twoFactor, events] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/two-factor'),
    // One more than shown tells whether there is more.
    api.get('/api/auth/events', { query: { limit: shown + 1 } }),
  ])
  return {
    events: events.data?.slice(0, shown) ?? null,
    /** The address with 50 more rows; null when these are all. */
    more:
      (events.data?.length ?? 0) > shown
        ? `/settings/security?more=${pages + 1}`
        : null,
    pages,
    timezone: settings.data?.timezone ?? 'Asia/Seoul',
    twoFactor: twoFactor.data ?? null,
    username: me.data?.username ?? '',
  }
}

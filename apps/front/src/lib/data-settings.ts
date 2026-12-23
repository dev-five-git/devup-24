import { serverApi } from '@/lib/api'
import { RETENTION_DEFAULT, SUMMARY_DEFAULT } from '@/lib/retention'

/** Everything SCR-13-4 설정 · 데이터 needs. What could not be loaded is as on a new install. */
export async function loadDataSettings() {
  const api = await serverApi()
  const [me, settings, data] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/settings/data'),
  ])
  return {
    data: data.data ?? {
      checkDays: RETENTION_DEFAULT,
      checksDeleted: 0,
      postgres: false,
      summaryDays: SUMMARY_DEFAULT,
    },
    now: new Date(),
    timezone: settings.data?.timezone ?? 'Asia/Seoul',
    username: me.data?.username ?? '',
  }
}

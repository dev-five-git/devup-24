import { serverApi } from '@/lib/api'
import { RETENTION_DEFAULT } from '@/lib/retention'

/** Everything SCR-13 설정 needs. What could not be loaded is as on a new install. */
export async function loadSettings() {
  const api = await serverApi()
  const [me, settings, update] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/system/update'),
  ])
  return {
    externalUrl: settings.data?.externalUrl ?? null,
    /** 배치 작업 whose 신호 주소 is made from 외부 접속 주소. */
    jobs: settings.data?.heartbeatCount ?? 0,
    now: new Date().toISOString(),
    retentionDays: settings.data?.retentionDays ?? RETENTION_DEFAULT,
    smtp: settings.data?.smtp ?? null,
    timezone: settings.data?.timezone ?? 'Asia/Seoul',
    /** null: the card is left out rather than showing a switch that may be wrong. */
    update: update.data ?? null,
    username: me.data?.username ?? '',
  }
}

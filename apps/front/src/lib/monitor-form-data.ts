import { allTags } from '@/components/dashboard/filter'
import { serverApi } from '@/lib/api'

/** What 감시 대상 추가·수정 needs besides the monitor: who, where alerts go, tags in use. */
export async function loadFormData() {
  const api = await serverApi()
  const [me, customers, channels, monitors, settings] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/customers'),
    api.get('/api/channels', { query: {} }),
    api.get('/api/monitors', { query: {} }),
    api.get('/api/settings'),
  ])
  const list = channels.data ?? []
  return {
    channels: list.map((c) => ({
      id: c.id,
      isDefault: c.isDefault,
      name: c.name,
    })),
    customerId: customers.data?.[0]?.id ?? 1,
    defaultChannelIds: list.filter((c) => c.isDefault).map((c) => String(c.id)),
    tags: allTags(monitors.data ?? []),
    timezone: settings.data?.timezone ?? 'Asia/Seoul',
    username: me.data?.username ?? '',
  }
}

import { serverApi } from '@/lib/api'
import { zoneOf } from '@/lib/customer'

import { allTags } from './filter'

/**
 * What 감시 대상 추가·수정 needs besides the monitor: who, where alerts go, tags in use. Channels
 * and tags are the customer's own (FR-003).
 */
export async function loadFormData(customerId: number) {
  const api = await serverApi()
  const [me, customers, channels, monitors, settings, capabilities] =
    await Promise.all([
      api.get('/api/auth/me'),
      api.get('/api/customers'),
      api.get('/api/channels', { query: { customerId } }),
      api.get('/api/monitors', { query: { customerId } }),
      api.get('/api/settings'),
      api.get('/api/system/capabilities'),
    ])
  const list = channels.data ?? []
  return {
    channels: list.map((c) => ({
      id: c.id,
      isDefault: c.isDefault,
      name: c.name,
    })),
    defaultChannelIds: list.filter((c) => c.isDefault).map((c) => String(c.id)),
    // Only a known "no": an unanswered question leaves Ping open.
    pingOff: capabilities.data?.ping === false,
    tags: allTags(monitors.data ?? []),
    timezone: zoneOf(
      customers.data ?? [],
      customerId,
      settings.data?.timezone ?? 'Asia/Seoul',
    ),
    username: me.data?.username ?? '',
  }
}

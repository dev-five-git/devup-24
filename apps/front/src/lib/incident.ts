import { serverApi } from '@/lib/api'
import { zoneOf } from '@/lib/customer'

/** Everything SCR-06-2 장애 상세 needs; null when the incident does not exist. */
export async function loadIncident(id: number) {
  const api = await serverApi()
  const [me, settings, detail, deliveries] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/incidents/{id}', { params: { id } }),
    api.get('/api/incidents/{id}/deliveries', { params: { id } }),
  ])
  if (!detail.data) return null
  // The incident's customer, whoever is chosen: an alert's link opens it from anywhere.
  const [monitor, customers] = await Promise.all([
    api.get('/api/monitors/{id}', {
      params: { id: detail.data.incident.monitorId },
    }),
    api.get('/api/customers'),
  ])
  return {
    detail: detail.data,
    /** null: 보낸 알림 could not be loaded (06-4); the rest of the page stands. */
    deliveries: deliveries.data ?? null,
    now: new Date(),
    timezone: zoneOf(
      customers.data ?? [],
      monitor.data?.customerId,
      settings.data?.timezone ?? 'Asia/Seoul',
    ),
    username: me.data?.username ?? '',
  }
}
